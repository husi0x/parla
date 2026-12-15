"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Lock, Play, SkipForward } from "lucide-react";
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
  const [overallCefr, setOverallCefr] = useState<string>("A1");
  const [lessons, setLessons] = useState<PathLesson[]>([]);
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
          setLessons(d.lessons || []);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  return (
    <AppShell language={language} cefr={overallCefr}>
      <div className="space-y-10">
        {/* Expressive Course Intro Header */}
        <div className="border border-[#171717] bg-white hard-offset grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#1937E8] font-semibold">
                // CURRICULUM MAP · {language === "ES" ? "ESPAÑOL" : "ENGLISH"} · СТАРТ {overallCefr}
              </div>
              <h1 className="font-editorial text-4xl sm:text-5xl leading-none text-[#171717]">
                Учебная программа <span className="italic">A0–C1</span>
              </h1>
              <p className="text-sm text-[#52504B] leading-relaxed max-w-xl">
                Последовательный маршрут с учебными целями, грамматикой, целевой
                лексикой и порогом освоения. Каждый пройденный урок открывает
                следующий.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {CEFR_ORDER.map((lvl) => (
                <a
                  key={lvl}
                  href={`#level-${lvl}`}
                  className={`px-2.5 py-1 border border-[#171717] font-mono-tech text-xs font-semibold transition-colors ${
                    lvl === overallCefr
                      ? "bg-[#E5EB3C] text-[#171717]"
                      : "bg-[#F1EFE9] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                  }`}
                >
                  {lvl}
                </a>
              ))}
            </div>
          </div>
          <div className="hidden md:block md:col-span-4 border-l border-[#171717] bg-[#E7A8C6]/40">
            <img
              src="/art/sculpture-dialogue-pink.webp"
              alt="Classical sculpture risograph"
              className="w-full h-full object-cover block"
            />
          </div>
        </div>

        {loading ? (
          <div className="font-mono-tech text-xs uppercase tracking-widest text-[#52504B] py-8">
            ЗАГРУЖАЕМ ПРОГРАММУ...
          </div>
        ) : (
          <div className="space-y-10">
            {CEFR_ORDER.map((level) => {
              const levelLessons = lessons.filter((l) => l.cefrLevel === level);
              if (levelLessons.length === 0) return null;
              const meta = CEFR_META[level];

              return (
                <section key={level} id={`level-${level}`} className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#171717] pb-2">
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono-tech text-xs font-semibold px-2 py-0.5 bg-[#171717] text-[#E5EB3C]">
                        {level}
                      </span>
                      <h2 className="font-editorial text-3xl text-[#171717]">
                        {meta.title.replace(`${level} · `, "")}
                      </h2>
                    </div>
                    <span className="text-xs text-[#52504B]">{meta.subtitleRu}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {levelLessons.map((lesson) => {
                      const locked = lesson.status === "LOCKED";
                      return (
                        <div
                          key={lesson.code}
                          className={`border border-[#171717] p-5 flex flex-col justify-between gap-4 transition-colors ${
                            locked
                              ? "bg-[#F1EFE9]/60 opacity-65"
                              : "bg-white hover:hard-offset-sm"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                                {lesson.code} · {lesson.unitTitle}
                              </span>
                              <StatusBadge
                                status={lesson.status}
                                bestScore={lesson.bestScore}
                              />
                            </div>
                            <h3 className="font-semibold text-base text-[#171717] leading-snug">
                              {lesson.title}
                            </h3>
                            <p className="text-xs text-[#52504B] leading-relaxed">
                              {lesson.objective}
                            </p>
                            <div className="font-mono-tech text-[10px] text-[#52504B] pt-1">
                              GRAMMAR: {lesson.grammarTopic} · ПОРОГ{" "}
                              {Math.round(lesson.masteryThreshold * 100)}%
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-3 border-t border-[#171717]/15">
                            <span className="font-mono-tech text-[11px] text-[#52504B]">
                              ~{lesson.estimatedMinutes} МИН
                            </span>
                            {locked ? (
                              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[#52504B]">
                                <Lock className="w-3.5 h-3.5" />
                                ЗАКРЫТ
                              </span>
                            ) : (
                              <Link
                                href={`/lessons/${lesson.code}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-[11px] font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] transition-colors"
                              >
                                <Play className="w-3 h-3" />
                                {lesson.status === "COMPLETED"
                                  ? "ПОВТОРИТЬ"
                                  : lesson.status === "IN_PROGRESS"
                                  ? "ПРОДОЛЖИТЬ"
                                  : "ОТКРЫТЬ"}
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function StatusBadge({
  status,
  bestScore,
}: {
  status: PathLesson["status"];
  bestScore: number;
}) {
  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold px-2 py-0.5 bg-[#171717] text-[#E5EB3C]">
        <Check className="w-3 h-3" />
        {Math.round(bestScore * 100)}%
      </span>
    );
  }
  if (status === "SKIPPED") {
    return (
      <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-2 py-0.5 border border-[#171717]/30 bg-[#F1EFE9] text-[#52504B]">
        <SkipForward className="w-3 h-3" />
        НИЖЕ СТАРТА
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span className="font-mono-tech text-[10px] font-semibold px-2 py-0.5 bg-[#E5EB3C] text-[#171717] border border-[#171717]">
        В ПРОЦЕССЕ
      </span>
    );
  }
  if (status === "AVAILABLE") {
    return (
      <span className="font-mono-tech text-[10px] font-semibold px-2 py-0.5 bg-[#1937E8] text-[#F1EFE9]">
        ДОСТУПЕН
      </span>
    );
  }
  return (
    <span className="font-mono-tech text-[10px] text-[#52504B]">ЗАКРЫТ</span>
  );
}
