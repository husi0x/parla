"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

const SKILL_NAMES: Record<string, string> = {
  GRAMMAR: "Грамматика",
  VOCABULARY: "Словарный запас",
  READING: "Чтение",
  LISTENING: "Аудирование",
  WRITING: "Письмо",
  SPEAKING: "Разговорная речь",
};

const LEVEL_WIDTH: Record<string, string> = {
  A0: "15%",
  A1: "30%",
  A2: "48%",
  B1: "66%",
  B2: "83%",
  C1: "100%",
};

export default function ProgressPage() {
  const router = useRouter();
  const [data, setData] = useState<{
    profile: { language: "EN" | "ES"; overallCefr: string };
    skills: Array<{
      skill: string;
      cefrLevel: string;
      status: "ASSESSED" | "UNASSESSED";
      score: number;
      notes?: string;
    }>;
    stats: {
      completedLessons: number;
      totalLessons: number;
      dueVocabCount: number;
      totalVocabCount: number;
      recentSpeakingCount: number;
    };
    recentErrors: Array<{
      id: string;
      grammarTopic: string;
      userInput: string;
      expectedInput: string;
      explanationRu: string;
    }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (d) setData(d);
      });
  }, [router]);

  return (
    <AppShell
      language={data?.profile.language}
      cefr={data?.profile.overallCefr}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Прогресс и навыки</h1>
            <p className="text-sm text-slate-500 mt-1">
              Отдельная динамика по каждому из 6 языковых навыков.
            </p>
          </div>
          <Link
            href="/placement"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-medium text-slate-700 hover:bg-stone-50"
          >
            Обновить диагностику
          </Link>
        </div>

        {data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <MetricCard
                label="Текущий уровень"
                value={`CEFR ${data.profile.overallCefr}`}
              />
              <MetricCard
                label="Пройдено уроков"
                value={`${data.stats.completedLessons} / ${data.stats.totalLessons}`}
              />
              <MetricCard
                label="Слов в словаре FSRS"
                value={String(data.stats.totalVocabCount)}
              />
              <MetricCard
                label="Разговорных сессий (7 дн.)"
                value={String(data.stats.recentSpeakingCount)}
              />
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Профиль по 6 навыкам
              </h2>
              <div className="space-y-4">
                {data.skills.map((s) => (
                  <div key={s.skill} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        {SKILL_NAMES[s.skill] || s.skill}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {s.status === "ASSESSED" ? s.cefrLevel : "Не оценён"}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          s.status === "ASSESSED" ? "bg-slate-900" : "bg-stone-300"
                        }`}
                        style={{
                          width:
                            s.status === "ASSESSED"
                              ? LEVEL_WIDTH[s.cefrLevel] || "30%"
                              : "8%",
                        }}
                      />
                    </div>
                    {s.notes && (
                      <p className="text-xs text-slate-500">{s.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold text-slate-900 mt-1">{value}</div>
    </div>
  );
}
