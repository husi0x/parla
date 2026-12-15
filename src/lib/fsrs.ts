import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  type Card,
  type Grade,
} from "ts-fsrs";
import { prisma } from "./db";
import type { Prisma } from "@prisma/client";

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: true,
    request_retention: 0.9,
  })
);

export type FsrsRatingChoice = "again" | "hard" | "good" | "easy";

const RATING_MAP: Record<FsrsRatingChoice, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export function createInitialFsrsCard(now = new Date()): Card {
  return createEmptyCard(now);
}

export function serializeCard(card: Card): Prisma.InputJsonValue {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export function deserializeCard(json: unknown): Card {
  const obj = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const empty = createEmptyCard();
  return {
    due: obj.due ? new Date(String(obj.due)) : empty.due,
    stability: typeof obj.stability === "number" ? obj.stability : empty.stability,
    difficulty: typeof obj.difficulty === "number" ? obj.difficulty : empty.difficulty,
    elapsed_days: typeof obj.elapsed_days === "number" ? obj.elapsed_days : empty.elapsed_days,
    scheduled_days: typeof obj.scheduled_days === "number" ? obj.scheduled_days : empty.scheduled_days,
    learning_steps: typeof obj.learning_steps === "number" ? obj.learning_steps : empty.learning_steps,
    reps: typeof obj.reps === "number" ? obj.reps : empty.reps,
    lapses: typeof obj.lapses === "number" ? obj.lapses : empty.lapses,
    state: typeof obj.state === "number" ? obj.state : empty.state,
    last_review: obj.last_review ? new Date(String(obj.last_review)) : undefined,
  };
}

export function previewIntervals(cardJson: unknown, now = new Date()): Record<FsrsRatingChoice, string> {
  const card = deserializeCard(cardJson);
  const res = scheduler.repeat(card, now);

  const fmt = (due: Date) => {
    const diffMin = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60000));
    if (diffMin < 60) return `${diffMin} мин`;
    const diffHours = Math.round(diffMin / 60);
    if (diffHours < 24) return `${diffHours} ч`;
    const diffDays = Math.round(diffHours / 24);
    return `${diffDays} дн`;
  };

  return {
    again: fmt(res[Rating.Again].card.due),
    hard: fmt(res[Rating.Hard].card.due),
    good: fmt(res[Rating.Good].card.due),
    easy: fmt(res[Rating.Easy].card.due),
  };
}

export async function reviewVocabItem(
  profileId: string,
  vocabItemId: string,
  choice: FsrsRatingChoice
) {
  const item = await prisma.vocabItem.findFirst({
    where: { id: vocabItemId, profileId },
  });
  if (!item) return null;

  const now = new Date();
  const card = deserializeCard(item.fsrsStateJson);
  const grade = RATING_MAP[choice];
  const scheduling = scheduler.repeat(card, now);
  const next = scheduling[grade];

  const updated = await prisma.vocabItem.update({
    where: { id: item.id },
    data: {
      fsrsStateJson: serializeCard(next.card),
      dueAt: next.card.due,
      stability: next.card.stability,
      difficulty: next.card.difficulty,
      reps: next.card.reps,
      lapses: next.card.lapses,
      state: next.card.state,
      lastReviewAt: now,
    },
  });

  await prisma.vocabReviewLog.create({
    data: {
      vocabItemId: item.id,
      rating: grade,
      state: next.card.state,
      dueAt: next.card.due,
      stability: next.card.stability,
      difficulty: next.card.difficulty,
      reviewedAt: now,
    },
  });

  return updated;
}

export async function upsertVocabItems(
  profileId: string,
  items: Array<{
    term: string;
    translationRu: string;
    exampleSentence?: string;
    exampleTranslationRu?: string;
    partOfSpeech?: string;
    isCollocation?: boolean;
    sourceLessonCode?: string;
  }>
) {
  const now = new Date();
  const initialCard = createInitialFsrsCard(now);

  for (const item of items) {
    const cleanTerm = item.term.trim();
    if (!cleanTerm) continue;

    await prisma.vocabItem.upsert({
      where: { profileId_term: { profileId, term: cleanTerm } },
      update: {
        translationRu: item.translationRu,
        ...(item.exampleSentence ? { exampleSentence: item.exampleSentence } : {}),
        ...(item.exampleTranslationRu ? { exampleTranslationRu: item.exampleTranslationRu } : {}),
      },
      create: {
        profileId,
        term: cleanTerm,
        translationRu: item.translationRu,
        exampleSentence: item.exampleSentence || "",
        exampleTranslationRu: item.exampleTranslationRu || "",
        partOfSpeech: item.partOfSpeech || "phrase",
        isCollocation: Boolean(item.isCollocation),
        sourceLessonCode: item.sourceLessonCode,
        fsrsStateJson: serializeCard(initialCard),
        dueAt: now,
        stability: 0,
        difficulty: 0,
        reps: 0,
        lapses: 0,
        state: 0,
      },
    });
  }
}
