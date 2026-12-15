"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Headphones,
  Library,
  Mic,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";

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
        <div className="py-12 text-center text-sm text-slate-500">
          Загружаем план на сегодня...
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
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">
              {profile.language === "ES" ? "Español" : "English"} · CEFR {profile.overallCefr}
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 mt-0.5">
              План на сегодня, {user.name}
            </h1>
          </div>
          {!profile.placementCompleted && (
            <Link
              href="/placement"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium hover:bg-amber-100"
            >
              Пройти диагностику уровня
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Primary CTA: Today's Lesson */}
        {nextLesson && (
          <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="px-2 py-0.5 rounded-full bg-white/10 font-medium">
                  {nextLesson.cefrLevel}
                </span>
                <span>{nextLesson.unitTitle}</span>
                <span>·</span>
                <span>~{nextLesson.estimatedMinutes} мин</span>
              </div>
              <h2 className="text-xl font-semibold">{nextLesson.title}</h2>
              <p className="text-sm text-slate-300 max-w-2xl">
                {nextLesson.objective}
              </p>
            </div>
            <Link
              href={`/lessons/${nextLesson.code}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-stone-100 shrink-0 transition-colors"
            >
              Начать урок
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Today's Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/vocabulary"
            className="bg-white border border-stone-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-3">
              <Library className="w-5 h-5 text-slate-700" />
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  stats.dueVocabCount > 0
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-stone-100 text-slate-600"
                }`}
              >
                {stats.dueVocabCount} к повторению
              </span>
            </div>
            <div>
              <div className="font-medium text-slate-900 text-sm">
                Повторение FSRS
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Всего в словаре: {stats.totalVocabCount} слов и выражений
              </p>
            </div>
          </Link>

          <Link
            href="/speaking"
            className="bg-white border border-stone-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-3">
              <Mic className="w-5 h-5 text-slate-700" />
              <span className="text-xs font-medium text-slate-500">
                {stats.recentSpeakingCount} за 7 дн.
              </span>
            </div>
            <div>
              <div className="font-medium text-slate-900 text-sm">
                Разговор и Shadowing
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Живой диалог с ИИ и отработка естественной речи
              </p>
            </div>
          </Link>

          <Link
            href="/listening"
            className="bg-white border border-stone-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-3">
              <Headphones className="w-5 h-5 text-slate-700" />
              <span className="text-xs font-medium text-slate-500">
                Подкасты и речь
              </span>
            </div>
            <div>
              <div className="font-medium text-slate-900 text-sm">
                Аудирование
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Понимание носителей, связная речь и разбор фраз
              </p>
            </div>
          </Link>
        </div>

        {/* 6-Skill Profile & Tutor Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Профиль по 6 навыкам
              </h3>
              <Link
                href="/progress"
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Подробнее →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {skills.map((s) => (
                <div
                  key={s.skill}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5"
                >
                  <div className="text-xs text-slate-500">
                    {SKILL_NAMES[s.skill] || s.skill}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-lg font-semibold text-slate-900">
                      {s.status === "ASSESSED" ? s.cefrLevel : "—"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {s.status === "ASSESSED"
                        ? `${Math.round(s.score * 100)}%`
                        : "не оценён"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Пройдено уроков: {stats.completedLessons} из {stats.totalLessons}
              </span>
              <Link href="/path" className="text-slate-900 font-medium hover:underline">
                Открыть всю программу A0–C1
              </Link>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Память преподавателя
              </h3>
            </div>
            {memories.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                После диагностики и первых уроков здесь появятся персональные наблюдения, слабые темы и рекомендации.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {memories.map((m) => (
                  <li
                    key={m.id}
                    className="text-xs text-slate-700 bg-stone-50 border border-stone-200 rounded-lg p-3 leading-relaxed"
                  >
                    {m.content}
                  </li>
                ))}
              </ul>
            )}

            {recentErrors.length > 0 && (
              <div className="pt-2 border-t border-stone-100">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Последние ошибки для отработки
                </div>
                <div className="space-y-1.5">
                  {recentErrors.slice(0, 2).map((e) => (
                    <div key={e.id} className="text-xs text-slate-600">
                      <span className="line-through text-red-500">{e.userInput}</span>{" "}
                      → <span className="text-emerald-700 font-medium">{e.expectedInput}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Link
              href="/path"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 hover:underline pt-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              К карте уроков
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
