"use client";

import { useEffect, useMemo, useState } from "react";
import { RetroWindow } from "./RetroWindow";
import {
  IconArrowRight,
  IconAudio,
  IconCheck,
  IconClose,
  IconRefresh,
} from "./icons/ParlaIcons";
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
      translationRu: "иметь смысл",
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
      translationRu: "оказаться в итоге",
      exampleSentence: "The podcast turned out to be much better than expected.",
      isFsrs: false,
    },
    {
      term: "get used to",
      translationRu: "привыкнуть к чему-либо",
      exampleSentence: "You quickly get used to natural native speed.",
      isFsrs: false,
    },
    {
      term: "in hindsight",
      translationRu: "оглядываясь назад",
      exampleSentence: "In hindsight, we should have left ten minutes earlier.",
      isFsrs: false,
    },
    {
      term: "wrap up",
      translationRu: "подвести итог / завершить",
      exampleSentence: "Let's wrap up this meeting before noon.",
      isFsrs: false,
    },
    {
      term: "keep up with",
      translationRu: "успевать за / следить за",
      exampleSentence: "It's hard to keep up with all the new releases.",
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
    {
      term: "dar por hecho",
      translationRu: "принимать как данность",
      exampleSentence: "No debemos dar por hecho que todos lo entienden.",
      isFsrs: false,
    },
    {
      term: "en cuanto",
      translationRu: "как только",
      exampleSentence: "En cuanto llegues a casa, avísame por mensaje.",
      isFsrs: false,
    },
  ],
};

const BUILD_STAGES = [
  "01 · Читаем ваш профиль навыков и историю ошибок",
  "02 · Собираем схемы грамматики и живые примеры",
  "03 · Формируем интерактивные упражнения и проверку",
];

