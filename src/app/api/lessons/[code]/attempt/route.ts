import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getLessonSpec } from "@/lib/curriculum";
import { evaluateExerciseAnswer } from "@/lib/ai/lesson-engine";
import { ExerciseItemSchema } from "@/lib/ai/schemas";

const attemptSchema = z.object({
  exercise: ExerciseItemSchema,
  userAnswer: z.string(),
  usedVoice: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const { code } = await context.params;
  const spec = getLessonSpec(code);
  if (!spec) {
    return NextResponse.json({ error: "Урок не найден" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные ответа" }, { status: 400 });
  }

  const evaluation = await evaluateExerciseAnswer({
    profileId: user.activeProfile.id,
    language: user.activeProfile.language,
    lessonCode: code,
    grammarTopic: spec.grammarTopic,
    exercise: parsed.data.exercise,
    userAnswer: parsed.data.userAnswer,
    usedVoice: parsed.data.usedVoice,
  });

  return NextResponse.json({ evaluation });
}
