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
      <div className="space-y-5 sm:space-y-8">
        {/* Compact Course Intro Bar */}
        <div className="border border-[#171717] bg-white flex flex-col-reverse sm:flex-row overflow-hidden">
          <div className="sm:flex-1 p-4 sm:p-7 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-1.5">
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                {language === "ES" ? "Испанский" : "Английский"} · уровень {overallCefr} · пройдено {completedTotal} из {lessons.length}
              </div>
              <h1 className="section-title">
                Программа <span className="italic">A0–C1</span>
              </h1>
            </div>
            <div className="grid grid-cols-6 sm:flex sm:flex-wrap gap-1.5">
              {CEFR_ORDER.map((lvl) => {
                const open = Boolean(expandedLevels[lvl]);
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => toggleLevel(lvl)}
                    className={`inline-flex items-center justify-center h-11 w-full sm:h-8 sm:w-10 border border-[#171717] font-mono-tech text-[11px] leading-none font-semibold cursor-pointer transition-colors ${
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
          <div className="relative h-24 sm:h-auto sm:w-36 md:w-44 shrink-0 overflow-hidden border-b sm:border-b-0 sm:border-l border-[#171717] bg-[#E7A8C6]/35">
            <img
              src="/art/sculpture-dialogue-pink.webp"
              alt=""
              className="absolute inset-0 w-full h-full object-cover object-[center_38%] scale-[2.4] sm:object-center sm:scale-[1.35]"
            />
          </div>
        </div>

        {loading ? (
          <div className="font-mono-tech text-xs uppercase tracking-widest text-[#52504B] py-8">
            ЗАГРУЖАЕМ ПРОГРАММУ...
          </div>
        ) : (
          /* Collapsible Vertical Learning Feed with clean spacing between levels */
          <div className="space-y-3">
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
                <section key={level} className="border border-[#171717] bg-white">
                  {/* Level Accordion Header */}
                  <button
                    type="button"
                    onClick={() => toggleLevel(level)}
                    aria-expanded={isOpen}
                    className={`w-full px-5 py-4 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                      hasActive
                        ? "bg-[#E5EB3C]/35 hover:bg-[#E5EB3C]/55"
                        : "bg-[#F1EFE9]/75 hover:bg-[#F1EFE9]"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center h-7 w-10 font-mono-tech text-xs leading-none font-semibold shrink-0 ${
                          hasActive
                            ? "bg-[#1937E8] text-[#F1EFE9]"
                            : "bg-[#171717] text-[#E5EB3C]"
                        }`}
                      >
                        {level}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <span className="font-editorial text-2xl sm:text-[26px] leading-none text-[#171717]">
                            {meta.title.replace(`${level} · `, "")}
                          </span>
                          {hasActive && (
                            <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                              ТЕКУЩИЙ
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#52504B] leading-snug">
                          {meta.subtitleRu}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3.5 shrink-0 font-mono-tech text-xs text-[#52504B] tabular-nums">
                      <span>
                        {doneInLevel}/{levelLessons.length}
                      </span>
                      <span className="text-[#171717] font-semibold w-4 text-center">
                        {isOpen ? "−" : "+"}
                      </span>
                    </div>
                  </button>

                  {/* Comfortable Vertical Lesson Rows */}
                  {isOpen && (
                    <div className="border-t border-[#171717] divide-y divide-[#171717]/15">
                      {levelLessons.map((lesson) => {
                        const locked = lesson.status === "LOCKED";
                        const isCurrent = lesson.code === currentLessonCode;
                        const isNext = lesson.code === nextLessonCode;

                        return (
                          <div
                            key={lesson.code}
                            className={`px-5 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                              isCurrent
                                ? "bg-[#E5EB3C]/20 border-l-4 border-l-[#1937E8]"
                                : isNext
                                ? "bg-white border-l-4 border-l-[#E5EB3C]"
                                : locked
                                ? "bg-[#F1EFE9]/35 opacity-65"
                                : "bg-white hover:bg-[#F1EFE9]/40"
                            }`}
                          >
                            <div className="min-w-0 space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center h-5 font-mono-tech text-[10px] leading-none text-[#52504B] mr-1">
                                  {lesson.code}
                                </span>
                                {isCurrent && (
                                  <span className="inline-flex items-center h-5 px-2 border border-[#1937E8] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-[10px] leading-none uppercase tracking-wider font-semibold">
                                    Сейчас
                                  </span>
                                )}
                                {isNext && !isCurrent && (
                                  <span className="inline-flex items-center h-5 px-2 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-[10px] leading-none uppercase tracking-wider font-semibold">
                                    Далее
                                  </span>
                                )}
                                <StatusPill
                                  status={lesson.status}
                                  bestScore={lesson.bestScore}
                                />
                              </div>

                              <div className="font-semibold text-[15px] text-[#171717] leading-snug">
                                {lesson.title}
                              </div>
                              <div className="text-xs text-[#52504B] leading-relaxed">
                                {lesson.grammarTopic}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#171717]/10">
                              <span className="font-mono-tech text-xs text-[#52504B] tabular-nums whitespace-nowrap">
                                ~{lesson.estimatedMinutes} мин
                              </span>

                              {locked ? (
                                <span className="inline-flex items-center justify-center gap-1.5 h-9 sm:w-[136px] px-3.5 border border-[#171717]/25 font-mono-tech text-[11px] leading-none uppercase text-[#52504B] whitespace-nowrap">
                                  <IconLock size={12} />
                                  <span>Закрыт</span>
                                </span>
                              ) : (
                                <Link
                                  href={`/lessons/${lesson.code}`}
                                  className={`inline-flex items-center justify-center gap-1.5 h-9 sm:w-[136px] px-3.5 border border-[#171717] font-mono-tech text-[11px] leading-none font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                                    isCurrent
                                      ? "bg-[#1937E8] text-[#F1EFE9] hover:bg-[#E5EB3C] hover:text-[#171717]"
                                      : "bg-white text-[#171717] hover:bg-[#E5EB3C]"
                                  }`}
                                >
                                  <IconPlay size={11} />
                                  <span>
                                    {lesson.status === "COMPLETED"
                                      ? "Повторить"
                                      : lesson.status === "IN_PROGRESS"
                                      ? "Продолжить"
                                      : "Начать"}
                                  </span>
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
      <span className="inline-flex items-center gap-1 h-5 px-2 border border-[#171717] bg-[#171717] text-[#E5EB3C] font-mono-tech text-[10px] leading-none font-semibold tabular-nums">
        <IconCheck size={11} />
        <span>{Math.round(bestScore * 100)}%</span>
      </span>
    );
  }
  if (status === "SKIPPED") {
    return (
      <span className="inline-flex items-center gap-1 h-5 px-2 border border-[#171717]/30 bg-[#F1EFE9] text-[#52504B] font-mono-tech text-[10px] leading-none">
        <IconSkip size={11} />
        <span>Пропущен</span>
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span className="inline-flex items-center h-5 px-2 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-[10px] leading-none font-semibold">
        В процессе
      </span>
    );
  }
  return null;
}
