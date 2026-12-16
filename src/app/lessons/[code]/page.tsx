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
import { ClickableText } from "@/components/ClickableText";
import { GrammarBreakdown } from "@/components/GrammarBreakdown";
import { ExerciseRenderer } from "@/components/exercises/ExerciseRenderer";
import { LessonWarmupDeck } from "@/components/LessonWarmupDeck";
import { RetroWindow } from "@/components/RetroWindow";
import type { AnswerEvaluation, GeneratedLessonPayload } from "@/lib/ai/schemas";
import type { LessonSpec } from "@/lib/curriculum/types";
import { speakText } from "@/lib/speech-client";

export default function LessonFocusPage() {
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
  const isWaitingForLesson =
    loading || regenerating || !lesson || !spec || showWarmup;

  const progressPercent = isWaitingForLesson
    ? 0
    : phase === "theory"
    ? 12
    : phase === "summary"
    ? 100
    : Math.round(((exIndex + 1) / (lesson?.exercises.length || 1)) * 100);

  return (
    /* Distraction-Free Lesson Focus Mode: NO main sidebar */
    <div className="min-h-screen bg-[#F1EFE9] text-[#171717] flex flex-col">
      {/* Compact Sticky Focus Bar */}
      <header className="sticky top-0 z-30 bg-[#F1EFE9] pt-[env(safe-area-inset-top)] border-b border-[#171717]">
        <div className="max-w-[640px] mx-auto px-4 h-12 flex items-center justify-between gap-3">
          <Link
            href="/path"
            className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] hover:text-[#1937E8] shrink-0"
          >
            <IconArrowLeft size={14} />
            <span>Выйти</span>
          </Link>

          <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B] truncate tabular-nums">
            {isWaitingForLesson
              ? `${code} · РАЗМИНКА`
              : phase === "theory"
              ? `${spec?.cefrLevel} · ТЕОРИЯ`
              : phase === "practice"
              ? `${spec?.cefrLevel} · ЗАДАНИЕ ${exIndex + 1}/${lesson?.exercises.length}`
              : `${spec?.cefrLevel} · ИТОГ`}
          </div>

          <div className="shrink-0">
            {lesson && !isWaitingForLesson && phase === "theory" ? (
              <button
                type="button"
                disabled={regenerating}
                onClick={() => loadLesson(true)}
                title="Сгенерировать свежий вариант урока"
                className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] hover:text-[#1937E8] cursor-pointer"
              >
                <IconRefresh
                  size={13}
                  className={regenerating ? "animate-spin" : ""}
                />
                <span className="hidden sm:inline">Обновить</span>
              </button>
            ) : (
              <span className="font-mono-tech text-[10px] font-semibold text-[#1937E8] tabular-nums">
                {progressPercent}%
              </span>
            )}
          </div>
        </div>

        {/* Hairline Progress Rail */}
        <div className="h-[3px] w-full bg-[#171717]/10">
          <div
            className="h-full bg-[#1937E8] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Centered 640px Focus Column (560-680px) */}
      <main className="flex-1 w-full max-w-[640px] mx-auto px-4 py-6 sm:py-8">
        {isWaitingForLesson ? (
          <LessonWarmupDeck
            language={language}
            lessonReady={!loading && !regenerating && Boolean(lesson && spec)}
            onOpenLesson={() => setShowWarmup(false)}
          />
        ) : phase === "theory" ? (
          <div className="space-y-5">
            {/* Compact Lesson Header */}
            <div className="border-b border-[#171717] pb-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[10px] uppercase tracking-widest">
                <span className="px-1.5 py-0.5 bg-[#1937E8] text-[#F1EFE9] font-semibold">
                  {spec.cefrLevel}
                </span>
                <span className="px-1.5 py-0.5 bg-[#E5EB3C] border border-[#171717] text-[#171717] font-semibold">
                  {spec.code}
                </span>
                <span className="text-[#52504B]">
                  {spec.unitTitle} · ~{spec.estimatedMinutes}м
                </span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl leading-[1.04] text-[#171717]">
                {lesson.title}
              </h1>
              <p className="text-sm text-[#52504B] leading-relaxed">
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
              <div className="border-b border-[#171717]/20 px-4 py-2 bg-[#F1EFE9]/80 font-mono-tech text-[10px] font-semibold uppercase tracking-widest">
                02 // ЖИВЫЕ ПРИМЕРЫ
              </div>
              <div className="divide-y divide-[#171717]/15">
                {lesson.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-sm font-medium text-[#171717] leading-snug">
                        <ClickableText text={ex.target} language={language} />
                      </div>
                      <div className="text-xs text-[#52504B]">
                        {ex.translationRu}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(ex.target, language)}
                      className="p-1.5 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0 transition-colors"
                      title="Прослушать"
                    >
                      <IconAudio size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Vocabulary */}
            <div className="border border-[#171717] bg-white">
              <div className="border-b border-[#171717]/20 px-4 py-2 bg-[#F1EFE9]/80 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest">
                  03 // СЛОВАРЬ УРОКА
                </span>
                <span className="font-mono-tech text-[9px] uppercase px-1.5 py-0.5 bg-[#E5EB3C] border border-[#171717] font-semibold">
                  + FSRS
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 bg-[#171717]/15 gap-px">
                {lesson.vocabulary.map((v, idx) => (
                  <div key={idx} className="p-3.5 space-y-1 bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#171717]">
                        {v.term}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(v.term, language)}
                        className="p-1 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0"
                        title="Озвучить"
                      >
                        <IconAudio size={12} />
                      </button>
                    </div>
                    <div className="text-xs text-[#52504B]">
                      {v.translationRu}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPhase("practice")}
              className="w-full inline-flex items-center justify-center gap-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset-sm hover:bg-[#E5EB3C] hover:text-[#171717] transition-colors cursor-pointer"
            >
              ПЕРЕЙТИ К ПРАКТИКЕ ({lesson.exercises.length} ЗАДАНИЙ)
              <IconArrowRight size={15} />
            </button>
          </div>
        ) : phase === "practice" ? (
          <ExerciseRenderer
            exercise={lesson.exercises[exIndex]}
            language={language}
            onSubmit={handleAttempt}
            onNext={handleNextExercise}
          />
        ) : (
          /* Expressive Completion Screen */
          <RetroWindow
            title="LESSON_COMPLETE // REPORT"
            tag={completionInfo?.passed ? "PASSED" : "REVIEW"}
            accent={completionInfo?.passed ? "acid" : "pink"}
          >
            <div className="sm:hidden h-20 overflow-hidden border-b border-[#171717]">
              <img src="/art/sculpture-dialogue-pink.webp" alt="" className="w-full h-full object-cover object-[center_39%] scale-[2.4]" />
            </div>
            <div className="p-7 sm:p-9 text-center space-y-5 bg-white">
              <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#1937E8] font-semibold">
                {spec.code} · CEFR {spec.cefrLevel}
              </div>
              <div className="font-editorial text-6xl leading-none text-[#171717] tabular-nums">
                {Math.round((completionInfo?.score ?? 0) * 100)}%
              </div>
              <h2 className="font-editorial text-3xl text-[#171717]">
                {completionInfo?.passed
                  ? "Урок успешно пройден"
                  : "Стоит закрепить тему ещё раз"}
              </h2>
              <p className="font-mono-tech text-[11px] text-[#52504B]">
                ПОРОГ: {Math.round((completionInfo?.masteryThreshold ?? 0.75) * 100)}%
              </p>

              {lesson.coachNoteRu && (
                <p className="text-xs sm:text-sm text-[#171717] border-l-4 border-[#1937E8] bg-[#F1EFE9] p-3.5 text-left">
                  {lesson.coachNoteRu}
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                <Link
                  href="/dashboard"
                  className="px-4 py-2.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717]"
                >
                  На главную
                </Link>
                <Link
                  href="/path"
                  className="px-4 py-2.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-white"
                >
                  К следующему уроку →
                </Link>
                <Link
                  href="/vocabulary"
                  className="px-4 py-2.5 border border-[#171717] bg-white text-[#171717] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9]"
                >
                  FSRS-словарь
                </Link>
              </div>
            </div>
          </RetroWindow>
        )}
      </main>
    </div>
  );
}
