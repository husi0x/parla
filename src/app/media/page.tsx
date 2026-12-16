"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ClickableText } from "@/components/ClickableText";
import {
  IconAudio,
  IconCheck,
  IconClose,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconStop,
} from "@/components/icons/ParlaIcons";
import { speakText, stopSpeaking } from "@/lib/speech-client";

interface MediaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanationRu: string;
}

interface MediaQuestionsPayload {
  summaryRu?: string;
  questions?: MediaQuestion[];
}

interface CustomMediaItemDto {
  id: string;
  sourceType: "TEXT" | "YOUTUBE" | string;
  sourceUrl: string | null;
  title: string;
  contentText: string;
  sentencesJson: unknown;
  questionsJson: unknown;
  createdAt: string;
}

function parseSentences(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
}

function parseQuestionsPayload(raw: unknown): {
  summaryRu: string;
  questions: MediaQuestion[];
} {
  if (Array.isArray(raw)) {
    return { summaryRu: "", questions: raw as MediaQuestion[] };
  }
  if (raw && typeof raw === "object") {
    const obj = raw as MediaQuestionsPayload;
    return {
      summaryRu: typeof obj.summaryRu === "string" ? obj.summaryRu : "",
      questions: Array.isArray(obj.questions) ? obj.questions : [],
    };
  }
  return { summaryRu: "", questions: [] };
}

