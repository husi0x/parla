"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Play, SkipForward } from "lucide-react";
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
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Учебная программа CEFR A0–C1 ({language === "ES" ? "Español" : "English"})
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Последовательный маршрут с учебными целями, грамматикой, целевой лексикой и критериями прохождения.
          </p>
        </div>

        {loading ? (
          <div className="text-sm text-slate-500 py-8">Загружаем программу...</div>
        ) : (
          <div className="space-y-8">
            {CEFR_ORDER.map((level) => {
              const levelLessons = lessons.filter((l) => l.cefrLevel === level);
              if (levelLessons.length === 0) return null;
              const meta = CEFR_META[level];

              return (
                <section key={level} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${meta.color}`}
                    >
                      {meta.title}
                    </span>
                    <span className="text-xs text-slate-500">{meta.subtitleRu}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {levelLessons.map((lesson) => {
                      const locked = lesson.status === "LOCKED";
                      return (
                        <div
                          key={lesson.code}
                          className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                            locked
                              ? "bg-stone-50/70 border-stone-200 opacity-75"
                              : "bg-white border-stone-200 hover:border-slate-400"
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-500">
                                {lesson.unitTitle}
                              </span>
                              <StatusBadge
                                status={lesson.status}
                                bestScore={lesson.bestScore}
                              />
                            </div>
                            <h3 className="font-semibold text-slate-900 text-base">
                              {lesson.title}
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {lesson.objective}
                            </p>
                            <div className="text-[11px] text-slate-400 pt-1">
                              Грамматика: {lesson.grammarTopic} · порог{" "}
                              {Math.round(lesson.masteryThreshold * 100)}%
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                            <span className="text-xs text-slate-500">
                              ~{lesson.estimatedMinutes} мин
                            </span>
                            {locked ? (
                              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                <Lock className="w-3.5 h-3.5" />
                                Откроется после предыдущего урока
                              </span>
                            ) : (
                              <Link
                                href={`/lessons/${lesson.code}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                              >
                                <Play className="w-3.5 h-3.5" />
                                {lesson.status === "COMPLETED"
                                  ? "Повторить"
                                  : lesson.status === "IN_PROGRESS"
                                  ? "Продолжить"
                                  : "Открыть урок"}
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
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
        <CheckCircle2 className="w-3 h-3" />
        Пройден ({Math.round(bestScore * 100)}%)
      </span>
    );
  }
  if (status === "SKIPPED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-stone-100 px-2 py-0.5 rounded-full">
        <SkipForward className="w-3 h-3" />
        Ниже старта
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span className="text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
        В процессе
      </span>
    );
  }
  if (status === "AVAILABLE") {
    return (
      <span className="text-xs font-medium text-slate-900 bg-stone-100 px-2 py-0.5 rounded-full">
        Доступен
      </span>
    );
  }
  return (
    <span className="text-xs text-slate-400">Закрыт</span>
  );
}
