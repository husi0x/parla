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
  const now = new Date();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const progressCount = await prisma.userLessonProgress.count({
    where: { profileId: profile.id },
  });
  if (progressCount === 0) {
    await syncLearningPathForProfile(
      profile.id,
      profile.language,
      profile.overallCefr
    );
  }

  const [
    skills,
    progresses,
    dueVocabCount,
    vocabTotal,
    vocabActive,
    recentSpeakingCount,
    storiesCount,
    mediaCount,
  ] = await Promise.all([
    prisma.skillAssessment.findMany({ where: { profileId: profile.id } }),
    prisma.userLessonProgress.findMany({ where: { profileId: profile.id } }),
    prisma.vocabItem.count({
      where: { profileId: profile.id, dueAt: { lte: now } },
    }),
    prisma.vocabItem.count({ where: { profileId: profile.id } }),
    prisma.vocabItem.count({
      where: { profileId: profile.id, activeUses: { gt: 0 } },
    }),
    prisma.speakingSession.count({
      where: {
        profileId: profile.id,
        createdAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.storySession.count({ where: { profileId: profile.id } }),
    prisma.customMediaItem.count({ where: { profileId: profile.id } }),
  ]);

  const curriculum = getCurriculum(profile.language);
  const completedLessons = progresses.filter((p) => p.status === "COMPLETED").length;
  const vocabPassive = Math.max(0, vocabTotal - vocabActive);

  const telemetry = {
    listeningMinutes: profile.listeningMinutes,
    speakingMinutes: profile.speakingMinutes,
    vocabTotal,
    vocabActive,
    vocabPassive,
    storiesCount,
    mediaCount,
  };

  return NextResponse.json({
    profile: {
      language: profile.language,
      overallCefr: profile.overallCefr,
      listeningMinutes: profile.listeningMinutes,
      speakingMinutes: profile.speakingMinutes,
    },
    skills,
    stats: {
      completedLessons,
      totalLessons: curriculum.length,
      dueVocabCount,
      totalVocabCount: vocabTotal,
      recentSpeakingCount,
    },
    telemetry,
    ...telemetry,
  });
}
