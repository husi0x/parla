import { NextResponse } from "next/server";
import { z } from "zod";
import { generateStructuredJson } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { prefetchSpeech } from "@/lib/tts-prefetch";

const createMediaSchema = z.object({
  sourceType: z.enum(["TEXT", "YOUTUBE"]),
  title: z.string().trim().max(160).optional(),
  text: z.string().max(12000).optional(),
  url: z.string().trim().max(500).optional(),
});

const mediaAnalysisSchema = z.object({
  title: z.string().min(1).max(160),
  summaryRu: z.string().max(600),
  questions: z
    .array(
      z.object({
        question: z.string().min(1),
        options: z.array(z.string().min(1)).min(2).max(5),
        correctIndex: z.number().int().min(0).max(4),
        explanationRu: z.string().min(1),
      })
    )
    .max(5),
});

function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v");
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const shortsOrEmbed = parsed.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
      if (shortsOrEmbed?.[1]) return shortsOrEmbed[1];
    }
  } catch {
    return null;
  }
  return null;
}

function extractBalancedJsonArray(source: string, startIndex: number): string | null {
  if (source[startIndex] !== "[") return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        return source.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

interface CaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

async function fetchYouTubeTranscript(
  videoId: string,
  language: "EN" | "ES"
): Promise<{ text: string; videoTitle?: string } | null> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}&hl=en`;
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": language === "ES" ? "es-ES,es;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
  };

  let html = "";
  try {
    const res = await fetch(watchUrl, {
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }

  let videoTitle: string | undefined;
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch?.[1]) {
    videoTitle = decodeHtmlEntities(titleMatch[1])
      .replace(/\s*-\s*YouTube\s*$/i, "")
      .trim();
  }

  const marker = '"captionTracks":';
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;

  const arrayStart = html.indexOf("[", markerIdx + marker.length);
  if (arrayStart === -1) return null;

  const tracksJson = extractBalancedJsonArray(html, arrayStart);
  if (!tracksJson) return null;

  let tracks: CaptionTrack[] = [];
  try {
    tracks = JSON.parse(tracksJson) as CaptionTrack[];
  } catch {
    return null;
  }

  const validTracks = tracks.filter((t) => typeof t.baseUrl === "string" && t.baseUrl.length > 0);
  if (validTracks.length === 0) return null;

  const targetPrefix = language === "ES" ? "es" : "en";
  const chosen =
    validTracks.find(
      (t) =>
        t.languageCode?.toLowerCase().startsWith(targetPrefix) &&
        t.kind !== "asr"
    ) ||
    validTracks.find((t) =>
      t.languageCode?.toLowerCase().startsWith(targetPrefix)
    ) ||
    validTracks[0];

  if (!chosen?.baseUrl) return null;

  const baseUrl = chosen.baseUrl.replace(/\\u0026/g, "&");
  const json3Url = baseUrl.includes("fmt=")
    ? baseUrl.replace(/fmt=[^&]+/, "fmt=json3")
    : `${baseUrl}&fmt=json3`;

  let rawText = "";

  // Try JSON3 format first
  try {
    const capRes = await fetch(json3Url, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (capRes.ok) {
      const contentType = capRes.headers.get("content-type") || "";
      const bodyText = await capRes.text();
      if (contentType.includes("json") || bodyText.trim().startsWith("{")) {
        const parsed = JSON.parse(bodyText) as {
          events?: Array<{ segs?: Array<{ utf8?: string }> }>;
        };
        const parts: string[] = [];
        for (const ev of parsed.events ?? []) {
          const line = (ev.segs ?? [])
            .map((s) => s.utf8 ?? "")
            .join("")
            .replace(/\s+/g, " ")
            .trim();
          if (line && line !== "\n") parts.push(line);
        }
        rawText = parts.join(" ");
      } else {
        rawText = parseXmlCaptions(bodyText);
      }
    }
  } catch {
    // Fallback to raw XML below
  }

  if (rawText.trim().length < 20) {
    try {
      const xmlRes = await fetch(baseUrl, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (xmlRes.ok) {
        const xmlText = await xmlRes.text();
        rawText = parseXmlCaptions(xmlText);
      }
    } catch {
      return null;
    }
  }

  const cleaned = decodeHtmlEntities(rawText)
    .replace(/\[[^\]]{1,30}\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 20) return null;
  return { text: cleaned, videoTitle };
}

function parseXmlCaptions(xml: string): string {
  const chunks: string[] = [];
  const regex = /<(?:text|p)\b[^>]*>([\s\S]*?)<\/(?:text|p)>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const inner = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (inner) chunks.push(inner);
  }
  return chunks.join(" ");
}

function splitIntoSentences(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();

  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawSentences: string[] = [];
  for (const para of paragraphs) {
    const pieces = para
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const piece of pieces) {
      // If a piece is very long without punctuation (e.g. auto-captions), chunk by ~18 words
      const words = piece.split(/\s+/);
      if (words.length > 32) {
        for (let i = 0; i < words.length; i += 18) {
          const chunk = words.slice(i, i + 18).join(" ").trim();
          if (chunk) rawSentences.push(chunk);
        }
      } else {
        rawSentences.push(piece);
      }
    }
  }

  // Merge tiny trailing fragments (< 3 words) into the previous sentence when possible
  const merged: string[] = [];
  for (const s of rawSentences) {
    if (merged.length > 0 && s.split(/\s+/).length <= 2 && merged[merged.length - 1].length < 180) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${s}`;
    } else {
      merged.push(s);
    }
  }

  return merged.slice(0, 40);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const items = await prisma.customMediaItem.findMany({
    where: { profileId: user.activeProfile.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({
    language: user.activeProfile.language,
    overallCefr: user.activeProfile.overallCefr,
    items,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректный JSON" }, { status: 400 });
  }

  const parsed = createMediaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Проверьте введённые данные" },
      { status: 400 }
    );
  }

  const { sourceType, title: userTitle, text: inputText, url: inputUrl } = parsed.data;
  const language = user.activeProfile.language;
  let contentText = "";
  let sourceUrl: string | null = null;
  let fallbackTitle = userTitle || "";

  if (sourceType === "YOUTUBE") {
    if (!inputUrl) {
      return NextResponse.json(
        { error: "Вставьте ссылку на YouTube-видео" },
        { status: 400 }
      );
    }
    const videoId = extractYouTubeVideoId(inputUrl);
    if (!videoId) {
      return NextResponse.json(
        {
          error:
            "Не удалось распознать ссылку YouTube. Поддерживаются youtube.com/watch?v=..., youtu.be/... и youtube.com/shorts/...",
        },
        { status: 422 }
      );
    }

    sourceUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const yt = await fetchYouTubeTranscript(videoId, language);
    if (!yt) {
      return NextResponse.json(
        {
          error:
            "Не удалось загрузить субтитры с YouTube (у видео может не быть субтитров или доступ ограничен). Скопируйте текст субтитров и вставьте его вручную в режиме «Текст / статья».",
        },
        { status: 422 }
      );
    }

    contentText = yt.text.slice(0, 8000);
    if (!fallbackTitle && yt.videoTitle) {
      fallbackTitle = yt.videoTitle.slice(0, 150);
    }
  } else {
    const trimmed = (inputText ?? "").trim();
    if (trimmed.length < 20) {
      return NextResponse.json(
        { error: "Вставьте текст длиной не менее 20 символов" },
        { status: 400 }
      );
    }
    contentText = trimmed.slice(0, 8000);
  }

  const sentences = splitIntoSentences(contentText);
  if (sentences.length === 0) {
    return NextResponse.json(
      { error: "Не удалось разбить материал на предложения" },
      { status: 400 }
    );
  }

  const langName = language === "ES" ? "Spanish" : "English";
  const excerptForAi = sentences.slice(0, 30).join(" ").slice(0, 4500);

  const analysis = await generateStructuredJson({
    fast: true,
    temperature: 0.3,
    schema: mediaAnalysisSchema,
    system: `You are an expert ${langName} language tutor creating a comprehension kit for a Russian-speaking learner (CEFR ${user.activeProfile.overallCefr}).
Return JSON with:
- "title": short, clear title in ${langName} (or keep the essence of the material, max 80 chars)
- "summaryRu": 2-sentence summary of the material in Russian
- "questions": exactly 3 multiple-choice comprehension questions in ${langName} based strictly on the text. Each question has:
  - "question": string in ${langName}
  - "options": array of 4 concise options in ${langName}
  - "correctIndex": integer 0..3
  - "explanationRu": 1-sentence explanation in Russian why the answer is correct`,
    user: `Material (${langName}):\n${excerptForAi}`,
  });

  const finalTitle =
    (userTitle && userTitle.trim()) ||
    analysis?.title ||
    fallbackTitle ||
    sentences[0].slice(0, 64);

  const normalizedQuestions = (analysis?.questions ?? []).map((q) => ({
    ...q,
    correctIndex: Math.min(Math.max(0, q.correctIndex), Math.max(0, q.options.length - 1)),
  }));

  const questionsPayload = {
    summaryRu: analysis?.summaryRu ?? "",
    questions: normalizedQuestions,
  };

  const item = await prisma.customMediaItem.create({
    data: {
      profileId: user.activeProfile.id,
      sourceType,
      sourceUrl,
      title: finalTitle.slice(0, 160),
      contentText,
      sentencesJson: sentences,
      questionsJson: questionsPayload,
    },
  });

  prefetchSpeech(
    language,
    sentences.slice(0, 5),
    user.activeProfile.preferredVoice
  );

  return NextResponse.json({ item }, { status: 201 });
}
