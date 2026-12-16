"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconArrowRight,
  IconAudio,
  IconHeadphones,
  IconMic,
  IconPlay,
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
      <div className="space-y-5 sm:space-y-7">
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
                <h2 className="font-editorial text-[1.85rem] sm:text-4xl leading-[1.06] text-balance">
                  {nextLesson.title}
                </h2>
                <p className="text-sm text-[#F1EFE9]/90 leading-snug max-w-xl">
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

            <div className="relative h-28 sm:h-auto sm:w-40 md:w-48 shrink-0 overflow-hidden border-b sm:border-b-0 sm:border-l border-[#171717] bg-[#F1EFE9]">
              <img
                src="/art/archive-fragment-yellow.webp"
                alt=""
                className="absolute inset-0 w-full h-full object-cover object-[center_39%] sm:object-center"
              />
            </div>
          </div>
        )}

        <nav aria-label="Практика" className="grid sm:grid-cols-3 border border-[#171717] bg-[#171717] gap-px">
          {[
            { href: "/vocabulary", Icon: IconVocab, title: "Повторение слов", detail: `В словаре: ${stats.totalVocabCount}`, value: `${stats.dueVocabCount} карт.`, tone: "bg-[#E5EB3C]" },
            { href: "/speaking", Icon: IconMic, title: "Разговор", detail: "Диалог и повтор за диктором", value: `${stats.recentSpeakingCount} / 7д`, tone: "bg-[#E7A8C6]" },
            { href: "/listening", Icon: IconHeadphones, title: "Аудирование", detail: "Живая речь и связки", value: "0.75–1.15×", tone: "bg-[#1937E8] text-white" },
          ].map(({ href, Icon, title, detail, value, tone }) => (
            <Link key={href} href={href} className="group grid grid-cols-[auto_1fr_auto] sm:grid-cols-[auto_1fr] items-center gap-3 p-3 sm:p-5 bg-white hover:bg-[#F1EFE9] transition-colors">
              <span className={`grid size-10 place-items-center border border-[#171717] ${tone}`}><Icon size={20} /></span>
              <span className="sm:row-start-2 sm:col-span-2">
                <strong className="block text-sm sm:text-base font-semibold">{title}</strong>
                <span className="block text-xs text-[#52504B]">{detail}</span>
              </span>
              <span className="font-mono-tech text-[10px] sm:text-xs flex items-center justify-end gap-2 sm:col-start-2 sm:row-start-1">
                {value} <IconArrowRight size={14} />
              </span>
            </Link>
          ))}
        </nav>

        {/* Secondary Quick-Action Row */}
        <div className="grid sm:grid-cols-2 border border-[#171717] bg-[#171717] gap-px">
          <Link
            href="/media"
            className="group flex items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-[#F1EFE9] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="grid size-8 shrink-0 place-items-center border border-[#171717] bg-[#F1EFE9] text-[#171717]">
                <IconPlay size={14} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#171717] leading-tight">
                  Медиатека
                </div>
                <div className="text-xs text-[#52504B] truncate">
                  Свои статьи и YouTube
                </div>
              </div>
            </div>
            <IconArrowRight size={14} className="shrink-0 text-[#171717]" />
          </Link>

          <Link
            href="/vocabulary?tab=stories"
            className="group flex items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-[#F1EFE9] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="grid size-8 shrink-0 place-items-center border border-[#171717] bg-[#E5EB3C] text-[#171717]">
                <IconAudio size={14} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#171717] leading-tight">
                  Мини-история
                </div>
                <div className="text-xs text-[#52504B] truncate">
                  Аудирование из слабых слов FSRS
                </div>
              </div>
            </div>
            <IconArrowRight size={14} className="shrink-0 text-[#171717]" />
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
