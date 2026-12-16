import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { generateStructuredJson } from "@/lib/ai/client";
import { prefetchSpeech } from "@/lib/tts-prefetch";

const storySchema = z.object({
  title: z.string().min(1).max(160),
  storyText: z.string().min(20).max(2400),
  translationRu: z.string().min(20).max(3000),
  usedTerms: z.array(z.string().min(1)).default([]),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const stories = await prisma.storySession.findMany({
    where: { profileId: user.activeProfile.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return NextResponse.json({ stories });
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;

  const weakWords = await prisma.vocabItem.findMany({
    where: { profileId: profile.id },
    orderBy: [{ lapses: "desc" }, { difficulty: "desc" }, { dueAt: "asc" }],
    take: 8,
  });

  if (weakWords.length < 3) {
    return NextResponse.json(
      { error: "Добавьте хотя бы 3 слова в словарь, чтобы собрать мини-историю" },
      { status: 400 }
    );
  }

  const languageName = profile.language === "ES" ? "Spanish" : "English";
  const targetList = weakWords
    .map((w) => `- ${w.term} (${w.translationRu})`)
    .join("\n");
  const interestsLine = profile.interests.trim()
    ? `Learner interests (weave in gently if natural): ${profile.interests.trim()}.`
    : "Use an engaging everyday real-life situation (travel, work, café, city life, or conversation with a friend).";

  const generated = await generateStructuredJson({
    fast: true,
    temperature: 0.6,
    schema: storySchema,
    system: `You are a language tutor writing a short, natural, cohesive mini-story or brief dialogue in ${languageName} at CEFR level ${profile.overallCefr}.
Your goal is to help a Russian-speaking learner reinforce weak vocabulary words in rich context.

Return JSON with this exact shape:
{
  "title": "Short engaging title in ${languageName}",
  "storyText": "A cohesive, natural 90-140 word story or short dialogue in ${languageName} that incorporates the target words naturally.",
  "translationRu": "Clean, natural Russian translation of the entire story.",
  "usedTerms": ["exact target terms from the provided list that appear in storyText"]
}

Rules:
- Length of storyText: 90 to 140 words.
- Match CEFR ${profile.overallCefr} grammar and surrounding vocabulary so the text feels natural and readable.
- Incorporate as many of the target words as possible (at least 6 if 6+ provided, or all of them if fewer), using natural inflections if needed.
- Do NOT use markdown bolding, asterisks, or brackets around words in storyText — write clean plain prose so it can be read aloud by TTS.
- translationRu must be fluent, idiomatic Russian.`,
    user: `Target vocabulary words to incorporate:\n${targetList}\n\n${interestsLine}`,
  });

  if (!generated) {
    return NextResponse.json(
      { error: "Не удалось сгенерировать мини-историю. Попробуйте ещё раз." },
      { status: 503 }
    );
  }

  const usedTerms =
    generated.usedTerms.length > 0
      ? generated.usedTerms
      : weakWords.map((w) => w.term);

  const story = await prisma.storySession.create({
    data: {
      profileId: profile.id,
      title: generated.title.trim(),
      targetTermsJson: usedTerms,
      storyText: generated.storyText.trim(),
      translationRu: generated.translationRu.trim(),
    },
  });

  prefetchSpeech(profile.language, [story.storyText], profile.preferredVoice);

  return NextResponse.json({ story }, { status: 201 });
}
