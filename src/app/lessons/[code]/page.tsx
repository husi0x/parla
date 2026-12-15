"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconAudio,
  IconRefresh,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { GrammarBreakdown } from "@/components/GrammarBreakdown";
import { ExerciseRenderer } from "@/components/exercises/ExerciseRenderer";
import { LessonWarmupDeck } from "@/components/LessonWarmupDeck";
import { RetroWindow } from "@/components/RetroWindow";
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
  const [showWarmup, setShowWarmup] = useState(true);

  async function loadLesson(regenerate = false) {
    if (regenerate) {
      setRegenerating(true);
      setShowWarmup(true);
    } else {
      setLoading(true);
      setShowWarmup(true);
    }
    const startedAt = Date.now();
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
      // If lesson loaded instantly from cache (< 700ms), open directly without blocking
      if (Date.now() - startedAt < 700) {
        setShowWarmup(false);
      }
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

  const language = spec?.language ?? (code?.startsWith("ES-") ? "ES" : "EN");
  const isWaitingForLesson = loading || regenerating || !lesson || !spec || showWarmup;

  return (
    <AppShell language={language} cefr={spec?.cefrLevel}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-[#171717] pb-3">
          <Link
            href="/path"
            className="inline-flex items-center gap-1.5 font-mono-tech text-xs uppercase tracking-wider text-[#171717] hover:text-[#1937E8]"
          >
            <IconArrowLeft size={14} />
            К программе
          </Link>
          {lesson && !isWaitingForLesson && (
            <button
              type="button"
              disabled={regenerating}
              onClick={() => loadLesson(true)}
              className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[#52504B] hover:text-[#1937E8] cursor-pointer"
            >
              <IconRefresh size={14} className={regenerating ? "animate-spin" : ""} />
              {regenerating ? "ОБНОВЛЯЕМ..." : "СВЕЖИЙ ВАРИАНТ"}
            </button>
          )}
        </div>

        {isWaitingForLesson ? (
          <LessonWarmupDeck
            language={language}
            lessonReady={!loading && !regenerating && Boolean(lesson && spec)}
            onOpenLesson={() => setShowWarmup(false)}
          />
        ) : phase === "theory" ? (
          <div className="space-y-6">
            {/* Lesson Masthead */}
            <div className="border border-[#171717] bg-white p-6 sm:p-8 space-y-3">
              <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest">
                <span className="px-2 py-0.5 bg-[#1937E8] text-[#F1EFE9] font-semibold">
                  {spec.cefrLevel}
                </span>
                <span className="px-2 py-0.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-semibold">
                  {spec.code}
                </span>
                <span className="text-[#52504B]">{spec.unitTitle}</span>
                <span className="text-[#52504B]">· ~{spec.estimatedMinutes} МИН</span>
              </div>
              <h1 className="font-editorial text-4xl sm:text-5xl leading-[1.02] text-[#171717]">
                {lesson.title}
              </h1>
              <p className="text-[15px] text-[#52504B] leading-relaxed max-w-2xl">
                {lesson.introRu}
              </p>
            </div>

            {/* Structured Grammar Cards */}
            <GrammarBreakdown
              grammarTopic={spec.grammarTopic}
              grammarExplanationRu={lesson.grammarExplanationRu}
              grammarBlocks={lesson.grammarBlocks}
              commonMistakes={lesson.commonMistakes}
              language={language}
            />

            {/* Spoken Examples */}
            <div className="border border-[#171717] bg-white">
              <div className="border-b border-[#171717] px-5 py-3 bg-[#F1EFE9] font-mono-tech text-[11px] font-semibold uppercase tracking-widest">
                02 // ЖИВЫЕ ПРИМЕРЫ ИЗ РЕЧИ
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 bg-[#171717]/15 gap-px">
                {lesson.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 p-4 sm:p-5 bg-white"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-[15px] font-medium text-[#171717] leading-snug">
                        {ex.target}
                      </div>
                      <div className="text-xs text-[#52504B]">{ex.translationRu}</div>
                      {ex.noteRu && (
                        <div className="text-[11px] text-[#1937E8] pt-0.5">
                          {ex.noteRu}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(ex.target, language, 0.95)}
                      className="p-2 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0 transition-colors"
                      title="Прослушать"
                    >
                      <IconAudio size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Vocabulary */}
            <div className="border border-[#171717] bg-white">
              <div className="border-b border-[#171717] px-5 py-3 bg-[#F1EFE9] flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest">
                  03 // КЛЮЧЕВАЯ ЛЕКСИКА УРОКА
                </span>
                <span className="font-mono-tech text-[10px] uppercase tracking-wider px-2 py-0.5 bg-[#E5EB3C] border border-[#171717] font-semibold">
                  АВТО-ДОБАВЛЕНО В FSRS
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 bg-[#171717]/15 gap-px">
                {lesson.vocabulary.map((v, idx) => (
                  <div key={idx} className="p-4 sm:p-5 space-y-1.5 bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[15px] text-[#171717]">
                        {v.term}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(v.term, language, 0.95)}
                        className="p-1.5 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0 transition-colors"
                        title="Озвучить"
                      >
                        <IconAudio size={14} />
                      </button>
                    </div>
                    <div className="text-sm text-[#52504B]">{v.translationRu}</div>
                    {v.exampleSentence && (
                      <div className="text-xs text-[#52504B] pt-1.5 border-t border-[#171717]/10">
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
              className="w-full inline-flex items-center justify-center gap-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] py-4 font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset hover:bg-[#E5EB3C] hover:text-[#171717] transition-colors cursor-pointer"
            >
              ПЕРЕЙТИ К ПРАКТИКЕ ({lesson.exercises.length} ЗАДАНИЙ)
              <IconArrowRight size={15} />
            </button>
          </div>
        ) : phase === "practice" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between font-mono-tech text-xs uppercase tracking-wider text-[#52504B]">
                <span>{lesson.title}</span>
                <span className="text-[#171717] font-semibold">
                  {exIndex + 1} / {lesson.exercises.length}
                </span>
              </div>
              <div className="h-2 w-full border border-[#171717] bg-white">
                <div
                  className="h-full bg-[#1937E8] transition-all"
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
          /* Expressive Achievement Surface */
          <RetroWindow
            title="LESSON_COMPLETE // REPORT"
            tag={completionInfo?.passed ? "PASSED" : "REVIEW"}
            accent={completionInfo?.passed ? "acid" : "pink"}
          >
            <div className="p-8 sm:p-10 text-center space-y-6 bg-white">
              <div className="font-mono-tech text-xs uppercase tracking-widest text-[#1937E8] font-semibold">
                {spec.code} · CEFR {spec.cefrLevel}
              </div>
              <div className="font-editorial text-6xl sm:text-7xl leading-none text-[#171717]">
                {Math.round((completionInfo?.score ?? 0) * 100)}%
              </div>
              <h2 className="font-editorial text-3xl text-[#171717]">
                {completionInfo?.passed
                  ? "Урок успешно пройден"
                  : "Стоит закрепить тему ещё раз"}
              </h2>
              <p className="font-mono-tech text-xs text-[#52504B]">
                ПОРОГ ПРОХОЖДЕНИЯ: {Math.round((completionInfo?.masteryThreshold ?? 0.75) * 100)}%
              </p>

              {lesson.coachNoteRu && (
                <p className="text-sm text-[#171717] border-l-4 border-[#1937E8] bg-[#F1EFE9] p-4 max-w-lg mx-auto text-left">
                  {lesson.coachNoteRu}
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href="/dashboard"
                  className="px-5 py-3 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717]"
                >
                  На главную
                </Link>
                <Link
                  href="/path"
                  className="px-5 py-3 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-white"
                >
                  К следующему уроку →
                </Link>
                <Link
                  href="/vocabulary"
                  className="px-5 py-3 border border-[#171717] bg-white text-[#171717] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9]"
                >
                  Повторить слова (FSRS)
                </Link>
              </div>
            </div>
          </RetroWindow>
        )}
      </div>
    </AppShell>
  );
}
