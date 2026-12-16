import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { generateStructuredJson } from "@/lib/ai/client";
import { upsertVocabItems } from "@/lib/fsrs";
import { prefetchSpeech } from "@/lib/tts-prefetch";

const SPEAKING_SCENARIOS = {
  EN: [
    {
      id: "en-podcast-chat",
      title: "Обсуждение фильма или подкаста",
      level: "B1–B2",
      partnerRole: "Friend who loves cinema and tech podcasts",
      openingLine:
        "Hey! Have you watched any good movies or listened to an interesting podcast lately? I'm looking for recommendations.",
      shadowingPhrases: [
        "Honestly, I wasn't expecting it to be that good, but it completely hooked me.",
        "What really stood out to me was how natural the dialogue felt.",
        "I mean, the pacing slows down a bit in the middle, yet it's still totally worth watching.",
        "If you're into real-world stories, you're gonna love this episode.",
      ],
    },
    {
      id: "en-cafe-smalltalk",
      title: "Непринуждённый разговор в кафе",
      level: "A2–B1",
      partnerRole: "Friendly barista / local at a neighborhood coffee shop",
      openingLine:
        "Good morning! What can I get started for you today? Taking it easy or heading into a busy day?",
      shadowingPhrases: [
        "Could I get a flat white with oat milk to go, please?",
        "It's been a pretty hectic week, so I'm trying to slow down a little today.",
        "By the way, do you happen to know a quiet spot around here to get some work done?",
        "Thanks a lot, I really appreciate it. Have a great rest of your day!",
      ],
    },
    {
      id: "en-work-standup",
      title: "Рабочий созвон и обсуждение задачи",
      level: "B1–C1",
      partnerRole: "Product teammate on a daily sync",
      openingLine:
        "Morning! Quick check-in — how's your part of the project going, and is anything blocking you right now?",
      shadowingPhrases: [
        "So far everything is on track, though I ran into a small edge case yesterday.",
        "I'll wrap this up before noon and share a quick summary in the channel.",
        "That being said, it might make sense to double-check the timeline with the team.",
        "Let's touch base right after lunch once the tests finish running.",
      ],
    },
  ],
  ES: [
    {
      id: "es-cafe-chat",
      title: "В кафе в Мадриде",
      level: "A1–B1",
      partnerRole: "Camarero amable en una cafetería local",
      openingLine: "¡Hola, buenas! ¿Qué te pongo hoy? ¿Un café con leche o prefieres algo frío?",
      shadowingPhrases: [
        "Hola, me gustaría un café con leche y una tostada con tomate, por favor.",
        "¿Podrías repetir un poco más despacio? Todavía estoy practicando español.",
        "Todo estuvo buenísimo, ¿me traes la cuenta cuando puedas?",
        "Muchas gracias, ¡que tengas un buen día!",
      ],
    },
    {
      id: "es-weekend-plans",
      title: "Обсуждение планов и сериалов",
      level: "B1–B2",
      partnerRole: "Amigo hispanohablante",
      openingLine: "¡Oye! ¿Qué tal la semana? ¿Has visto alguna serie buena últimamente o qué planes tienes para el finde?",
      shadowingPhrases: [
        "La verdad es que esta semana fue bastante intensa, así que quiero descansar un poco.",
        "Al principio me costaba seguir la serie sin subtítulos, pero poco a poco me fui acostumbrando.",
        "Si te apetece, podemos quedar el sábado por la tarde para tomar algo.",
        "A fin de cuentas, lo mejor para mejorar es hablar sin miedo a equivocarse.",
      ],
    },
  ],
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;
  const sessions = await prisma.speakingSession.findMany({
    where: { profileId: profile.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const scenarios = SPEAKING_SCENARIOS[profile.language];
  if (scenarios[0]) {
    prefetchSpeech(profile.language, [
      scenarios[0].openingLine,
      ...scenarios[0].shadowingPhrases,
    ]);
  }

  return NextResponse.json({
    language: profile.language,
    scenarios,
    recentSessions: sessions,
  });
}

const DialogueTurnSchema = z.object({
  reply: z.string(),
  replyTranslationRu: z.string(),
  feedbackRu: z.string(),
  naturalAlternative: z.string().optional(),
  errors: z
    .array(
      z.object({
        userFragment: z.string(),
        correction: z.string(),
        explanationRu: z.string(),
      })
    )
    .default([]),
  usefulPhrases: z
    .array(
      z.object({
        term: z.string(),
        translationRu: z.string(),
      })
    )
    .default([]),
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("dialogue_turn"),
    scenarioTitle: z.string(),
    partnerRole: z.string(),
    history: z.array(
      z.object({
        role: z.enum(["assistant", "user"]),
        text: z.string(),
      })
    ),
    userText: z.string().min(1),
    usedVoice: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("save_session"),
    mode: z.enum(["DIALOGUE", "SHADOWING", "LISTENING"]),
    scenarioTitle: z.string(),
    transcript: z.array(z.unknown()),
    feedback: z.unknown().optional(),
    durationSec: z.number().int().min(0).default(0),
  }),
]);

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные запроса" }, { status: 400 });
  }

  const profile = user.activeProfile;

  if (parsed.data.action === "save_session") {
    const saved = await prisma.speakingSession.create({
      data: {
        profileId: profile.id,
        mode: parsed.data.mode,
        scenarioTitle: parsed.data.scenarioTitle,
        transcriptJson: parsed.data.transcript as Prisma.InputJsonValue,
        feedbackJson: (parsed.data.feedback ?? {}) as Prisma.InputJsonValue,
        durationSec: parsed.data.durationSec,
      },
    });
    return NextResponse.json({ session: saved });
  }

  // dialogue_turn
  const langName = profile.language === "ES" ? "Spanish" : "English";
  const { scenarioTitle, partnerRole, history, userText, usedVoice } = parsed.data;

  const historyText = history
    .slice(-8)
    .map((m) => `${m.role === "assistant" ? "Partner" : "Learner"}: ${m.text}`)
    .join("\n");

  const ai = await generateStructuredJson({
    system: `You are a friendly native ${langName} conversation partner (${partnerRole}) and language coach for a Russian-speaking learner (CEFR ${profile.overallCefr}).
Respond naturally in ${langName} (1-3 conversational sentences, ending with a natural follow-up question to keep the learner speaking).
Also provide concise, constructive coaching in Russian based ONLY on the wording, grammar, vocabulary, and naturalness of the learner's message.
${usedVoice ? "The learner used voice input (speech-to-text transcript). Do NOT claim to judge acoustic pronunciation or accent; only evaluate phrasing, grammar, and word choice." : "The learner typed their reply."}
Return valid JSON:
{
  "reply": string (in ${langName}),
  "replyTranslationRu": string,
  "feedbackRu": string (brief encouraging coaching in Russian),
  "naturalAlternative": string (optional more natural phrasing in ${langName}),
  "errors": [{ "userFragment": string, "correction": string, "explanationRu": string }],
  "usefulPhrases": [{ "term": string, "translationRu": string }] (1-2 expressions from your reply worth saving)
}`,
    user: `Scenario: ${scenarioTitle}
Recent conversation:
${historyText}
Learner's latest message: ${userText}`,
    schema: DialogueTurnSchema,
    fast: true,
    temperature: 0.55,
  });

  const turn = ai ?? {
    reply:
      profile.language === "ES"
        ? "¡Qué interesante! Cuéntame un poco más sobre eso, ¿qué fue lo que más te gustó?"
        : "That sounds really interesting! Tell me a bit more about it — what stood out to you the most?",
    replyTranslationRu:
      "Звучит очень интересно! Расскажи чуть подробнее — что запомнилось больше всего?",
    feedbackRu:
      "Хорошая попытка! Продолжайте развивать мысль полными предложениями.",
    errors: [],
    usefulPhrases: [],
  };

  for (const err of (turn.errors ?? []).slice(0, 3)) {
    await prisma.errorLog.create({
      data: {
        profileId: profile.id,
        category: "speaking_dialogue",
        grammarTopic: scenarioTitle,
        userInput: err.userFragment.slice(0, 300),
        expectedInput: err.correction.slice(0, 300),
        explanationRu: err.explanationRu.slice(0, 600),
      },
    });
  }

  const phrases = turn.usefulPhrases ?? [];
  if (phrases.length > 0) {
    await upsertVocabItems(
      profile.id,
      phrases.map((p) => ({
        term: p.term,
        translationRu: p.translationRu,
        exampleSentence: turn.reply,
        exampleTranslationRu: turn.replyTranslationRu,
        isCollocation: p.term.includes(" "),
      }))
    );
  }

  prefetchSpeech(profile.language, [turn.reply]);

  return NextResponse.json({ turn });
}
