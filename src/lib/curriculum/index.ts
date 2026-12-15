import type { CefrLevel, Language } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ENGLISH_CURRICULUM } from "./english";
import { SPANISH_CURRICULUM } from "./spanish";
import { cefrIndex, type LessonSpec } from "./types";

export * from "./types";

export function getCurriculum(language: Language): LessonSpec[] {
  return language === "ES" ? SPANISH_CURRICULUM : ENGLISH_CURRICULUM;
}

export function getLessonSpec(code: string): LessonSpec | undefined {
  return [...ENGLISH_CURRICULUM, ...SPANISH_CURRICULUM].find((l) => l.code === code);
}

export async function syncLearningPathForProfile(
  profileId: string,
  language: Language,
  startCefr: CefrLevel
) {
  const curriculum = getCurriculum(language);
  const startIdx = cefrIndex(startCefr);

  const existing = await prisma.userLessonProgress.findMany({
    where: { profileId },
  });
  const existingMap = new Map(existing.map((e) => [e.lessonCode, e]));

  let firstAvailableSet = false;

  for (const lesson of curriculum) {
    const lessonIdx = cefrIndex(lesson.cefrLevel);
    const current = existingMap.get(lesson.code);

    if (current && (current.status === "COMPLETED" || current.status === "IN_PROGRESS")) {
      continue;
    }

    let status: "SKIPPED" | "AVAILABLE" | "LOCKED";
    if (lessonIdx < startIdx) {
      status = "SKIPPED";
    } else if (!firstAvailableSet) {
      status = "AVAILABLE";
      firstAvailableSet = true;
    } else {
      status = "LOCKED";
    }

    await prisma.userLessonProgress.upsert({
      where: { profileId_lessonCode: { profileId, lessonCode: lesson.code } },
      update: current ? {} : { status },
      create: {
        profileId,
        lessonCode: lesson.code,
        status,
      },
    });
  }
}

export async function unlockNextLessons(profileId: string, language: Language) {
  const curriculum = getCurriculum(language);
  const progresses = await prisma.userLessonProgress.findMany({
    where: { profileId },
  });
  const statusMap = new Map(progresses.map((p) => [p.lessonCode, p.status]));

  for (const lesson of curriculum) {
    const currentStatus = statusMap.get(lesson.code);
    if (currentStatus && currentStatus !== "LOCKED") continue;

    const prereqsMet = lesson.prerequisites.every((code) => {
      const st = statusMap.get(code);
      return st === "COMPLETED" || st === "SKIPPED";
    });

    if (prereqsMet) {
      await prisma.userLessonProgress.upsert({
        where: { profileId_lessonCode: { profileId, lessonCode: lesson.code } },
        update: { status: "AVAILABLE" },
        create: {
          profileId,
          lessonCode: lesson.code,
          status: "AVAILABLE",
        },
      });
      statusMap.set(lesson.code, "AVAILABLE");
    }
  }
}

export async function getNextRecommendedLesson(
  profileId: string,
  language: Language
): Promise<LessonSpec | null> {
  const curriculum = getCurriculum(language);
  const progresses = await prisma.userLessonProgress.findMany({
    where: { profileId },
  });
  const statusMap = new Map(progresses.map((p) => [p.lessonCode, p.status]));

  const inProgress = curriculum.find((l) => statusMap.get(l.code) === "IN_PROGRESS");
  if (inProgress) return inProgress;

  const available = curriculum.find((l) => statusMap.get(l.code) === "AVAILABLE");
  if (available) return available;

  return curriculum[0] ?? null;
}
