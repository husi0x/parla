"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Volume2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GrammarBreakdown } from "@/components/GrammarBreakdown";
import { ExerciseRenderer } from "@/components/exercises/ExerciseRenderer";
import type { AnswerEvaluation, GeneratedLessonPayload } from "@/lib/ai/schemas";
import type { LessonSpec } from "@/lib/curriculum/types";
import { speakText } from "@/lib/speech-client";

export default function LessonPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = params.code;

  const [spec, setSpec] = useState<LessonSpec | null>(null);
  const [lesson, setLesson] = useState<GeneratedLessonPayload | null>(null);
  const [phase, setPhase] = useState<"theory" | "practice" | "summary">("theory");
  const [exIndex, setExIndex] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [completionInfo, setCompletionInfo] = useState<{
    passed: boolean;
    score: number;
    masteryThreshold: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  async function loadLesson(regenerate = false) {
    if (regenerate) setRegenerating(true);
    else setLoading(true);
    try {
      const res = await fetch(
        `/api/lessons/${code}${regenerate ? "?regenerate=1" : ""}`
      );
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      setSpec(data.spec);
      setLesson(data.lesson);
      setPhase("theory");
      setExIndex(0);
      setScores([]);
      setCompletionInfo(null);
    } finally {
      setLoading(false);
      setRegenerating(false);
    }
  }

  useEffect(() => {
    if (code) loadLesson(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  async function handleAttempt(
    userAnswer: string,
    usedVoice?: boolean
  ): Promise<AnswerEvaluation> {
    if (!lesson) throw new Error("Lesson not loaded");
    const exercise = lesson.exercises[exIndex];
    const res = await fetch(`/api/lessons/${code}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exercise, userAnswer, usedVoice }),
    });
    const data = await res.json();
    const evaluation = data.evaluation as AnswerEvaluation;
    setScores((prev) => [...prev, evaluation.score]);
    return evaluation;
  }

  async function handleNextExercise() {
    if (!lesson) return;
    if (exIndex + 1 < lesson.exercises.length) {
      setExIndex((i) => i + 1);
      return;
    }

    const avgScore =
      scores.length > 0
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : 0;

    const res = await fetch(`/api/lessons/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score: avgScore }),
    });
    const data = await res.json();
    setCompletionInfo({
      passed: data.passed,
      score: avgScore,
      masteryThreshold: data.masteryThreshold ?? 0.75,
    });
    setPhase("summary");
  }

  const language = spec?.language ?? "EN";

  return (
    <AppShell language={language} cefr={spec?.cefrLevel}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/path"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            К программе обучения
          </Link>
          {lesson && (
            <button
              type="button"
              disabled={regenerating}
              onClick={() => loadLesson(true)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? "animate-spin" : ""}`} />
              {regenerating ? "Обновляем урок..." : "Сгенерировать свежий вариант"}
            </button>
          )}
        </div>

        {loading || !lesson || !spec ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-900">
              Готовим персональный урок...
            </div>
            <p className="text-xs text-slate-500">
              DeepSeek адаптирует примеры и упражнения под ваш уровень и историю ошибок.
            </p>
          </div>
        ) : phase === "theory" ? (
          <div className="space-y-6">
            {/* Lesson Header Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-semibold">
                  {spec.cefrLevel}
                </span>
                <span className="text-slate-500 font-medium">{spec.unitTitle}</span>
                <span className="text-stone-300">•</span>
                <span className="text-slate-400">~{spec.estimatedMinutes} мин</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                {lesson.title}
              </h1>
              <p className="text-[15px] text-slate-600 leading-relaxed max-w-2xl">
                {lesson.introRu}
              </p>
            </div>

            {/* Structured Grammar Cards + Common Mistakes */}
            <GrammarBreakdown
              grammarTopic={spec.grammarTopic}
              grammarExplanationRu={lesson.grammarExplanationRu}
              grammarBlocks={lesson.grammarBlocks}
              commonMistakes={lesson.commonMistakes}
              language={language}
            />

            {/* Live Spoken Examples */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Живые примеры из речи
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {lesson.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-xl bg-stone-50/80 border border-stone-200 p-4"
                  >
                    <div className="space-y-1">
                      <div className="text-[15px] font-medium text-slate-900 leading-snug">
                        {ex.target}
                      </div>
                      <div className="text-xs text-slate-500">
                        {ex.translationRu}
                      </div>
                      {ex.noteRu && (
                        <div className="text-[11px] text-slate-400 pt-0.5">
                          {ex.noteRu}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(ex.target, language, 0.95)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-stone-200/60 cursor-pointer shrink-0"
                      title="Прослушать"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Target Vocabulary */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Ключевая лексика урока
                </h2>
                <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Добавлена в FSRS-словарь
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {lesson.vocabulary.map((v, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-stone-200 bg-stone-50/40 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[15px] text-slate-900">
                        {v.term}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(v.term, language, 0.95)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-stone-200/60 cursor-pointer"
                        title="Озвучить"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-sm text-slate-700">{v.translationRu}</div>
                    {v.exampleSentence && (
                      <div className="text-xs text-slate-500 pt-1.5 border-t border-stone-200/70">
                        {v.exampleSentence}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPhase("practice")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white py-3.5 text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Перейти к практике ({lesson.exercises.length} заданий)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : phase === "practice" ? (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                <span>{lesson.title}</span>
                <span>
                  Задание {exIndex + 1} из {lesson.exercises.length}
                </span>
              </div>
              <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-900 transition-all"
                  style={{
                    width: `${((exIndex + 1) / lesson.exercises.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            <ExerciseRenderer
              exercise={lesson.exercises[exIndex]}
              language={language}
              onSubmit={handleAttempt}
              onNext={handleNextExercise}
            />
          </div>
        ) : (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-5">
            <CheckCircle2
              className={`w-12 h-12 mx-auto ${
                completionInfo?.passed ? "text-emerald-600" : "text-amber-500"
              }`}
            />
            <div>
              <h2 className="text-2xl font-semibold text-slate-900">
                {completionInfo?.passed
                  ? "Урок успешно пройден!"
                  : "Урок завершён — стоит закрепить тему"}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Ваш результат:{" "}
                <strong className="text-slate-900">
                  {Math.round((completionInfo?.score ?? 0) * 100)}%
                </strong>{" "}
                (порог прохождения:{" "}
                {Math.round((completionInfo?.masteryThreshold ?? 0.75) * 100)}%)
              </p>
            </div>

            {lesson.coachNoteRu && (
              <p className="text-sm text-slate-600 bg-stone-50 border border-stone-200 rounded-xl p-4 max-w-lg mx-auto">
                {lesson.coachNoteRu}
              </p>
            )}

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/dashboard"
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
              >
                На главную
              </Link>
              <Link
                href="/path"
                className="px-5 py-2.5 rounded-xl border border-stone-300 text-slate-800 text-sm font-medium hover:bg-stone-50"
              >
                К следующему уроку
              </Link>
              <Link
                href="/vocabulary"
                className="px-5 py-2.5 rounded-xl border border-stone-300 text-slate-800 text-sm font-medium hover:bg-stone-50"
              >
                Повторить слова (FSRS)
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
