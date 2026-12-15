import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  getCurriculum,
  getNextRecommendedLesson,
  syncLearningPathForProfile,
} from "@/lib/curriculum";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;
  const now = new Date();

  const progressCount = await prisma.userLessonProgress.count({
    where: { profileId: profile.id },
  });
  if (progressCount === 0) {
    await syncLearningPathForProfile(profile.id, profile.language, profile.overallCefr);
  }

  const [
    skills,
    progresses,
    dueVocabCount,
    totalVocabCount,
    recentErrors,
    recentSpeakingCount,
    nextLesson,
    memories,
  ] = await Promise.all([
    prisma.skillAssessment.findMany({ where: { profileId: profile.id } }),
    prisma.userLessonProgress.findMany({ where: { profileId: profile.id } }),
    prisma.vocabItem.count({
      where: { profileId: profile.id, dueAt: { lte: now } },
    }),
    prisma.vocabItem.count({ where: { profileId: profile.id } }),
    prisma.errorLog.findMany({
      where: { profileId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.speakingSession.count({
      where: {
        profileId: profile.id,
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
    }),
    getNextRecommendedLesson(profile.id, profile.language),
    prisma.tutorMemory.findMany({
      where: { profileId: profile.id },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
  ]);

  const curriculum = getCurriculum(profile.language);
  const completedCount = progresses.filter((p) => p.status === "COMPLETED").length;

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    profile,
    skills,
    nextLesson,
    stats: {
      completedLessons: completedCount,
      totalLessons: curriculum.length,
      dueVocabCount,
      totalVocabCount,
      recentSpeakingCount,
    },
    recentErrors,
    memories,
  });
}
