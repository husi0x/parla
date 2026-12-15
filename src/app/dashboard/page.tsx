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
import { RetroWindow } from "@/components/RetroWindow";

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
        <div className="py-16 text-center font-mono-tech text-xs uppercase tracking-widest text-[#52504B]">
          ЗАГРУЖАЕМ ПЛАН НА СЕГОДНЯ...
        </div>
      </AppShell>
    );
  }

  if (!data) return null;

  const { user, profile, skills, nextLesson, stats, recentErrors, memories } = data;

  return (
    <AppShell
      userName={user.name}
      language={profile.language}
      cefr={profile.overallCefr}
    >
      <div className="space-y-8">
        {/* Editorial Masthead */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#171717] pb-5">
          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#1937E8] font-semibold">
              // {profile.language === "ES" ? "ESPAÑOL" : "ENGLISH"} · CEFR {profile.overallCefr} · ЦЕЛЬ {profile.dailyGoalMinutes} МИН/ДЕНЬ
            </div>
            <h1 className="font-editorial text-4xl sm:text-5xl leading-none text-[#171717] mt-1.5">
              План на сегодня, <span className="italic">{user.name}</span>
            </h1>
          </div>
          {!profile.placementCompleted && (
            <Link
              href="/placement"
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset-sm"
            >
              Пройти диагностику →
            </Link>
          )}
        </div>

        {/* Expressive Primary Hero: Today's Lesson */}
        {nextLesson && (
          <div className="border border-[#171717] bg-[#1937E8] text-[#F1EFE9] hard-offset grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest">
                  <span className="bg-[#E5EB3C] text-[#171717] px-2 py-0.5 font-semibold">
                    {nextLesson.cefrLevel}
                  </span>
                  <span className="border border-[#F1EFE9]/40 px-2 py-0.5">
                    {nextLesson.code}
                  </span>
                  <span className="opacity-80">~{nextLesson.estimatedMinutes} МИН</span>
                </div>

                <div className="font-mono-tech text-xs uppercase tracking-wider text-[#E5EB3C]">
                  {nextLesson.unitTitle}
                </div>

                <h2 className="font-editorial text-3xl sm:text-4xl leading-[1.05]">
                  {nextLesson.title}
                </h2>
                <p className="text-sm text-[#F1EFE9]/85 leading-relaxed max-w-xl">
                  {nextLesson.objective}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={`/lessons/${nextLesson.code}`}
                  className="inline-flex items-center gap-2 px-6 py-3 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset-sm hover:bg-[#F1EFE9] transition-colors"
                >
                  Начать урок
                  <IconArrowRight size={15} />
                </Link>
                <Link
                  href="/path"
                  className="px-4 py-3 border border-[#F1EFE9]/50 font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9] hover:text-[#171717] transition-colors"
                >
                  Вся программа ({stats.completedLessons}/{stats.totalLessons})
                </Link>
              </div>
            </div>

            <div className="hidden lg:block lg:col-span-4 border-l border-[#171717] bg-[#F1EFE9] relative">
              <img
                src="/art/archive-fragment-yellow.webp"
                alt="Editorial sculpture artwork"
                className="w-full h-full object-cover block"
              />
            </div>
          </div>
        )}

        {/* Swiss 3-Column Daily Practice Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#171717] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#171717]">
          <Link
            href="/vocabulary"
            className="p-5 sm:p-6 hover:bg-[#E5EB3C]/35 transition-colors flex flex-col justify-between gap-4 group"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B]">
                [01 · FSRS]
              </span>
              <span
                className={`font-mono-tech text-[11px] px-2 py-0.5 font-semibold border border-[#171717] ${
                  stats.dueVocabCount > 0
                    ? "bg-[#E5EB3C] text-[#171717]"
                    : "bg-[#F1EFE9] text-[#52504B]"
                }`}
              >
                {stats.dueVocabCount} КАРТ.
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 font-editorial text-2xl text-[#171717]">
                <IconVocab size={16} className="text-[#1937E8]" />
                <span>Повторение</span>
              </div>
              <p className="text-xs text-[#52504B] mt-1">
                В личном словаре: {stats.totalVocabCount} слов и выражений
              </p>
            </div>
          </Link>

          <Link
            href="/speaking"
            className="p-5 sm:p-6 hover:bg-[#E7A8C6]/35 transition-colors flex flex-col justify-between gap-4 group"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B]">
                [02 · VOICE]
              </span>
              <span className="font-mono-tech text-[11px] text-[#80254A]">
                {stats.recentSpeakingCount} ЗА 7 ДН.
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 font-editorial text-2xl text-[#171717]">
                <IconMic size={16} className="text-[#80254A]" />
                <span>Разговор и Shadowing</span>
              </div>
              <p className="text-xs text-[#52504B] mt-1">
                Диалог с ИИ и запись собственного голоса
              </p>
            </div>
          </Link>

          <Link
            href="/listening"
            className="p-5 sm:p-6 hover:bg-[#1937E8]/10 transition-colors flex flex-col justify-between gap-4 group"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B]">
                [03 · AUDIO]
              </span>
              <span className="font-mono-tech text-[11px] text-[#1937E8]">
                0.75x–1.15x
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 font-editorial text-2xl text-[#171717]">
                <IconHeadphones size={16} className="text-[#1937E8]" />
                <span>Аудирование</span>
              </div>
              <p className="text-xs text-[#52504B] mt-1">
                Подкасты, фильмы и разбор связной речи
              </p>
            </div>
          </Link>
        </div>

        {/* Bottom Asymmetric Grid: 6-Skill Matrix + Tutor Memory RetroWindow */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 border border-[#171717] bg-white">
            <div className="border-b border-[#171717] px-5 py-3 flex items-center justify-between bg-[#F1EFE9]">
              <span className="font-mono-tech text-xs uppercase tracking-widest font-semibold">
                ПРОФИЛЬ ПО 6 НАВЫКАМ
              </span>
              <Link
                href="/progress"
                className="font-mono-tech text-[11px] uppercase tracking-wider text-[#1937E8] hover:underline"
              >
                ПОДРОБНЕЕ →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 bg-[#171717]/15 gap-px">
              {skills.map((s) => (
                <div key={s.skill} className="p-4 space-y-1 bg-white">
                  <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                    {SKILL_NAMES[s.skill] || s.skill}
                  </div>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="font-editorial text-3xl leading-none text-[#171717]">
                      {s.status === "ASSESSED" ? s.cefrLevel : "—"}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#52504B]">
                      {s.status === "ASSESSED"
                        ? `${Math.round(s.score * 100)}%`
                        : "НЕ ОЦЕНЁН"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <RetroWindow title="TUTOR_MEMORY.LOG" tag="PERSONAL" accent="pink">
              <div className="p-5 space-y-4 bg-white">
                {memories.length === 0 ? (
                  <p className="text-xs text-[#52504B] leading-relaxed">
                    После диагностики и первых уроков здесь появятся персональные
                    наблюдения, разрыв между пассивным и активным словарём и
                    приоритеты.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {memories.map((m) => (
                      <li
                        key={m.id}
                        className="text-xs text-[#171717] border-l-2 border-[#1937E8] pl-3 py-0.5 leading-relaxed"
                      >
                        {m.content}
                      </li>
                    ))}
                  </ul>
                )}

                {recentErrors.length > 0 && (
                  <div className="pt-3 border-t border-[#171717]/15 space-y-2">
                    <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
                      ПОСЛЕДНИЕ ОШИБКИ
                    </div>
                    {recentErrors.slice(0, 2).map((e) => (
                      <div key={e.id} className="text-xs space-y-0.5">
                        <div>
                          <span className="line-through text-[#80254A]">
                            {e.userInput}
                          </span>{" "}
                          →{" "}
                          <span className="font-semibold text-[#1937E8]">
                            {e.expectedInput}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </RetroWindow>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