function buildOptions(
  pool: WarmupCard[],
  currentIdx: number,
  direction: "target_to_ru" | "ru_to_target"
): string[] {
  const current = pool[currentIdx];
  const correct =
    direction === "target_to_ru" ? current.translationRu : current.term;

  const distractors: string[] = [];
  for (let offset = 1; offset < pool.length && distractors.length < 3; offset++) {
    const cand = pool[(currentIdx + offset * 3) % pool.length];
    const val = direction === "target_to_ru" ? cand.translationRu : cand.term;
    if (val !== correct && !distractors.includes(val)) {
      distractors.push(val);
    }
  }

  const all = [correct, ...distractors];
  // Deterministic rotation based on currentIdx so SSR/hydration stays stable
  const shift = currentIdx % all.length;
  return [...all.slice(shift), ...all.slice(0, shift)];
}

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
  const [selected, setSelected] = useState<string | null>(null);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/vocab")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const pool = [...(data.dueItems || []), ...(data.allItems || [])];
        if (pool.length >= 4) {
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
            if (unique.length >= 10) break;
          }
          if (unique.length >= 4) {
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
    const stageTimer = setInterval(() => {
      setStageIdx((prev) => (prev + 1 < BUILD_STAGES.length ? prev + 1 : prev));
    }, 3200);
    const secTimer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => {
      clearInterval(stageTimer);
      clearInterval(secTimer);
    };
  }, [lessonReady]);

  const progressPct = lessonReady
    ? 100
    : Math.min(92, Math.round(14 + elapsedSec * 6.5));

  const currentIdx = index % cards.length;
  const current = cards[currentIdx];
  // Alternate directions: even = EN/ES -> RU, odd = RU -> EN/ES
  const direction: "target_to_ru" | "ru_to_target" =
    index % 2 === 0 ? "target_to_ru" : "ru_to_target";

  const correctValue =
    direction === "target_to_ru" ? current.translationRu : current.term;

  const options = useMemo(
    () => buildOptions(cards, currentIdx, direction),
    [cards, currentIdx, direction]
  );

  const isCorrect = selected !== null && selected === correctValue;

  function handleSelect(option: string) {
    if (selected !== null) return;
    setSelected(option);
    const right = option === correctValue;
    setAnsweredCount((c) => c + 1);
    if (right) setCorrectCount((c) => c + 1);

    if (current.isFsrs && current.id) {
      fetch("/api/vocab/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vocabItemId: current.id,
          rating: right ? "good" : "again",
        }),
      }).catch(() => {});
    }
  }

  function handleNext() {
    setSelected(null);
    setIndex((i) => i + 1);
  }

  const langCode = language === "ES" ? "ES" : "EN";

  return (
    <div className="space-y-5">
      {/* Live Generation Status Bar */}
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
                ? "Можете дорешать карточку разминки или сразу открыть урок."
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
            <div className="font-mono-tech text-[11px] uppercase tracking-widest border border-[#F1EFE9]/40 px-2.5 py-1 self-start sm:self-center shrink-0 tabular-nums">
              СЧЁТ: {correctCount}/{answeredCount}
            </div>
          )}
        </div>

        {/* Status Progress Bar */}
        <div className="mt-4 space-y-1.5">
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

      {/* Bidirectional Interactive Translation Warmup */}
      {current && (
        <RetroWindow
          title={
            direction === "target_to_ru"
              ? `WARMUP // ПЕРЕВЕДИТЕ НА РУССКИЙ (${langCode} → RU)`
              : `WARMUP // ПЕРЕВЕДИТЕ НА ${language === "ES" ? "ИСПАНСКИЙ" : "АНГЛИЙСКИЙ"} (RU → ${langCode})`
          }
          tag={current.isFsrs ? "FSRS" : `СЧЁТ ${correctCount}/${answeredCount}`}
          accent="paper"
        >
          <div className="p-6 sm:p-8 bg-white space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                  {direction === "target_to_ru"
                    ? "ВЫБЕРИТЕ ТОЧНЫЙ ПЕРЕВОД"
                    : "КАК ЭТО СКАЗАТЬ ЕСТЕСТВЕННО?"}
                </div>
                <div className="font-editorial text-3xl sm:text-5xl leading-tight text-[#171717]">
                  {direction === "target_to_ru"
                    ? current.term
                    : current.translationRu}
                </div>
              </div>

              {direction === "target_to_ru" && (
                <button
                  type="button"
                  onClick={() => speakText(current.term, language, 0.95)}
                  className="p-2.5 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0 transition-colors"
                  title="Озвучить фразу"
                >
                  <IconAudio size={16} />
                </button>
              )}
            </div>

            {/* 4 Interactive Choices */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {options.map((opt, i) => {
                const chosen = selected === opt;
                const right = opt === correctValue;
                let cls = "bg-white text-[#171717] hover:bg-[#F1EFE9]";
                if (selected !== null) {
                  if (right) {
                    cls = "bg-[#E5EB3C] text-[#171717] font-semibold hard-offset-sm";
                  } else if (chosen) {
                    cls = "bg-[#E7A8C6]/55 text-[#80254A]";
                  } else {
                    cls = "bg-[#F1EFE9]/40 text-[#52504B]/60";
                  }
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={selected !== null}
                    onClick={() => handleSelect(opt)}
                    className={`text-left px-4 py-3.5 border border-[#171717] text-sm transition-colors cursor-pointer flex items-baseline gap-2.5 ${cls}`}
                  >
                    <span className="font-mono-tech text-[11px] opacity-65">
                      {String.fromCharCode(65 + i)}.
                    </span>
                    <span className="min-w-0 break-words">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Instant Feedback & Next */}
            {selected !== null && (
              <div className="pt-4 border-t border-[#171717]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold uppercase tracking-wider">
                    {isCorrect ? (
                      <>
                        <IconCheck size={14} className="text-[#1937E8]" />
                        <span className="text-[#1937E8]">ВЕРНО</span>
                      </>
                    ) : (
                      <>
                        <IconClose size={14} className="text-[#80254A]" />
                        <span className="text-[#80254A]">
                          ПРАВИЛЬНО: {correctValue}
                        </span>
                      </>
                    )}
                  </div>
                  {current.exampleSentence && (
                    <div className="flex items-center gap-2 text-xs text-[#52504B]">
                      <span>{current.exampleSentence}</span>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(current.exampleSentence!, language, 0.95)
                        }
                        className="p-1 border border-[#171717]/40 hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer shrink-0"
                        title="Озвучить пример"
                      >
                        <IconAudio size={12} />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer shrink-0 transition-colors"
                >
                  СЛЕДУЮЩЕЕ СЛОВО
                  <IconArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        </RetroWindow>
      )}
    </div>
  );
}
