"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconArrowRight,
  IconHeadphones,
  IconMic,
  IconVocab,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { CollapsiblePanel, PageHeader } from "@/components/LayoutPrimitives";

interface DashboardData {
  user: { name: string; email: string };
  profile: {
    language: "EN" | "ES";
    overallCefr: string;
    placementCompleted: boolean;
    dailyGoalMinutes: number;
  };
  skills: Array<{
    skill: string;
    cefrLevel: string;
    status: "ASSESSED" | "UNASSESSED";
    score: number;
  }>;
  nextLesson: {
    code: string;
    cefrLevel: string;
    unitTitle: string;
    title: string;
    objective: string;
    grammarTopic: string;
    estimatedMinutes: number;
  } | null;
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
  memories: Array<{
    id: string;
    category: string;
    content: string;
  }>;
}

const SKILL_NAMES: Record<string, string> = {
  GRAMMAR: "Грамматика",
  VOCABULARY: "Словарь",
  READING: "Чтение",
  LISTENING: "Аудирование",
  WRITING: "Письмо",
  SPEAKING: "Разговор",
};

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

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
      })
      .finally(() => setLoading(false));
  }, [router]);

  if (loading) {
    return (
      <AppShell>
        <div className="py-12 text-center font-mono-tech text-xs uppercase tracking-widest text-[#52504B]">
          ЗАГРУЖАЕМ ПЛАН НА СЕГОДНЯ...
        </div>
      </AppShell>
    );
  }

  if (!data) return null;

  const { user, profile, skills, nextLesson, stats, recentErrors, memories } = data;
  const coursePct =
    stats.totalLessons > 0
      ? Math.round((stats.completedLessons / stats.totalLessons) * 100)
      : 0;

  return (
    <AppShell
      userName={user.name}
      language={profile.language}
      cefr={profile.overallCefr}
    >
      <div className="space-y-7">
        {/* Compact Header + Daily Progress Indicator */}
        <PageHeader
          eyebrow={`${profile.language === "ES" ? "Испанский" : "Английский"} · уровень ${profile.overallCefr}`}
          title="Сегодня"
          right={
            <div className="flex flex-wrap items-center gap-2">
              {!profile.placementCompleted && (
                <Link
                  href="/placement"
                  className="px-3 py-1.5 border border-[#171717] bg-[#E5EB3C] font-mono-tech text-[11px] font-semibold uppercase tracking-wider"
                >
                  Диагностика →
                </Link>
              )}
              <div className="flex items-center gap-2.5 border border-[#171717] bg-white px-3 py-1.5">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] tabular-nums">
                  КУРС {stats.completedLessons}/{stats.totalLessons}
                </span>
                <div className="w-16 h-1.5 bg-[#F1EFE9] border border-[#171717]/40">
                  <div
                    className="h-full bg-[#1937E8]"
                    style={{ width: `${Math.max(4, coursePct)}%` }}
                  />
                </div>
                <span className="font-mono-tech text-[10px] font-semibold text-[#171717] tabular-nums">
                  {profile.dailyGoalMinutes}м
                </span>
              </div>
            </div>
          }
        />

        {/* Prominent but Compact Next Lesson Hero */}
        {nextLesson && (
          <div className="border border-[#171717] bg-[#1937E8] text-[#F1EFE9] hard-offset-sm flex flex-col-reverse sm:flex-row overflow-hidden">
            <div className="sm:flex-1 p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-5 min-w-0">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[10px] leading-none uppercase tracking-widest">
                  <span className="inline-flex items-center h-5 px-2 bg-[#E5EB3C] text-[#171717] border border-[#171717] font-semibold">
                    {nextLesson.cefrLevel}
                  </span>
                  <span className="inline-flex items-center h-5 px-2 border border-[#F1EFE9]/45">
                    {nextLesson.code}
                  </span>
                  <span className="opacity-85 leading-snug sm:truncate">
                    {nextLesson.unitTitle} · ~{nextLesson.estimatedMinutes} мин
                  </span>
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl leading-[1.08]">
                  {nextLesson.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#F1EFE9]/85 leading-relaxed line-clamp-2 max-w-xl">
                  {nextLesson.objective}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href={`/lessons/${nextLesson.code}`}
                  className="inline-flex items-center justify-center gap-2 flex-1 sm:flex-none h-11 sm:h-10 px-3 sm:px-4 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#F1EFE9] transition-colors whitespace-nowrap"
                >
                  <span>Начать урок</span>
                  <IconArrowRight size={14} />
                </Link>
                <Link
                  href="/path"
                  className="inline-flex items-center justify-center flex-1 sm:flex-none h-11 sm:h-10 px-3 sm:px-4 border border-[#F1EFE9]/50 font-mono-tech text-[11px] leading-none uppercase tracking-wider hover:bg-[#F1EFE9] hover:text-[#171717] transition-colors whitespace-nowrap"
                >
                  Программа →
                </Link>
              </div>
            </div>

            <div className="relative h-24 sm:h-auto sm:w-40 md:w-48 shrink-0 overflow-hidden border-b sm:border-b-0 sm:border-l border-[#171717] bg-[#F1EFE9]">
              <img
                src="/art/archive-fragment-yellow.webp"
                alt=""
                className="absolute inset-0 w-full h-full object-cover object-[center_39%] sm:object-center"
              />
            </div>
          </div>
        )}

        {/* Three Compact Daily Practice Blocks */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#171717] bg-[#171717]/15 gap-px">
          <Link
            href="/vocabulary"
            className="bg-white p-5 hover:bg-[#E5EB3C]/30 transition-colors flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                <IconVocab size={13} /> FSRS
              </span>
              <span
                className={`font-mono-tech text-[10px] px-1.5 py-0.5 font-semibold border border-[#171717] tabular-nums ${
                  stats.dueVocabCount > 0
                    ? "bg-[#E5EB3C] text-[#171717]"
                    : "bg-[#F1EFE9] text-[#52504B]"
                }`}
              >
                {stats.dueVocabCount} карт.
              </span>
            </div>
            <div>
              <div className="font-semibold text-sm text-[#171717]">
                Повторение слов
              </div>
              <div className="text-[11px] text-[#52504B] mt-0.5">
                Всего в словаре: {stats.totalVocabCount}
              </div>
            </div>
          </Link>

          <Link
            href="/speaking"
            className="bg-white p-5 hover:bg-[#E7A8C6]/30 transition-colors flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
                <IconMic size={13} /> VOICE
              </span>
              <span className="font-mono-tech text-[10px] text-[#52504B] tabular-nums">
                {stats.recentSpeakingCount} / 7д
              </span>
            </div>
            <div>
              <div className="font-semibold text-sm text-[#171717]">
                Разговор и Shadowing
              </div>
              <div className="text-[11px] text-[#52504B] mt-0.5">
                Диалог с ИИ и запись речи
              </div>
            </div>
          </Link>

          <Link
            href="/listening"
            className="bg-white p-5 hover:bg-[#1937E8]/10 transition-colors flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                <IconHeadphones size={13} /> AUDIO
              </span>
              <span className="font-mono-tech text-[10px] text-[#52504B]">
                0.75–1.15x
              </span>
            </div>
            <div>
              <div className="font-semibold text-sm text-[#171717]">
                Аудирование
              </div>
              <div className="text-[11px] text-[#52504B] mt-0.5">
                Живая речь и связки
              </div>
            </div>
          </Link>
        </div>

        {/* Compact 6-Skill Strip */}
        <div className="border border-[#171717] bg-white">
          <div className="border-b border-[#171717]/20 px-4 py-2 flex items-center justify-between bg-[#F1EFE9]/70">
            <span className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold text-[#171717]">
              ПРОФИЛЬ НАВЫКОВ
            </span>
            <Link
              href="/progress"
              className="font-mono-tech text-[10px] uppercase tracking-wider text-[#1937E8] hover:underline"
            >
              Статистика →
            </Link>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 bg-[#171717]/15 gap-px">
            {skills.map((s) => (
              <div key={s.skill} className="bg-white px-4 py-3.5">
                <div className="font-mono-tech text-[9px] uppercase tracking-wider text-[#52504B] truncate">
                  {SKILL_NAMES[s.skill] || s.skill}
                </div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="font-editorial text-2xl leading-none text-[#171717]">
                    {s.status === "ASSESSED" ? s.cefrLevel : "—"}
                  </span>
                  <span className="font-mono-tech text-[9px] text-[#52504B] tabular-nums">
                    {s.status === "ASSESSED"
                      ? `${Math.round(s.score * 100)}%`
                      : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Collapsible Tutor Memory & Recent Errors (out of main noise by default) */}
        <CollapsiblePanel
          title="Память преподавателя и последние ошибки"
          badge={`${memories.length} зам. · ${recentErrors.length} ош.`}
          defaultOpen={false}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                ЗАМЕТКИ ПРЕПОДАВАТЕЛЯ
              </div>
              {memories.length === 0 ? (
                <p className="text-xs text-[#52504B]">
                  Появятся после диагностики и первых уроков.
                </p>
              ) : (
                <ul className="space-y-2">
                  {memories.map((m) => (
                    <li
                      key={m.id}
                      className="text-xs text-[#171717] border-l-2 border-[#1937E8] pl-2.5 leading-relaxed"
                    >
                      {m.content}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
                  НЕДАВНИЕ ОШИБКИ
                </span>
                <Link
                  href="/vocabulary"
                  className="font-mono-tech text-[10px] uppercase text-[#1937E8] hover:underline"
                >
                  Все →
                </Link>
              </div>
              {recentErrors.length === 0 ? (
                <p className="text-xs text-[#52504B]">Ошибок пока не зафиксировано.</p>
              ) : (
                <div className="space-y-1.5">
                  {recentErrors.slice(0, 3).map((e) => (
                    <div key={e.id} className="text-xs leading-snug">
                      <span className="line-through text-[#80254A]">{e.userInput}</span>{" "}
                      →{" "}
                      <span className="font-semibold text-[#1937E8]">
                        {e.expectedInput}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CollapsiblePanel>
      </div>
    </AppShell>
  );
}
