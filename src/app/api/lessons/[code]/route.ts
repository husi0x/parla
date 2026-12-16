import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLessonSpec, unlockNextLessons } from "@/lib/curriculum";
import { getOrGenerateLesson } from "@/lib/ai/lesson-engine";
import { prefetchSpeech } from "@/lib/tts-prefetch";

export async function GET(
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

  const { searchParams } = new URL(req.url);
  const regenerate = searchParams.get("regenerate") === "1";

  const profile = user.activeProfile;

  await prisma.userLessonProgress.upsert({
    where: { profileId_lessonCode: { profileId: profile.id, lessonCode: code } },
    update: {
      status: { set: "IN_PROGRESS" },
    },
    create: {
      profileId: profile.id,
      lessonCode: code,
      status: "IN_PROGRESS",
    },
  });

  const { lesson, fromCache } = await getOrGenerateLesson(profile.id, code, regenerate);

  prefetchSpeech(spec.language, [
    ...lesson.examples.map((e) => e.target),
    ...lesson.vocabulary.map((v) => v.term),
    ...lesson.exercises.map((ex) => ex.audioText),
  ]);

  return NextResponse.json({
    spec,
    lesson,
    fromCache,
  });
}

const completeSchema = z.object({
  score: z.number().min(0).max(1),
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
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный результат урока" }, { status: 400 });
  }

  const profile = user.activeProfile;
  const score = parsed.data.score;
  const passed = score >= spec.masteryThreshold;

  const existing = await prisma.userLessonProgress.findUnique({
    where: { profileId_lessonCode: { profileId: profile.id, lessonCode: code } },
  });

  const progress = await prisma.userLessonProgress.upsert({
    where: { profileId_lessonCode: { profileId: profile.id, lessonCode: code } },
    update: {
      status: passed ? "COMPLETED" : "IN_PROGRESS",
      lastScore: score,
      bestScore: Math.max(existing?.bestScore ?? 0, score),
      attempts: { increment: 1 },
      completedAt: passed ? new Date() : existing?.completedAt ?? null,
    },
    create: {
      profileId: profile.id,
      lessonCode: code,
      status: passed ? "COMPLETED" : "IN_PROGRESS",
      lastScore: score,
      bestScore: score,
      attempts: 1,
      completedAt: passed ? new Date() : null,
    },
  });

  if (passed) {
    await unlockNextLessons(profile.id, profile.language);
  }

  return NextResponse.json({
    passed,
    masteryThreshold: spec.masteryThreshold,
    progress,
  });
}
