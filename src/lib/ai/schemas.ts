import { z } from "zod";

export const ExerciseItemSchema = z.object({
  id: z.string(),
  type: z.enum([
    "multiple_choice",
    "fill_blank",
    "sentence_build",
    "translation",
    "listening",
    "reading",
    "writing",
    "speaking",
    "dialogue",
  ]),
  skill: z.enum(["GRAMMAR", "VOCABULARY", "READING", "LISTENING", "WRITING", "SPEAKING"]),
  instructionRu: z.string(),
  prompt: z.string(),
  contextText: z.string().optional(),
  audioText: z.string().optional(),
  options: z.array(z.string()).optional(),
  tokens: z.array(z.string()).optional(),
  correctAnswer: z.string(),
  acceptableAnswers: z.array(z.string()).optional(),
  hintRu: z.string().optional(),
  explanationRu: z.string(),
  dialoguePartnerLines: z.array(z.string()).optional(),
});

export type ExerciseItem = z.infer<typeof ExerciseItemSchema>;

export const GrammarBlockSchema = z.object({
  title: z.string(),
  pattern: z.string().optional(),
  explanationRu: z.string(),
  example: z.string().optional(),
  exampleRu: z.string().optional(),
});

export const CommonMistakeSchema = z.object({
  wrong: z.string(),
  right: z.string(),
  noteRu: z.string().optional(),
});

export const GeneratedLessonPayloadSchema = z.object({
  lessonCode: z.string(),
  title: z.string(),
  introRu: z.string(),
  grammarExplanationRu: z.string(),
  grammarBlocks: z.array(GrammarBlockSchema).optional(),
  commonMistakes: z.array(CommonMistakeSchema).optional(),
  examples: z.array(
    z.object({
      target: z.string(),
      translationRu: z.string(),
      noteRu: z.string().optional(),
    })
  ),
  vocabulary: z.array(
    z.object({
      term: z.string(),
      translationRu: z.string(),
      exampleSentence: z.string(),
      exampleTranslationRu: z.string(),
      partOfSpeech: z.string().default("phrase"),
      isCollocation: z.boolean().default(false),
    })
  ),
  exercises: z.array(ExerciseItemSchema).min(3),
  coachNoteRu: z.string().optional(),
});

export type GeneratedLessonPayload = z.infer<typeof GeneratedLessonPayloadSchema>;

export const AnswerEvaluationSchema = z.object({
  isCorrect: z.boolean(),
  score: z.number().min(0).max(1),
  feedbackRu: z.string(),
  correctedAnswer: z.string().optional(),
  errorCategory: z.string().optional(),
});

export type AnswerEvaluation = z.infer<typeof AnswerEvaluationSchema>;