export default function MediaPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [cefr, setCefr] = useState("B1");
  const [items, setItems] = useState<CustomMediaItemDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Add material form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [sourceType, setSourceType] = useState<"TEXT" | "YOUTUBE">("TEXT");
  const [titleInput, setTitleInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reader/Player state
  const [mode, setMode] = useState<"read" | "blind" | "quiz">("read");
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [loopingIndex, setLoopingIndex] = useState<number | null>(null);
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  const loopRef = useRef<{ active: boolean; index: number | null; rate: number }>({
    active: false,
    index: null,
    rate: 1.0,
  });
  const loopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAllAudio = useCallback(() => {
    loopRef.current = { active: false, index: null, rate: 1.0 };
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    stopSpeaking();
    setLoopingIndex(null);
    setPlayingIndex(null);
  }, []);

  useEffect(() => {
    fetch("/api/media")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data) {
          setLanguage(data.language ?? "EN");
          setCefr(data.overallCefr ?? "A1");
          const list = (data.items ?? []) as CustomMediaItemDto[];
          setItems(list);
          if (list.length > 0) {
            setActiveId(list[0].id);
          } else {
            setShowAddForm(true);
          }
        }
      })
      .finally(() => setLoading(false));

    return () => {
      stopAllAudio();
    };
  }, [router, stopAllAudio]);

  const activeItem = items.find((it) => it.id === activeId) ?? null;
  const sentences = activeItem ? parseSentences(activeItem.sentencesJson) : [];
  const { summaryRu, questions } = activeItem
    ? parseQuestionsPayload(activeItem.questionsJson)
    : { summaryRu: "", questions: [] };

  function selectItem(item: CustomMediaItemDto) {
    stopAllAudio();
    setActiveId(item.id);
    setMode("read");
    setRevealedMap({});
    setQuizAnswers({});
  }

  function playSentenceOnce(idx: number, text: string, rate: number) {
    stopAllAudio();
    setPlayingIndex(idx);
    speakText(text, language, rate, () => {
      setPlayingIndex((curr) => (curr === idx ? null : curr));
    });
  }

  function startSentenceLoop(idx: number, text: string, rate: number) {
    if (loopRef.current.active && loopRef.current.index === idx) {
      stopAllAudio();
      return;
    }
    stopAllAudio();
    loopRef.current = { active: true, index: idx, rate };
    setLoopingIndex(idx);
    setPlayingIndex(idx);

    const runCycle = () => {
      if (!loopRef.current.active || loopRef.current.index !== idx) return;
      speakText(text, language, loopRef.current.rate, () => {
        if (!loopRef.current.active || loopRef.current.index !== idx) return;
        loopTimerRef.current = setTimeout(() => {
          runCycle();
        }, 450);
      });
    };

    runCycle();
  }

  async function handleCreateMedia(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType,
          title: titleInput.trim() || undefined,
          text: sourceType === "TEXT" ? textInput : undefined,
          url: sourceType === "YOUTUBE" ? urlInput.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || "Не удалось добавить материал");
        return;
      }

      const created = data.item as CustomMediaItemDto;
      setItems((prev) => [created, ...prev]);
      selectItem(created);
      setTitleInput("");
      setTextInput("");
      setUrlInput("");
      setShowAddForm(false);
    } catch {
      setFormError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    stopAllAudio();
    const res = await fetch(`/api/media/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
        setRevealedMap({});
        setQuizAnswers({});
        if (next.length === 0) setShowAddForm(true);
      }
      return next;
    });
  }

  return (
    <AppShell language={language} cefr={cefr}>
      <div className="space-y-6 min-w-0">
        {/* Editorial Header */}
        <div className="border-b border-[#171717] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
              {language === "ES" ? "Испанский" : "Английский"} · уровень {cefr}
            </div>
            <h1 className="section-title mt-1.5">Медиатека</h1>
            <p className="text-sm text-[#52504B] mt-2">
              Свои тексты и YouTube — разбирайте слова по клику, слушайте вслепую и повторяйте сложные фразы по кругу.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setFormError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 h-10 px-4 border border-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider shrink-0 transition-colors cursor-pointer ${
              showAddForm
                ? "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                : "bg-[#E5EB3C] text-[#171717] hard-offset-sm hover:bg-[#1937E8] hover:text-[#F1EFE9]"
            }`}
          >
            {showAddForm ? (
              <>
                <IconClose size={13} />
                <span>Скрыть форму</span>
              </>
            ) : (
              <>
                <IconPlus size={14} />
                <span>Добавить материал</span>
              </>
            )}
          </button>
        </div>

        {/* Add Material Panel */}
        {showAddForm && (
          <form
            onSubmit={handleCreateMedia}
            className="border border-[#171717] bg-white p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#171717]/15 pb-3">
              <div className="inline-flex border border-[#171717]">
                <button
                  type="button"
                  onClick={() => {
                    setSourceType("TEXT");
                    setFormError(null);
                  }}
                  className={`px-3.5 py-2 font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer transition-colors ${
                    sourceType === "TEXT"
                      ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                      : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                  }`}
                >
                  Текст / статья
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceType("YOUTUBE");
                    setFormError(null);
                  }}
                  className={`px-3.5 py-2 font-mono-tech text-[11px] uppercase tracking-wider border-l border-[#171717] cursor-pointer transition-colors ${
                    sourceType === "YOUTUBE"
                      ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                      : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                  }`}
                >
                  YouTube ссылка
                </button>
              </div>
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
                До 40 предложений · автовопросы
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] mb-1">
                  Название (необязательно)
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Если оставить пустым, заголовок подберётся сам"
                  maxLength={160}
                  className="w-full border border-[#171717] bg-[#F1EFE9]/40 px-3 py-2 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                />
              </div>

              {sourceType === "TEXT" ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
                      Текст на {language === "ES" ? "испанском" : "английском"}
                    </label>
                    <span className="font-mono-tech text-[10px] text-[#52504B] tabular-nums">
                      {textInput.length} / 8000
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value.slice(0, 8000))}
                    placeholder={
                      language === "ES"
                        ? "Вставьте статью, диалог или расшифровку подкаста на испанском..."
                        : "Вставьте статью, диалог или расшифровку подкаста на английском..."
                    }
                    className="w-full border border-[#171717] bg-[#F1EFE9]/40 p-3 text-sm leading-relaxed focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] mb-1">
                    Ссылка на YouTube
                  </label>
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full border border-[#171717] bg-[#F1EFE9]/40 px-3 py-2 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                  <p className="text-xs text-[#52504B] mt-1.5">
                    Загрузим субтитры видео и разобьём их на предложения с озвучкой и вопросами.
                  </p>
                </div>
              )}
            </div>

            {formError && (
              <div className="border border-[#80254A] bg-[#E7A8C6]/35 p-3 text-xs text-[#171717] space-y-2">
                <p>{formError}</p>
                {sourceType === "YOUTUBE" && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceType("TEXT");
                      setFormError(null);
                    }}
                    className="font-mono-tech text-[11px] uppercase tracking-wider text-[#1937E8] underline underline-offset-4 cursor-pointer"
                  >
                    Переключиться на «Текст / статья»
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={
                  submitting ||
                  (sourceType === "TEXT"
                    ? textInput.trim().length < 20
                    : urlInput.trim().length < 8)
                }
                className="inline-flex items-center justify-center gap-2 h-10 px-5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-40 transition-colors cursor-pointer"
              >
                {submitting ? "Разбираем материал..." : "Добавить и разобрать"}
              </button>
            </div>
          </form>
        )}

        {/* Saved Materials Selector */}
        {loading ? (
          <div className="border border-[#171717] bg-white p-6 space-y-3">
            <div className="h-5 w-48 bg-[#F1EFE9] animate-pulse" />
            <div className="h-4 w-full bg-[#F1EFE9] animate-pulse" />
            <div className="h-4 w-3/4 bg-[#F1EFE9] animate-pulse" />
          </div>
        ) : items.length === 0 ? (
          <div className="border border-[#171717] bg-white p-8 text-center space-y-2">
            <p className="font-editorial text-2xl text-[#171717]">
              Пока нет сохранённых материалов
            </p>
            <p className="text-sm text-[#52504B]">
              Вставьте любой текст, статью или ссылку на YouTube выше — и тренируйте чтение, слух и словарь на реальном контенте.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Horizontal/Wrapped Library Strip */}
            <div className="space-y-2">
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                Сохранённые материалы ({items.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {items.map((it) => {
                  const isActive = it.id === activeId;
                  const count = parseSentences(it.sentencesJson).length;
                  return (
                    <div
                      key={it.id}
                      onClick={() => selectItem(it)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectItem(it);
                        }
                      }}
                      className={`border border-[#171717] p-3 flex items-start justify-between gap-2 cursor-pointer transition-colors min-w-0 ${
                        isActive
                          ? "bg-[#171717] text-[#F1EFE9]"
                          : "bg-white text-[#171717] hover:bg-[#E5EB3C]/35"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono-tech text-[9px] uppercase tracking-wider px-1.5 py-0.5 font-semibold ${
                              isActive
                                ? "bg-[#E5EB3C] text-[#171717]"
                                : "bg-[#F1EFE9] text-[#171717] border border-[#171717]/30"
                            }`}
                          >
                            {it.sourceType === "YOUTUBE" ? "YouTube" : "Текст"}
                          </span>
                          <span
                            className={`font-mono-tech text-[10px] tabular-nums ${
                              isActive ? "text-[#F1EFE9]/70" : "text-[#52504B]"
                            }`}
                          >
                            {count} фр.
                          </span>
                        </div>
                        <div className="text-sm font-medium leading-snug line-clamp-2 break-words">
                          {it.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(it.id);
                        }}
                        title="Удалить материал"
                        aria-label="Удалить материал"
                        className={`p-1 min-h-0! shrink-0 cursor-pointer transition-colors ${
                          isActive
                            ? "text-[#F1EFE9]/70 hover:text-[#E5EB3C]"
                            : "text-[#52504B] hover:text-[#80254A]"
                        }`}
                      >
                        <IconClose size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Reader / Player View */}
            {activeItem && (
              <div className="border border-[#171717] bg-white">
                {/* Item Title & Summary */}
                <div className="p-5 sm:p-6 border-b border-[#171717] space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[10px] uppercase tracking-wider px-2 py-0.5 bg-[#1937E8] text-[#F1EFE9] font-semibold">
                          {activeItem.sourceType === "YOUTUBE" ? "YouTube" : "Текст"}
                        </span>
                        <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
                          {sentences.length} предложений
                        </span>
                        {activeItem.sourceUrl && (
                          <a
                            href={activeItem.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono-tech text-[10px] uppercase tracking-wider text-[#1937E8] underline underline-offset-4"
                          >
                            Открыть оригинал
                          </a>
                        )}
                      </div>
                      <h2 className="font-editorial text-2xl sm:text-3xl text-[#171717] leading-tight break-words">
                        {activeItem.title}
                      </h2>
                    </div>

                    {(playingIndex !== null || loopingIndex !== null) && (
                      <button
                        type="button"
                        onClick={stopAllAudio}
                        className="inline-flex items-center gap-1.5 h-9 px-3 border border-[#171717] bg-[#80254A] text-[#F1EFE9] font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer shrink-0"
                      >
                        <IconStop size={12} />
                        <span>Остановить</span>
                      </button>
                    )}
                  </div>

                  {summaryRu && (
                    <p className="text-sm text-[#52504B] leading-relaxed border-l-2 border-[#1937E8] pl-3">
                      {summaryRu}
                    </p>
                  )}

                  {/* Mode Tabs */}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(
                      [
                        { id: "read", label: "Чтение" },
                        { id: "blind", label: "Аудирование вслепую" },
                        {
                          id: "quiz",
                          label: `Вопросы (${questions.length})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          stopAllAudio();
                          setMode(tab.id);
                        }}
                        className={`px-3.5 py-2 border border-[#171717] font-mono-tech text-[11px] uppercase tracking-wider transition-colors cursor-pointer ${
                          mode === tab.id
                            ? "bg-[#E5EB3C] text-[#171717] font-semibold hard-offset-sm"
                            : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mode Content */}
                {mode === "read" && (
                  <div className="divide-y divide-[#171717]/15">
                    <div className="px-5 py-2.5 bg-[#F1EFE9]/60 text-xs text-[#52504B]">
                      Нажмите на любое слово, чтобы увидеть перевод и добавить его в словарь FSRS.
                    </div>
                    {sentences.map((sentence, idx) => {
                      const isLooping = loopingIndex === idx;
                      const isPlaying = playingIndex === idx;
                      return (
                        <div
                          key={idx}
                          className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                            isLooping
                              ? "bg-[#E5EB3C]/20"
                              : isPlaying
                              ? "bg-[#F1EFE9]/50"
                              : "bg-white"
                          }`}
                        >
                          <div className="flex items-baseline gap-3 min-w-0 flex-1">
                            <span className="font-mono-tech text-[10px] text-[#52504B] tabular-nums shrink-0 w-5">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <p className="text-[15px] leading-relaxed text-[#171717] min-w-0 break-words">
                              <ClickableText text={sentence} language={language} />
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 pl-8 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => playSentenceOnce(idx, sentence, 1.0)}
                              title="Слушать (1.0×)"
                              aria-label="Слушать предложение"
                              className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 border border-[#171717] font-mono-tech text-[11px] cursor-pointer transition-colors ${
                                isPlaying && !isLooping
                                  ? "bg-[#1937E8] text-[#F1EFE9]"
                                  : "bg-[#F1EFE9] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                              }`}
                            >
                              <IconPlay size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => playSentenceOnce(idx, sentence, 0.8)}
                              title="Слушать медленно (0.8×)"
                              className="inline-flex items-center justify-center h-8 px-2 border border-[#171717] bg-white font-mono-tech text-[11px] hover:bg-[#F1EFE9] cursor-pointer tabular-nums"
                            >
                              0.8×
                            </button>
                            <button
                              type="button"
                              onClick={() => startSentenceLoop(idx, sentence, 1.0)}
                              title={
                                isLooping
                                  ? "Остановить повтор"
                                  : "Повторять фразу по кругу"
                              }
                              className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 border border-[#171717] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
                                isLooping
                                  ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                                  : "bg-white text-[#171717] hover:bg-[#E5EB3C]"
                              }`}
                            >
                              {isLooping ? (
                                <>
                                  <IconStop size={11} />
                                  <span>Стоп</span>
                                </>
                              ) : (
                                <>
                                  <IconRefresh size={12} />
                                  <span>Повтор</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {mode === "blind" && (
                  <div className="divide-y divide-[#171717]/15">
                    <div className="px-5 py-2.5 bg-[#F1EFE9]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52504B]">
                      <span>
                        Сначала послушайте фразу на слух, затем откройте текст для проверки.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const allShown = sentences.every((_, i) => revealedMap[i]);
                          if (allShown) {
                            setRevealedMap({});
                          } else {
                            const next: Record<number, boolean> = {};
                            sentences.forEach((_, i) => {
                              next[i] = true;
                            });
                            setRevealedMap(next);
                          }
                        }}
                        className="font-mono-tech text-[10px] uppercase tracking-wider text-[#1937E8] underline underline-offset-4 cursor-pointer"
                      >
                        {sentences.every((_, i) => revealedMap[i])
                          ? "Скрыть все"
                          : "Показать все"}
                      </button>
                    </div>

                    {sentences.map((sentence, idx) => {
                      const revealed = Boolean(revealedMap[idx]);
                      const isLooping = loopingIndex === idx;
                      const isPlaying = playingIndex === idx;
                      return (
                        <div
                          key={idx}
                          className={`p-4 sm:px-6 sm:py-4 space-y-3 transition-colors ${
                            isLooping
                              ? "bg-[#E5EB3C]/20"
                              : isPlaying
                              ? "bg-[#F1EFE9]/50"
                              : "bg-white"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tech text-[11px] font-semibold text-[#1937E8] tabular-nums">
                                Фраза {String(idx + 1).padStart(2, "0")}
                              </span>
                              <button
                                type="button"
                                onClick={() => playSentenceOnce(idx, sentence, 1.0)}
                                className={`inline-flex items-center gap-1.5 h-8 px-3 border border-[#171717] font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer transition-colors ${
                                  isPlaying && !isLooping
                                    ? "bg-[#1937E8] text-[#F1EFE9]"
                                    : "bg-[#1937E8] text-[#F1EFE9] hover:bg-[#E5EB3C] hover:text-[#171717]"
                                }`}
                              >
                                <IconAudio size={13} />
                                <span>Слушать</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => playSentenceOnce(idx, sentence, 0.8)}
                                className="inline-flex items-center justify-center h-8 px-2.5 border border-[#171717] bg-[#F1EFE9] font-mono-tech text-[11px] hover:bg-white cursor-pointer tabular-nums"
                              >
                                0.8×
                              </button>
                              <button
                                type="button"
                                onClick={() => startSentenceLoop(idx, sentence, 1.0)}
                                className={`inline-flex items-center gap-1 h-8 px-2.5 border border-[#171717] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
                                  isLooping
                                    ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                                    : "bg-white text-[#171717] hover:bg-[#E5EB3C]"
                                }`}
                              >
                                {isLooping ? (
                                  <>
                                    <IconStop size={11} />
                                    <span>Стоп</span>
                                  </>
                                ) : (
                                  <>
                                    <IconRefresh size={12} />
                                    <span>Повтор</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setRevealedMap((prev) => ({
                                  ...prev,
                                  [idx]: !prev[idx],
                                }))
                              }
                              className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] hover:text-[#171717] underline underline-offset-4 cursor-pointer"
                            >
                              {revealed ? "Скрыть текст" : "Показать текст"}
                            </button>
                          </div>

                          {revealed ? (
                            <p className="text-[15px] leading-relaxed text-[#171717] border-l-4 border-[#1937E8] bg-[#F1EFE9]/60 p-3 break-words">
                              <ClickableText text={sentence} language={language} />
                            </p>
                          ) : (
                            <div className="border border-dashed border-[#171717]/30 bg-[#F1EFE9]/40 px-3 py-2.5 text-xs text-[#52504B]">
                              Текст скрыт — прослушайте фразу и нажмите «Показать текст», чтобы свериться.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {mode === "quiz" && (
                  <div className="p-5 sm:p-6 space-y-6">
                    {questions.length === 0 ? (
                      <p className="text-sm text-[#52504B]">
                        Для этого материала вопросы не сформировались. Попробуйте добавить более подробный фрагмент текста.
                      </p>
                    ) : (
                      questions.map((q, qi) => {
                        const picked = quizAnswers[qi];
                        const answered = picked !== undefined;
                        return (
                          <div
                            key={qi}
                            className="space-y-3 pb-5 border-b border-[#171717]/15 last:border-b-0 last:pb-0"
                          >
                            <div className="text-base font-semibold text-[#171717] leading-snug">
                              {qi + 1}.{" "}
                              <ClickableText text={q.question} language={language} />
                            </div>
                            <div className="space-y-2">
                              {q.options.map((opt, oi) => {
                                const isSelected = picked === oi;
                                const isCorrect = oi === q.correctIndex;
                                let style =
                                  "bg-white text-[#171717] hover:bg-[#F1EFE9]";
                                if (answered) {
                                  if (isCorrect) {
                                    style =
                                      "bg-[#E5EB3C] text-[#171717] font-semibold";
                                  } else if (isSelected) {
                                    style =
                                      "bg-[#E7A8C6]/50 text-[#80254A]";
                                  }
                                }
                                return (
                                  <button
                                    key={oi}
                                    type="button"
                                    disabled={answered}
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [qi]: oi,
                                      }))
                                    }
                                    className={`w-full text-left px-4 py-3 border border-[#171717] text-sm transition-colors cursor-pointer disabled:cursor-default ${style}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>

                            {answered && (
                              <div className="flex items-start gap-2 text-xs text-[#171717] bg-[#F1EFE9] border border-[#171717]/20 p-3">
                                {picked === q.correctIndex ? (
                                  <IconCheck
                                    size={15}
                                    className="text-[#1937E8] mt-0.5"
                                  />
                                ) : (
                                  <IconClose
                                    size={15}
                                    className="text-[#80254A] mt-0.5"
                                  />
                                )}
                                <span className="leading-relaxed">
                                  {q.explanationRu}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
