import type { CefrLevel, Language, Prisma, SkillType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { CEFR_ORDER, cefrIndex, syncLearningPathForProfile } from "@/lib/curriculum";
import { generateStructuredJson } from "@/lib/ai/client";
import { PLACEMENT_BANK, type PlacementQuestion } from "./bank";

export interface PlacementAnswerRecord {
  questionId: string;
  skill: SkillType;
  level: CefrLevel;
  answer: string;
  isCorrect?: boolean;
  score: number;
  usedVoice?: boolean;
  skipped?: boolean;
  feedbackRu?: string;
}

export interface PlacementSessionState {
  language: Language;
  stageIndex: number;
  currentDifficulty: Record<SkillType, number>; // index in CEFR_ORDER 0..5
  askedQuestionIds: string[];
  answers: PlacementAnswerRecord[];
}

const STAGE_SEQUENCE: Array<{ skill: SkillType; count: number }> = [
  { skill: "GRAMMAR", count: 3 },
  { skill: "VOCABULARY", count: 3 },
  { skill: "READING", count: 2 },
  { skill: "LISTENING", count: 2 },
  { skill: "WRITING", count: 1 },
  { skill: "SPEAKING", count: 1 },
];

export const TOTAL_PLACEMENT_STEPS = STAGE_SEQUENCE.reduce((acc, s) => acc + s.count, 0);

export function createInitialPlacementState(language: Language): PlacementSessionState {
  return {
    language,
    stageIndex: 0,
    currentDifficulty: {
      GRAMMAR: 3, // Start at B1
      VOCABULARY: 3,
      READING: 3,
      LISTENING: 3,
      WRITING: 3,
      SPEAKING: 3,
    },
    askedQuestionIds: [],
    answers: [],
  };
}

function getTargetSkillForStep(stepIndex: number): SkillType | null {
  let cursor = 0;
  for (const stage of STAGE_SEQUENCE) {
    if (stepIndex < cursor + stage.count) {
      return stage.skill;
    }
    cursor += stage.count;
  }
  return null;
}

export function pickNextPlacementQuestion(state: PlacementSessionState): PlacementQuestion | null {
  const skill = getTargetSkillForStep(state.stageIndex);
  if (!skill) return null;

  const pool = PLACEMENT_BANK.filter(
    (q) =>
      q.language === state.language &&
      q.skill === skill &&
      !state.askedQuestionIds.includes(q.id)
  );

  if (pool.length === 0) return null;

  const targetDiff = state.currentDifficulty[skill] ?? 3;
  // Find question closest to target difficulty
  pool.sort(
    (a, b) =>
      Math.abs(cefrIndex(a.level) - targetDiff) - Math.abs(cefrIndex(b.level) - targetDiff)
  );

  return pool[0];
}

const OpenEvalSchema = z.object({
  cefrLevel: z.enum(["A0", "A1", "A2", "B1", "B2", "C1"]),
  score: z.number().min(0).max(1),
  feedbackRu: z.string(),
});

async function evaluateOpenPlacementResponse(params: {
  language: Language;
  skill: "WRITING" | "SPEAKING";
  prompt: string;
  answer: string;
}): Promise<{ cefrLevel: CefrLevel; score: number; feedbackRu: string }> {
  const langName = params.language === "ES" ? "Spanish" : "English";
  const clean = params.answer.trim();
  if (clean.length < 4) {
    return {
      cefrLevel: "A0",
      score: 0.1,
      feedbackRu: "Ответ слишком короткий для оценки — определён начальный уровень A0.",
    };
  }

  const ai = await generateStructuredJson({
    system: `You are a certified CEFR examiner for ${langName}.
Assess the student's ${params.skill} response strictly on CEFR (A0, A1, A2, B1, B2, C1).
${params.skill === "SPEAKING" ? "This is a speech-to-text transcript of spoken speech. Assess spoken fluency, lexical range, and grammar. Do NOT claim to assess acoustic accent or phoneme pronunciation." : ""}
Return JSON: { "cefrLevel": "A0"|"A1"|"A2"|"B1"|"B2"|"C1", "score": 0..1, "feedbackRu": string (2 concise sentences in Russian) }`,
    user: `Prompt: ${params.prompt}\nStudent response: ${clean}`,
    schema: OpenEvalSchema,
    fast: true,
    temperature: 0.2,
  });

  if (ai) return ai;

  // Fallback heuristic based on lexical richness & length
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 35) return { cefrLevel: "B2", score: 0.8, feedbackRu: "Развёрнутый и связный ответ (предварительно B2)." };
  if (words.length >= 18) return { cefrLevel: "B1", score: 0.65, feedbackRu: "Хороший связный ответ базового среднего уровня (предварительно B1)." };
  if (words.length >= 8) return { cefrLevel: "A2", score: 0.45, feedbackRu: "Простой понятный ответ (предварительно A2)." };
  return { cefrLevel: "A1", score: 0.25, feedbackRu: "Краткий ответ начального уровня (предварительно A1)." };
}

