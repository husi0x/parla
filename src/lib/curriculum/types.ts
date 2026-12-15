import type { CefrLevel, Language, SkillType } from "@prisma/client";

export type ExerciseKind =
  | "multiple_choice"
  | "fill_blank"
  | "sentence_build"
  | "translation"
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  | "dialogue";

export interface TargetVocabSpec {
  term: string;
  translationRu: string;
  partOfSpeech: string;
  isCollocation?: boolean;
}

export interface LessonSpec {
  code: string;
  language: Language;
  cefrLevel: CefrLevel;
  unitCode: string;
  unitTitle: string;
  title: string;
  orderIndex: number;
  objective: string;
  grammarTopic: string;
  targetVocabulary: TargetVocabSpec[];
  prerequisites: string[];
  exerciseBlueprint: ExerciseKind[];
  masteryThreshold: number;
  focusSkills: SkillType[];
  estimatedMinutes: number;
}

export const CEFR_ORDER: CefrLevel[] = ["A0", "A1", "A2", "B1", "B2", "C1"];

export function cefrIndex(level: CefrLevel): number {
  return CEFR_ORDER.indexOf(level);
}

export const CEFR_META: Record<
  CefrLevel,
  { title: string; subtitleRu: string; color: string }
> = {
  A0: {
    title: "A0 · Starter",
    subtitleRu: "Базовые звуки, фразы выживания и структура простого предложения",
    color: "bg-slate-100 text-slate-700 border-slate-200",
  },
  A1: {
    title: "A1 · Beginner",
    subtitleRu: "Повседневные ситуации, настоящее время, базовый словарь",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  A2: {
    title: "A2 · Elementary",
    subtitleRu: "Прошедшее и будущее время, связная речь о рутине и планах",
    color: "bg-teal-50 text-teal-700 border-teal-200",
  },
  B1: {
    title: "B1 · Intermediate",
    subtitleRu: "Уверенное общение, выражение мнения, понимание естественной речи",
    color: "bg-sky-50 text-sky-700 border-sky-200",
  },
  B2: {
    title: "B2 · Upper-Intermediate",
    subtitleRu: "Беглая речь, фильмы и подкасты, идиомы и сложные конструкции",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  C1: {
    title: "C1 · Advanced",
    subtitleRu: "Нюансы смысла, беглая аргументация, естественная речь носителей",
    color: "bg-violet-50 text-violet-700 border-violet-200",
  },
};
