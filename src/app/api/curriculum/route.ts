import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getCurriculum, syncLearningPathForProfile } from "@/lib/curriculum";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;
  const existingCount = await prisma.userLessonProgress.count({
    where: { profileId: profile.id },
  });

  if (existingCount === 0) {
    await syncLearningPathForProfile(profile.id, profile.language, profile.overallCefr);
  }

  const [curriculum, progresses] = await Promise.all([
    Promise.resolve(getCurriculum(profile.language)),
    prisma.userLessonProgress.findMany({ where: { profileId: profile.id } }),
  ]);

  const progressMap = new Map(progresses.map((p) => [p.lessonCode, p]));

  const lessons = curriculum.map((spec) => {
    const prog = progressMap.get(spec.code);
    return {
      ...spec,
      status: prog?.status ?? "LOCKED",
      bestScore: prog?.bestScore ?? 0,
      attempts: prog?.attempts ?? 0,
      completedAt: prog?.completedAt ?? null,
    };
  });

  return NextResponse.json({
    language: profile.language,
    overallCefr: profile.overallCefr,
    lessons,
  });
}