export async function recordPlacementAnswer(params: {
  state: PlacementSessionState;
  questionId: string;
  answer: string;
  usedVoice?: boolean;
  skipped?: boolean;
}): Promise<{ nextState: PlacementSessionState; record: PlacementAnswerRecord }> {
  const { state, questionId, answer, usedVoice, skipped } = params;
  const question = PLACEMENT_BANK.find((q) => q.id === questionId);
  if (!question) {
    throw new Error(`Unknown placement question: ${questionId}`);
  }

  const nextDifficulty = { ...state.currentDifficulty };
  let record: PlacementAnswerRecord;

  if (question.skill === "SPEAKING") {
    // STRICT RULE: Never evaluate speaking from typed text!
    if (skipped || !usedVoice || answer.trim().length < 2) {
      record = {
        questionId,
        skill: "SPEAKING",
        level: question.level,
        answer: "",
        score: 0,
        usedVoice: false,
        skipped: true,
        feedbackRu:
          "Разговорный блок пропущен или выполнен без голоса. Навык Speaking помечен как «Не оценён» — вы сможете пройти его с микрофоном позже.",
      };
    } else {
      const ev = await evaluateOpenPlacementResponse({
        language: state.language,
        skill: "SPEAKING",
        prompt: question.prompt,
        answer,
      });
      nextDifficulty.SPEAKING = cefrIndex(ev.cefrLevel);
      record = {
        questionId,
        skill: "SPEAKING",
        level: ev.cefrLevel,
        answer,
        isCorrect: ev.score >= 0.5,
        score: ev.score,
        usedVoice: true,
        skipped: false,
        feedbackRu: ev.feedbackRu,
      };
    }
  } else if (question.skill === "WRITING") {
    if (skipped || answer.trim().length < 2) {
      nextDifficulty.WRITING = 0;
      record = {
        questionId,
        skill: "WRITING",
        level: "A0",
        answer: "",
        score: 0,
        skipped: true,
        feedbackRu: "Письменный ответ пропущен (предварительно A0).",
      };
    } else {
      const ev = await evaluateOpenPlacementResponse({
        language: state.language,
        skill: "WRITING",
        prompt: question.prompt,
        answer,
      });
      nextDifficulty.WRITING = cefrIndex(ev.cefrLevel);
      record = {
        questionId,
        skill: "WRITING",
        level: ev.cefrLevel,
        answer,
        isCorrect: ev.score >= 0.5,
        score: ev.score,
        feedbackRu: ev.feedbackRu,
      };
    }
  } else {
    // Objective adaptive MCQ
    const isCorrect =
      !skipped &&
      answer.trim().toLowerCase() === (question.correctAnswer ?? "").trim().toLowerCase();
    const qIdx = cefrIndex(question.level);
    nextDifficulty[question.skill] = isCorrect
      ? Math.min(5, qIdx + 1)
      : Math.max(0, qIdx - 1);

    // Also inform reading/listening starting difficulty from grammar/vocab
    if (question.skill === "GRAMMAR" && state.stageIndex === 2) {
      nextDifficulty.READING = nextDifficulty.GRAMMAR;
      nextDifficulty.LISTENING = nextDifficulty.GRAMMAR;
    }

    record = {
      questionId,
      skill: question.skill,
      level: question.level,
      answer: skipped ? "" : answer,
      isCorrect,
      score: isCorrect ? 1 : 0,
      skipped: Boolean(skipped),
      feedbackRu: isCorrect
        ? `Верно! ${question.explanationRu}`
        : `Правильный ответ: «${question.correctAnswer}». ${question.explanationRu}`,
    };
  }

  const nextState: PlacementSessionState = {
    ...state,
    stageIndex: state.stageIndex + 1,
    currentDifficulty: nextDifficulty,
    askedQuestionIds: [...state.askedQuestionIds, questionId],
    answers: [...state.answers, record],
  };

  return { nextState, record };
}

function estimateObjectiveSkillLevel(records: PlacementAnswerRecord[]): {
  cefrLevel: CefrLevel;
  score: number;
} {
  if (records.length === 0) return { cefrLevel: "A1", score: 0 };

  const correctLevels = records.filter((r) => r.isCorrect).map((r) => cefrIndex(r.level));
  const wrongLevels = records.filter((r) => !r.isCorrect).map((r) => cefrIndex(r.level));

  let estIdx: number;
  if (correctLevels.length === 0) {
    estIdx = Math.max(0, Math.min(...wrongLevels) - 1);
  } else if (wrongLevels.length === 0) {
    estIdx = Math.min(5, Math.max(...correctLevels));
  } else {
    const maxCorrect = Math.max(...correctLevels);
    const minWrong = Math.min(...wrongLevels);
    estIdx = Math.round((maxCorrect + Math.max(0, minWrong - 1)) / 2);
  }

  estIdx = Math.max(0, Math.min(5, estIdx));
  const avgScore = records.reduce((s, r) => s + r.score, 0) / records.length;
  return {
    cefrLevel: CEFR_ORDER[estIdx],
    score: Math.round(avgScore * 100) / 100,
  };
}

