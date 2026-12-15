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
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#171717] pb-5">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
              Оценка по 6 навыкам
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
              Прогресс
            </h1>
          </div>
          <Link
            href="/placement"
            className="inline-flex items-center justify-center h-9 px-4 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] self-start whitespace-nowrap"
          >
            Обновить диагностику →
          </Link>
        </div>

        {data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#171717] bg-white divide-x divide-y sm:divide-y-0 divide-[#171717]">
              <MetricCard
                label="ТЕКУЩИЙ УРОВЕНЬ"
                value={`CEFR ${data.profile.overallCefr}`}
                accent
              />
              <MetricCard
                label="ПРОЙДЕНО УРОКОВ"
                value={`${data.stats.completedLessons} / ${data.stats.totalLessons}`}
              />
              <MetricCard
                label="СЛОВ В FSRS"
                value={String(data.stats.totalVocabCount)}
              />
              <MetricCard
                label="РАЗГОВОР (7 ДН.)"
                value={String(data.stats.recentSpeakingCount)}
              />
            </div>

            <div className="border border-[#171717] bg-white">
              <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-3 font-mono-tech text-[11px] uppercase tracking-widest font-semibold">
                ДЕТАЛИЗАЦИЯ ПО 6 НАВЫКАМ
              </div>
              <div className="p-6 space-y-5">
                {data.skills.map((s) => (
                  <div key={s.skill} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#171717]">
                        {SKILL_NAMES[s.skill] || s.skill}
                      </span>
                      <span
                        className={`font-mono-tech text-xs font-semibold px-2 py-0.5 ${
                          s.status === "ASSESSED"
                            ? "bg-[#171717] text-[#E5EB3C]"
                            : "bg-[#E7A8C6] text-[#80254A]"
                        }`}
                      >
                        {s.status === "ASSESSED" ? s.cefrLevel : "НЕ ОЦЕНЁН"}
                      </span>
                    </div>
                    <div className="h-2.5 w-full border border-[#171717] bg-[#F1EFE9]">
                      <div
                        className={`h-full ${
                          s.status === "ASSESSED" ? "bg-[#1937E8]" : "bg-[#E7A8C6]"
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
                      <p className="text-xs text-[#52504B]">{s.notes}</p>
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

function MetricCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={`p-5 ${accent ? "bg-[#1937E8] text-[#F1EFE9]" : ""}`}>
      <div
        className={`font-mono-tech text-[10px] uppercase tracking-widest ${
          accent ? "text-[#E5EB3C]" : "text-[#52504B]"
        }`}
      >
        {label}
      </div>
      <div className="font-editorial text-3xl leading-none mt-2">{value}</div>
    </div>
  );
}
