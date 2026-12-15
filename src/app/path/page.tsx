"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  IconCheck,
  IconLock,
  IconPlay,
  IconSkip,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { CEFR_META, CEFR_ORDER } from "@/lib/curriculum/types";
import type { CefrLevel } from "@prisma/client";

interface PathLesson {
  code: string;
  cefrLevel: CefrLevel;
  unitCode: string;
  unitTitle: string;
  title: string;
  objective: string;
  grammarTopic: string;
  estimatedMinutes: number;
  masteryThreshold: number;
  status: "LOCKED" | "AVAILABLE" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
  bestScore: number;
  attempts: number;
}

export default function LearningPathPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [overallCefr, setOverallCefr] = useState<CefrLevel>("A1");
  const [lessons, setLessons] = useState<PathLesson[]>([]);
  const [expandedLevels, setExpandedLevels] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/curriculum")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (d) {
          setLanguage(d.language);
          setOverallCefr(d.overallCefr);
          const list: PathLesson[] = d.lessons || [];
          setLessons(list);

          // Expand ONLY the active level containing the current/next lesson by default
          const activeLesson =
            list.find((l) => l.status === "IN_PROGRESS") ||
            list.find((l) => l.status === "AVAILABLE") ||
            list.find((l) => l.cefrLevel === d.overallCefr) ||
            list[0];
          if (activeLesson) {
            setExpandedLevels({ [activeLesson.cefrLevel]: true });
          }
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const currentLessonCode = useMemo(() => {
    return (
      lessons.find((l) => l.status === "IN_PROGRESS")?.code ||
      lessons.find((l) => l.status === "AVAILABLE")?.code ||
      null
    );
  }, [lessons]);

  const nextLessonCode = useMemo(() => {
    if (!currentLessonCode) return null;
    const idx = lessons.findIndex((l) => l.code === currentLessonCode);
    return idx >= 0 && idx + 1 < lessons.length ? lessons[idx + 1].code : null;
  }, [lessons, currentLessonCode]);

  function toggleLevel(level: CefrLevel) {
    setExpandedLevels((prev) => ({ ...prev, [level]: !prev[level] }));
  }

  const completedTotal = lessons.filter((l) => l.status === "COMPLETED").length;

  return (
    <AppShell language={language} cefr={overallCefr}>
      <div className="space-y-6">
        {/* Compact Course Intro Bar */}
        <div className="border border-[#171717] bg-white flex overflow-hidden">
          <div className="flex-1 p-5 flex flex-col justify-between gap-3 min-w-0">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                // ПРОГРАММА {language === "ES" ? "ESPAÑOL" : "ENGLISH"} · СТАРТ {overallCefr} · ПРОЙДЕНО {completedTotal}/{lessons.length}
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
                Учебная лента <span className="italic">A0–C1</span>
              </h1>
            </div>
            <div className="flex flex-wrap gap-1">
              {CEFR_ORDER.map((lvl) => {
                const open = Boolean(expandedLevels[lvl]);
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => toggleLevel(lvl)}
                    className={`px-2 py-0.5 border border-[#171717] font-mono-tech text-[11px] font-semibold cursor-pointer transition-colors ${
                      open
                        ? "bg-[#171717] text-[#E5EB3C]"
                        : lvl === overallCefr
                        ? "bg-[#E5EB3C] text-[#171717]"
                        : "bg-[#F1EFE9] text-[#171717] hover:bg-white"
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="hidden sm:block w-28 md:w-32 shrink-0 border-l border-[#171717] bg-[#E7A8C6]/35">
            <img
              src="/art/sculpture-dialogue-pink.webp"
              alt="Sculpture print"
              className="w-full h-full object-cover block"
            />
          </div>
        </div>

        {loading ? (
          <div className="font-mono-tech text-xs uppercase tracking-widest text-[#52504B] py-8">
            ЗАГРУЖАЕМ ПРОГРАММУ...
          </div>
        ) : (
          /* Collapsible Vertical Learning Feed */
          <div className="border border-[#171717] bg-white divide-y divide-[#171717]">
            {CEFR_ORDER.map((level) => {
              const levelLessons = lessons.filter((l) => l.cefrLevel === level);
              if (levelLessons.length === 0) return null;
              const meta = CEFR_META[level];
              const isOpen = Boolean(expandedLevels[level]);
              const doneInLevel = levelLessons.filter(
                (l) => l.status === "COMPLETED"
              ).length;
              const hasActive = levelLessons.some(
                (l) => l.code === currentLessonCode
              );

              return (
                <section key={level}>
                  {/* Level Accordion Header */}
                  <button
                    type="button"
                    onClick={() => toggleLevel(level)}
                    aria-expanded={isOpen}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      hasActive
                        ? "bg-[#E5EB3C]/35 hover:bg-[#E5EB3C]/55"
                        : "bg-[#F1EFE9]/80 hover:bg-[#F1EFE9]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono-tech text-xs font-semibold px-2 py-0.5 shrink-0 ${
                          hasActive
                            ? "bg-[#1937E8] text-[#F1EFE9]"
                            : "bg-[#171717] text-[#E5EB3C]"
                        }`}
                      >
                        {level}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-editorial text-2xl leading-none text-[#171717]">
                            {meta.title.replace(`${level} · `, "")}
                          </span>
                          {hasActive && (
                            <span className="font-mono-tech text-[9px] uppercase tracking-widest text-[#1937E8] font-semibold">
                              ТЕКУЩИЙ
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#52504B] truncate mt-0.5">
                          {meta.subtitleRu}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono-tech text-[11px] text-[#52504B] tabular-nums">
                      <span>
                        {doneInLevel}/{levelLessons.length}
                      </span>
                      <span className="text-[#171717] font-semibold w-4 text-center">
                        {isOpen ? "−" : "+"}
                      </span>
                    </div>
                  </button>

                  {/* Compact Vertical Lesson Rows */}
                  {isOpen && (
                    <div className="border-t border-[#171717] divide-y divide-[#171717]/15">
                      {levelLessons.map((lesson) => {
                        const locked = lesson.status === "LOCKED";
                        const isCurrent = lesson.code === currentLessonCode;
                        const isNext = lesson.code === nextLessonCode;

                        return (
                          <div
                            key={lesson.code}
                            className={`px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                              isCurrent
                                ? "bg-[#E5EB3C]/20 border-l-4 border-l-[#1937E8]"
                                : isNext
                                ? "bg-white border-l-4 border-l-[#E5EB3C]"
                                : locked
                                ? "bg-[#F1EFE9]/35 opacity-65"
                                : "bg-white hover:bg-[#F1EFE9]/40"
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-tech text-[10px] text-[#52504B]">
                                  {lesson.code}
                                </span>
                                {isCurrent && (
                                  <span className="font-mono-tech text-[9px] uppercase tracking-widest px-1.5 py-0.5 bg-[#1937E8] text-[#F1EFE9] font-semibold">
                                    СЕЙЧАС
                                  </span>
                                )}
                                {isNext && !isCurrent && (
                                  <span className="font-mono-tech text-[9px] uppercase tracking-widest px-1.5 py-0.5 bg-[#E5EB3C] text-[#171717] border border-[#171717]/40 font-semibold">
                                    ДАЛЕЕ
                                  </span>
                                )}
                                <StatusPill
                                  status={lesson.status}
                                  bestScore={lesson.bestScore}
                                />
                              </div>

                              <div className="font-semibold text-sm text-[#171717] leading-snug">
                                {lesson.title}
                              </div>
                              <div className="text-xs text-[#52504B] truncate">
                                {lesson.grammarTopic}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <span className="font-mono-tech text-[11px] text-[#52504B] tabular-nums">
                                ~{lesson.estimatedMinutes}м
                              </span>

                              {locked ? (
                                <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase text-[#52504B] px-2.5 py-1.5 border border-[#171717]/25">
                                  <IconLock size={12} /> Закрыт
                                </span>
                              ) : (
                                <Link
                                  href={`/lessons/${lesson.code}`}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#171717] font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                                    isCurrent
                                      ? "bg-[#1937E8] text-[#F1EFE9] hover:bg-[#E5EB3C] hover:text-[#171717]"
                                      : "bg-white text-[#171717] hover:bg-[#E5EB3C]"
                                  }`}
                                >
                                  <IconPlay size={11} />
                                  {lesson.status === "COMPLETED"
                                    ? "Повторить"
                                    : lesson.status === "IN_PROGRESS"
                                    ? "Продолжить"
                                    : "Начать"}
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function StatusPill({
  status,
  bestScore,
}: {
  status: PathLesson["status"];
  bestScore: number;
}) {
  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 bg-[#171717] text-[#E5EB3C] tabular-nums">
        <IconCheck size={11} />
        {Math.round(bestScore * 100)}%
      </span>
    );
  }
  if (status === "SKIPPED") {
    return (
      <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-1.5 py-0.5 bg-[#F1EFE9] text-[#52504B] border border-[#171717]/25">
        <IconSkip size={11} />
        Пропущен
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 bg-[#E5EB3C] text-[#171717] border border-[#171717]">
        В процессе
      </span>
    );
  }
  return null;
}
