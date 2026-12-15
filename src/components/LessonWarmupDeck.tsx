"use client";

import { useEffect, useState } from "react";
import { RetroWindow } from "./RetroWindow";
import { IconArrowRight, IconAudio, IconCheck, IconRefresh } from "./icons/ParlaIcons";
import { speakText } from "@/lib/speech-client";

interface WarmupCard {
  id?: string;
  term: string;
  translationRu: string;
  exampleSentence?: string;
  isFsrs: boolean;
}

const FALLBACK_CARDS: Record<"EN" | "ES", WarmupCard[]> = {
  EN: [
    {
      term: "make sense",
      translationRu: "иметь смысл / быть логичным",
      exampleSentence: "That explanation really makes sense now.",
      isFsrs: false,
    },
    {
      term: "figure out",
      translationRu: "разобраться / понять",
      exampleSentence: "Give me a minute to figure out how this works.",
      isFsrs: false,
    },
    {
      term: "to be honest",
      translationRu: "честно говоря",
      exampleSentence: "To be honest, I haven't watched that film yet.",
      isFsrs: false,
    },
    {
      term: "turn out",
      translationRu: "оказаться (в итоге)",
      exampleSentence: "The podcast turned out to be much better than expected.",
      isFsrs: false,
    },
    {
      term: "get used to",
      translationRu: "привыкнуть к чему-либо",
      exampleSentence: "You quickly get used to natural native speed.",
      isFsrs: false,
    },
  ],
  ES: [
    {
      term: "darse cuenta de",
      translationRu: "осознать / понять",
      exampleSentence: "Me di cuenta de que entendía casi toda la charla.",
      isFsrs: false,
    },
    {
      term: "o sea",
      translationRu: "то есть / короче говоря",
      exampleSentence: "O sea, podemos quedar mañana por la tarde.",
      isFsrs: false,
    },
    {
      term: "valer la pena",
      translationRu: "стоять того",
      exampleSentence: "Practicar quince minutos al día vale mucho la pena.",
      isFsrs: false,
    },
    {
      term: "a fin de cuentas",
      translationRu: "в конечном счёте",
      exampleSentence: "A fin de cuentas, hablar sin miedo es lo más importante.",
      isFsrs: false,
    },
  ],
};

const BUILD_STAGES = [
  "01 · Читаем ваш профиль навыков и историю ошибок",
  "02 · Собираем схемы грамматики и живые примеры",
  "03 · Формируем интерактивные упражнения и проверку",
];