export async function finalizePlacementSession(
  profileId: string,
  sessionId: string,
  state: PlacementSessionState
) {
  const skills: SkillType[] = [
    "GRAMMAR",
    "VOCABULARY",
    "READING",
    "LISTENING",
    "WRITING",
    "SPEAKING",
  ];

  const skillResults: Array<{
    skill: SkillType;
    cefrLevel: CefrLevel;
    score: number;
    status: "ASSESSED" | "UNASSESSED";
    notes: string;
  }> = [];

  for (const skill of skills) {
    const recs = state.answers.filter((a) => a.skill === skill);

    if (skill === "SPEAKING") {
      const sp = recs[0];
      if (!sp || sp.skipped || !sp.usedVoice) {
        skillResults.push({
          skill: "SPEAKING",
          cefrLevel: "A1",
          score: 0,
          status: "UNASSESSED",
          notes: "Не оценивался (требуется голосовой ответ с микрофоном).",
        });
      } else {
        skillResults.push({
          skill: "SPEAKING",
          cefrLevel: sp.level,
          score: sp.score,
          status: "ASSESSED",
          notes: sp.feedbackRu || "Оценён по голосовому ответу.",
        });
      }
      continue;
    }

    if (skill === "WRITING") {
      const wr = recs[0];
      if (!wr || wr.skipped) {
        skillResults.push({
          skill: "WRITING",
          cefrLevel: "A0",
          score: 0,
          status: "UNASSESSED",
          notes: "Письменный блок пропущен.",
        });
      } else {
        skillResults.push({
          skill: "WRITING",
          cefrLevel: wr.level,
          score: wr.score,
          status: "ASSESSED",
          notes: wr.feedbackRu || "Оценён по письменному ответу.",
        });
      }
      continue;
    }

    const est = estimateObjectiveSkillLevel(recs);
    skillResults.push({
      skill,
      cefrLevel: est.cefrLevel,
      score: est.score,
      status: "ASSESSED",
      notes: `Точность в адаптивном блоке: ${Math.round(est.score * 100)}%.`,
    });
  }

  for (const res of skillResults) {
    await prisma.skillAssessment.upsert({
      where: { profileId_skill: { profileId, skill: res.skill } },
      update: {
        cefrLevel: res.cefrLevel,
        score: res.score,
        status: res.status,
        notes: res.notes,
        assessedAt: new Date(),
      },
      create: {
        profileId,
        skill: res.skill,
        cefrLevel: res.cefrLevel,
        score: res.score,
        status: res.status,
        notes: res.notes,
      },
    });
  }

  const assessed = skillResults.filter((r) => r.status === "ASSESSED");
  const avgIdx = assessed.length
    ? Math.floor(assessed.reduce((sum, r) => sum + cefrIndex(r.cefrLevel), 0) / assessed.length)
    : 1;
  const overallCefr = CEFR_ORDER[Math.max(0, Math.min(5, avgIdx))];

  // Detect passive-vs-active gap (e.g. strong Reading, weaker Speaking/Listening)
  const reading = skillResults.find((r) => r.skill === "READING");
  const speaking = skillResults.find((r) => r.skill === "SPEAKING");
  const listening = skillResults.find((r) => r.skill === "LISTENING");

  const summaryParts: string[] = [
    `Диагностика завершена. Общий стартовый уровень: ${overallCefr}.`,
  ];
  if (
    reading &&
    reading.status === "ASSESSED" &&
    speaking &&
    (speaking.status === "UNASSESSED" || cefrIndex(reading.cefrLevel) > cefrIndex(speaking.cefrLevel))
  ) {
    summaryParts.push(
      `Заметен разрыв между пониманием текста (${reading.cefrLevel}) и разговорной речью — уроки будут делать акцент на активации словаря и устных диалогах.`
    );
  }
  if (listening && listening.status === "ASSESSED" && cefrIndex(listening.cefrLevel) <= 2) {
    summaryParts.push("Рекомендуется ежедневная практика аудирования и shadowing по 5–10 минут.");
  }

  await prisma.tutorMemory.upsert({
    where: { profileId_key: { profileId, key: "placement_summary" } },
    update: { content: summaryParts.join(" "), category: "placement" },
    create: {
      profileId,
      key: "placement_summary",
      category: "placement",
      content: summaryParts.join(" "),
    },
  });

  await prisma.userLanguageProfile.update({
    where: { id: profileId },
    data: {
      overallCefr,
      placementCompleted: true,
    },
  });

  await syncLearningPathForProfile(profileId, state.language, overallCefr);

  const resultPayload = {
    overallCefr,
    skills: skillResults,
    summaryRu: summaryParts.join(" "),
  };

  await prisma.placementSession.update({
    where: { id: sessionId },
    data: {
      status: "COMPLETED",
      stateJson: state as unknown as Prisma.InputJsonValue,
      resultJson: resultPayload as unknown as Prisma.InputJsonValue,
      completedAt: new Date(),
    },
  });

  return resultPayload;
}
