import { NextResponse } from "next/server";
import { z } from "zod";
import { generateStructuredJson } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const translateInputSchema = z.object({
  word: z.string().trim().min(1).max(120),
  sentence: z.string().trim().max(600).optional(),
  language: z.enum(["EN", "ES"]),
});

const translateOutputSchema = z.object({
  term: z.string().min(1),
  baseForm: z.string().min(1),
  translationRu: z.string().min(1),
  partOfSpeech: z.string().min(1),
  contextNoteRu: z.string(),
  exampleSentence: z.string(),
  exampleTranslationRu: z.string(),
});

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

  const parsed = translateInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Укажите слово для перевода" },
      { status: 400 }
    );
  }

  const { word, sentence, language } = parsed.data;
  const langName = language === "ES" ? "Spanish" : "English";

  const result = await generateStructuredJson({
    fast: true,
    temperature: 0.2,
    schema: translateOutputSchema,
    system: `You are a concise, accurate ${langName}-to-Russian dictionary and language tutor for Russian-speaking learners.
Given a clicked word (or short phrase) and optional surrounding sentence, return a JSON object with:
- "term": the exact clicked word/expression in ${langName}
- "baseForm": dictionary/lemma form in ${langName} (infinitive for verbs, singular for nouns, base form for adjectives)
- "translationRu": natural, concise Russian translation matching the context (1–4 words)
- "partOfSpeech": short Russian label (e.g. "глагол", "сущ.", "прил.", "наречие", "фраза", "предлог")
- "contextNoteRu": brief 1-sentence Russian note about the form, nuance, or usage in this sentence (max 140 chars)
- "exampleSentence": a short natural example sentence in ${langName} using the baseForm or term
- "exampleTranslationRu": natural Russian translation of exampleSentence`,
    user: sentence
      ? `Word: "${word}"\nSentence: "${sentence}"\nLanguage: ${langName}`
      : `Word: "${word}"\nLanguage: ${langName}`,
  });

  if (!result) {
    return NextResponse.json(
      { error: "Не удалось получить перевод. Попробуйте ещё раз." },
      { status: 503 }
    );
  }

  const candidates = Array.from(
    new Set(
      [word, result.baseForm, result.term]
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    )
  );

  const existing = await prisma.vocabItem.findFirst({
    where: {
      profileId: user.activeProfile.id,
      OR: candidates.map((term) => ({
        term: { equals: term, mode: "insensitive" as const },
      })),
    },
    select: { id: true },
  });

  return NextResponse.json({
    ...result,
    alreadySaved: Boolean(existing),
  });
}