export function LessonWarmupDeck({
  language,
  lessonReady,
  onOpenLesson,
}: {
  language: "EN" | "ES";
  lessonReady: boolean;
  onOpenLesson: () => void;
}) {
  const [cards, setCards] = useState<WarmupCard[]>(FALLBACK_CARDS[language]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (lessonReady) return;
    const t = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [lessonReady]);

  const progressPct = lessonReady
    ? 100
    : Math.min(92, Math.round(14 + elapsedSec * 6.5));

  useEffect(() => {
    let active = true;
    fetch("/api/vocab")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const pool = [...(data.dueItems || []), ...(data.allItems || [])];
        if (pool.length > 0) {
          const seen = new Set<string>();
          const unique: WarmupCard[] = [];
          for (const item of pool) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            unique.push({
              id: item.id,
              term: item.term,
              translationRu: item.translationRu,
              exampleSentence: item.exampleSentence,
              isFsrs: Boolean(item.isDue),
            });
            if (unique.length >= 8) break;
          }
          if (unique.length > 0) {
            setCards(unique);
            setIndex(0);
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    if (lessonReady) {
      setStageIdx(BUILD_STAGES.length - 1);
      return;
    }
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1 < BUILD_STAGES.length ? prev + 1 : prev));
    }, 3200);
    return () => clearInterval(timer);
  }, [lessonReady]);

  const current = cards[index % cards.length];

  async function handleRate(rating: "again" | "good") {
    if (current?.isFsrs && current.id) {
      fetch("/api/vocab/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vocabItemId: current.id, rating }),
      }).catch(() => {});
    }
    setReviewedCount((c) => c + 1);
    setRevealed(false);
    setIndex((i) => (i + 1) % cards.length);
  }

  return (
    <div className="space-y-5">
      {/* Generation Status Strip */}
      <div
        className={`border border-[#171717] p-4 sm:p-5 transition-colors ${
          lessonReady ? "bg-[#E5EB3C] text-[#171717]" : "bg-[#1937E8] text-[#F1EFE9]"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest font-semibold">
              {lessonReady ? (
                <>
                  <IconCheck size={14} />
                  <span>УРОК ГОТОВ К ПРОХОЖДЕНИЮ</span>
                </>
              ) : (
                <>
                  <IconRefresh size={14} className="animate-spin" />
                  <span>ГОТОВИМ ПЕРСОНАЛЬНЫЙ УРОК...</span>
                </>
              )}
            </div>
            <p
              className={`text-xs ${
                lessonReady ? "text-[#171717]/80" : "text-[#F1EFE9]/85"
              }`}
            >
              {lessonReady
                ? "Можете досмотреть текущую карточку разминки или сразу перейти к уроку."
                : BUILD_STAGES[stageIdx]}
            </p>
          </div>

          {lessonReady ? (
            <button
              type="button"
              onClick={onOpenLesson}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#171717] bg-[#171717] text-[#E5EB3C] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0 transition-colors"
            >
              ОТКРЫТЬ УРОК
              <IconArrowRight size={14} />
            </button>
          ) : (
            <div className="font-mono-tech text-[11px] uppercase tracking-widest border border-[#F1EFE9]/40 px-2.5 py-1 self-start sm:self-center shrink-0">
              РАЗМИНКА · {reviewedCount} ПОВТ.
            </div>
          )}
        </div>

        {/* Live Status Progress Bar */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-widest tabular-nums">
            <span>{lessonReady ? "ГОТОВО" : `СБОРКА · ${elapsedSec} СЕК`}</span>
            <span>{progressPct}%</span>
          </div>
          <div
            className={`h-2 w-full border ${
              lessonReady
                ? "border-[#171717] bg-[#171717]"
                : "border-[#F1EFE9]/50 bg-[#171717]/30"
            }`}
          >
            <div
              className={`h-full transition-all duration-500 ${
                lessonReady ? "bg-[#171717]" : "bg-[#E5EB3C]"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Interactive Warmup Card */}
      {current && (
        <RetroWindow
          title={
            current.isFsrs
              ? "WARMUP // FSRS ПОВТОРЕНИЕ ИЗ ВАШЕГО СЛОВАРЯ"
              : "WARMUP // БЫСТРАЯ РАЗМИНКА ПОКА ИДЁТ СБОРКА"
          }
          tag={`${(index % cards.length) + 1}/${cards.length}`}
          accent="paper"
        >
          <div className="p-6 sm:p-8 bg-white space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                  {current.isFsrs
                    ? "ЗАЧТЁТСЯ В ВАШЕМ РАСПИСАНИИ FSRS"
                    : "УСТОЙЧИВОЕ ВЫРАЖЕНИЕ · ВСПОМНИТЕ ПЕРЕВОД"}
                </div>
                <div className="font-editorial text-4xl sm:text-5xl leading-tight text-[#171717]">
                  {current.term}
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakText(current.term, language, 0.95)}
                className="p-2.5 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer transition-colors"
                title="Озвучить фразу"
              >
                <IconAudio size={16} />
              </button>
            </div>

            {!revealed ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="w-full py-3 border border-[#171717] bg-[#F1EFE9] hover:bg-[#E5EB3C] font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#171717] cursor-pointer transition-colors"
              >
                Показать перевод и пример
              </button>
            ) : (
              <div className="space-y-4 pt-4 border-t border-[#171717]/20">
                <div className="space-y-1.5">
                  <div className="text-lg font-semibold text-[#171717]">
                    {current.translationRu}
                  </div>
                  {current.exampleSentence && (
                    <p className="text-sm text-[#52504B]">
                      {current.exampleSentence}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleRate("again")}
                    className="py-2.5 border border-[#171717] bg-[#E7A8C6]/45 text-[#80254A] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E7A8C6] cursor-pointer transition-colors"
                  >
                    Повторить позже
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate("good")}
                    className="py-2.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer transition-colors"
                  >
                    Помню →
                  </button>
                </div>
              </div>
            )}
          </div>
        </RetroWindow>
      )}
    </div>
  );
}
