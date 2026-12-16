"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconAudio,
  IconCheck,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconStop,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { ClickableText } from "@/components/ClickableText";
import { speakText, stopSpeaking } from "@/lib/speech-client";

interface VocabRecord {
  id: string;
  term: string;
  translationRu: string;
  exampleSentence: string;
  exampleTranslationRu: string;
  partOfSpeech: string;
  isCollocation: boolean;
  reps: number;
  lapses: number;
  activeUses?: number;
  isDue: boolean;
  intervals: Record<"again" | "hard" | "good" | "easy", string>;
}

interface ErrorRecord {
  id: string;
  category: string;
  grammarTopic: string;
  userInput: string;
  expectedInput: string;
  explanationRu: string;
}

interface MemoryRecord {
  id: string;
  key: string;
  category: string;
  content: string;
}

interface StoryRecord {
  id: string;
  title: string;
  targetTermsJson: unknown;
  storyText: string;
  translationRu: string;
  createdAt: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitClozeSentence(
  sentence: string,
  term: string
): { before: string; match: string; after: string } | null {
  const cleanSentence = sentence.trim();
  const cleanTerm = term.trim();
  if (!cleanSentence || !cleanTerm) return null;

  const regex = new RegExp(escapeRegExp(cleanTerm), "i");
  const found = regex.exec(cleanSentence);
  if (!found || found.index === undefined) return null;

  return {
    before: cleanSentence.slice(0, found.index),
    match: found[0],
    after: cleanSentence.slice(found.index + found[0].length),
  };
}

function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/^[.,!?;:"'«»()[\]]+|[.,!?;:"'«»()[\]]+$/g, "")
    .replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function evaluateClozeAnswer(
  input: string,
  target: string
): "empty" | "exact" | "near" | "wrong" {
  const normInput = normalizeAnswer(input);
  const normTarget = normalizeAnswer(target);
  if (!normInput) return "empty";
  if (normInput === normTarget) return "exact";
  const dist = levenshtein(normInput, normTarget);
  if (dist === 1 || (dist <= 2 && normTarget.length >= 5)) {
    return "near";
  }
  return "wrong";
}

function parseTargetTerms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function formatStoryDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function VocabularyPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [tab, setTab] = useState<
    "review" | "stories" | "all" | "collocations" | "errors" | "memory"
  >("review");
  const [reviewMode, setReviewMode] = useState<"classic" | "cloze">("classic");
  const [clozeInput, setClozeInput] = useState("");

  const [dueItems, setDueItems] = useState<VocabRecord[]>([]);
  const [allItems, setAllItems] = useState<VocabRecord[]>([]);
  const [collocations, setCollocations] = useState<VocabRecord[]>([]);
  const [errors, setErrors] = useState<ErrorRecord[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [generatingStory, setGeneratingStory] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [playingStoryRate, setPlayingStoryRate] = useState<number | null>(null);

  const [newTerm, setNewTerm] = useState("");
  const [newTrans, setNewTrans] = useState("");
  const [newCollocation, setNewCollocation] = useState(false);

  async function loadVocab() {
    setLoading(true);
    try {
      const [vocabRes, storyRes] = await Promise.all([
        fetch("/api/vocab"),
        fetch("/api/vocab/story"),
      ]);

      if (vocabRes.status === 401) {
        router.push("/login");
        return;
      }

      const d = await vocabRes.json();
      setLanguage(d.language);
      setDueItems(d.dueItems || []);
      setAllItems(d.allItems || []);
      setCollocations(d.collocations || []);
      setErrors(d.errors || []);
      setMemories(d.memories || []);
      setRevealed(false);
      setClozeInput("");

      if (storyRes.ok) {
        const sd = await storyRes.json();
        const loadedStories: StoryRecord[] = sd.stories || [];
        setStories(loadedStories);
        setActiveStoryId((prev) =>
          prev && loadedStories.some((s) => s.id === prev)
            ? prev
            : loadedStories[0]?.id ?? null
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab");
      if (
        t === "review" ||
        t === "stories" ||
        t === "all" ||
        t === "collocations" ||
        t === "errors" ||
        t === "memory"
      ) {
        setTab(t);
      }
    }
    loadVocab();
    return () => {
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function rateCard(rating: "again" | "hard" | "good" | "easy") {
    const current = dueItems[0];
    if (!current) return;
    stopSpeaking();
    await fetch("/api/vocab/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vocabItemId: current.id, rating }),
    });
    setRevealed(false);
    setClozeInput("");
    loadVocab();
  }

  async function addWord(e: React.FormEvent) {
    e.preventDefault();
    if (!newTerm.trim() || !newTrans.trim()) return;
    await fetch("/api/vocab", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        term: newTerm.trim(),
        translationRu: newTrans.trim(),
        isCollocation: newCollocation || newTerm.trim().includes(" "),
      }),
    });
    setNewTerm("");
    setNewTrans("");
    setNewCollocation(false);
    loadVocab();
  }

  async function generateStory() {
    setGeneratingStory(true);
    setStoryError(null);
    stopSpeaking();
    setPlayingStoryRate(null);
    try {
      const res = await fetch("/api/vocab/story", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setStoryError(data.error || "Не удалось собрать мини-историю");
        return;
      }
      const created: StoryRecord = data.story;
      setStories((prev) => [created, ...prev.filter((s) => s.id !== created.id)].slice(0, 10));
      setActiveStoryId(created.id);
      setShowTranslation(false);
    } catch {
      setStoryError("Ошибка сети при генерации истории. Попробуйте ещё раз.");
    } finally {
      setGeneratingStory(false);
    }
  }

  function handlePlayStory(text: string, rate: number) {
    setPlayingStoryRate(rate);
    speakText(text, language, rate, () => {
      setPlayingStoryRate(null);
    });
  }

  function handleStopStory() {
    stopSpeaking();
    setPlayingStoryRate(null);
  }

  const currentCard = dueItems[0];
  const clozeParts = currentCard
    ? splitClozeSentence(currentCard.exampleSentence, currentCard.term)
    : null;
  const clozeExpected = clozeParts ? clozeParts.match : currentCard?.term ?? "";
  const clozeStatus = revealed
    ? evaluateClozeAnswer(clozeInput, clozeExpected)
    : "empty";

  const activeStory =
    stories.find((s) => s.id === activeStoryId) || stories[0] || null;
  const activeStoryTerms = activeStory
    ? parseTargetTerms(activeStory.targetTermsJson)
    : [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="border-b border-[#171717] pb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
              Интервальное повторение · FSRS
            </div>
            <h1 className="section-title mt-1.5">Словарь</h1>
          </div>

          <a
            href="/api/vocab/export"
            download
            className="inline-flex items-center justify-center gap-2 h-9 px-3.5 border border-[#171717] bg-white text-[#171717] font-mono-tech text-[11px] leading-none uppercase tracking-wider hover:bg-[#E5EB3C] cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <span>Экспорт в Anki (.tsv)</span>
          </a>
        </div>

        {/* Sharp Editorial Tabs — uniform h-9 height */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "review", label: `Повторение (${dueItems.length})` },
            { id: "stories", label: `Мини-истории (${stories.length})` },
            { id: "all", label: `Словарь (${allItems.length})` },
            { id: "collocations", label: `Выражения (${collocations.length})` },
            { id: "errors", label: `Ошибки (${errors.length})` },
            { id: "memory", label: `Память (${memories.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (tab === "stories" && t.id !== "stories") {
                  handleStopStory();
                }
                setTab(t.id as typeof tab);
              }}
              className={`inline-flex items-center justify-center h-9 px-3.5 border border-[#171717] font-mono-tech text-[11px] leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                  : "bg-white text-[#171717] hover:bg-[#E5EB3C]/40"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="font-mono-tech text-xs uppercase tracking-widest text-[#52504B] py-8">
            ЗАГРУЖАЕМ СЛОВАРЬ...
          </div>
        ) : tab === "review" ? (
          currentCard ? (
            <div className="max-w-xl mx-auto space-y-3">
              {/* Compact Review Mode Switch */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                  Режим карточки
                </span>
                <div className="inline-flex border border-[#171717] bg-white">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewMode("classic");
                      setRevealed(false);
                      setClozeInput("");
                    }}
                    className={`h-8 px-3 font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer ${
                      reviewMode === "classic"
                        ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                        : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                    }`}
                  >
                    Классика
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewMode("cloze");
                      setRevealed(false);
                      setClozeInput("");
                    }}
                    className={`h-8 px-3 border-l border-[#171717] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer ${
                      reviewMode === "cloze"
                        ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                        : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                    }`}
                  >
                    Контекст (Cloze)
                  </button>
                </div>
              </div>

              {/* Functional Clean Flashcard */}
              <div className="border border-[#171717] bg-white hard-offset">
                <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-2.5 flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-widest">
                  <span>ОСТАЛОСЬ: {dueItems.length}</span>
                  <span>
                    {reviewMode === "cloze" ? "CLOZE · " : ""}REPS: {currentCard.reps}
                  </span>
                </div>

                {reviewMode === "classic" ? (
                  <div className="p-8 sm:p-10 text-center space-y-6">
                    <div className="py-4 space-y-3">
                      <div className="inline-flex items-center gap-3">
                        <h2 className="font-editorial text-4xl sm:text-5xl text-[#171717]">
                          {currentCard.term}
                        </h2>
                        <button
                          type="button"
                          onClick={() => speakText(currentCard.term, language)}
                          className="p-2 border border-[#171717] bg-[#F1EFE9] hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer"
                          title="Озвучить"
                        >
                          <IconAudio size={15} />
                        </button>
                      </div>
                      {currentCard.isCollocation && (
                        <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A]">
                          УСТОЙЧИВОЕ ВЫРАЖЕНИЕ
                        </div>
                      )}
                    </div>

                    {!revealed ? (
                      <button
                        type="button"
                        onClick={() => setRevealed(true)}
                        className="w-full py-3.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer transition-colors"
                      >
                        Показать перевод и пример
                      </button>
                    ) : (
                      <div className="space-y-6 pt-5 border-t border-[#171717]/20">
                        <div className="space-y-2">
                          <div className="text-xl font-semibold text-[#171717]">
                            {currentCard.translationRu}
                          </div>
                          {currentCard.exampleSentence && (
                            <p className="text-sm text-[#52504B] pt-1">
                              {currentCard.exampleSentence}
                            </p>
                          )}
                          {currentCard.exampleTranslationRu && (
                            <p className="text-xs text-[#52504B]/80">
                              {currentCard.exampleTranslationRu}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              { key: "again", label: "Снова", cls: "bg-[#E7A8C6]/50 text-[#80254A]" },
                              { key: "hard", label: "Трудно", cls: "bg-[#F1EFE9] text-[#171717]" },
                              { key: "good", label: "Хорошо", cls: "bg-[#E5EB3C] text-[#171717]" },
                              { key: "easy", label: "Легко", cls: "bg-[#1937E8] text-[#F1EFE9]" },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => rateCard(btn.key)}
                              className={`border border-[#171717] py-2.5 px-2 font-mono-tech text-xs font-semibold cursor-pointer hover:opacity-90 ${btn.cls}`}
                            >
                              <div>{btn.label}</div>
                              <div className="text-[10px] opacity-80 mt-0.5">
                                {currentCard.intervals[btn.key]}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-7 sm:p-9 space-y-6">
                    {clozeParts ? (
                      <div className="space-y-4 text-center">
                        <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8]">
                          Заполните пропуск в контексте
                        </div>
                        <p className="font-editorial text-2xl sm:text-3xl leading-snug text-[#171717]">
                          {clozeParts.before}
                          {!revealed ? (
                            <span className="inline-block mx-1 px-2.5 py-0.5 border-b-2 border-[#171717] bg-[#E5EB3C]/50 font-mono-tech text-base sm:text-lg text-[#171717] align-baseline">
                              [ ______ ]
                            </span>
                          ) : (
                            <span className="inline-block mx-1 px-2 py-0.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-semibold">
                              {clozeParts.match}
                            </span>
                          )}
                          {clozeParts.after}
                        </p>
                        <div className="text-sm text-[#52504B]">
                          {currentCard.exampleTranslationRu || currentCard.translationRu}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 text-center py-2">
                        <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8]">
                          Вспомните слово на изучаемом языке
                        </div>
                        <div className="font-editorial text-3xl sm:text-4xl text-[#171717]">
                          {currentCard.translationRu}
                        </div>
                        {currentCard.isCollocation && (
                          <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A]">
                            УСТОЙЧИВОЕ ВЫРАЖЕНИЕ
                          </div>
                        )}
                      </div>
                    )}

                    {!revealed ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          setRevealed(true);
                        }}
                        className="space-y-3"
                      >
                        <input
                          type="text"
                          value={clozeInput}
                          onChange={(e) => setClozeInput(e.target.value)}
                          placeholder={
                            clozeParts
                              ? "Введите пропущенное слово (необязательно)..."
                              : "Введите слово или выражение (необязательно)..."
                          }
                          className="w-full border border-[#171717] bg-[#F1EFE9]/60 px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#52504B]/70 focus:outline-none focus:bg-white"
                        />
                        <button
                          type="submit"
                          className="w-full py-3.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer transition-colors"
                        >
                          Показать ответ
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-5 pt-5 border-t border-[#171717]/20">
                        {clozeStatus !== "empty" && (
                          <div
                            className={`border border-[#171717] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                              clozeStatus === "exact"
                                ? "bg-[#E5EB3C] text-[#171717]"
                                : clozeStatus === "near"
                                  ? "bg-[#F1EFE9] text-[#1937E8]"
                                  : "bg-[#E7A8C6]/45 text-[#80254A]"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 font-mono-tech uppercase tracking-wider font-semibold">
                              {clozeStatus === "exact" && <IconCheck size={14} />}
                              {clozeStatus === "exact"
                                ? "Точное совпадение"
                                : clozeStatus === "near"
                                  ? "Почти точно"
                                  : `Ваш ответ: ${clozeInput.trim()}`}
                            </span>
                            {clozeStatus !== "exact" && (
                              <span className="font-semibold text-[#171717]">
                                {clozeExpected}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#171717] bg-[#F1EFE9]/60 p-3.5">
                          <div>
                            <div className="text-base font-semibold text-[#171717]">
                              {currentCard.term}
                            </div>
                            <div className="text-xs text-[#52504B]">
                              {currentCard.translationRu}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {clozeParts && (
                              <button
                                type="button"
                                onClick={() =>
                                  speakText(currentCard.exampleSentence, language)
                                }
                                className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#171717] bg-white hover:bg-[#1937E8] hover:text-[#F1EFE9] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer"
                              >
                                <IconAudio size={13} />
                                <span>Фраза</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => speakText(currentCard.term, language)}
                              className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#171717] bg-white hover:bg-[#1937E8] hover:text-[#F1EFE9] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer"
                              title="Озвучить слово"
                            >
                              <IconAudio size={13} />
                              <span>Слово</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              { key: "again", label: "Снова", cls: "bg-[#E7A8C6]/50 text-[#80254A]" },
                              { key: "hard", label: "Трудно", cls: "bg-[#F1EFE9] text-[#171717]" },
                              { key: "good", label: "Хорошо", cls: "bg-[#E5EB3C] text-[#171717]" },
                              { key: "easy", label: "Легко", cls: "bg-[#1937E8] text-[#F1EFE9]" },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => rateCard(btn.key)}
                              className={`border border-[#171717] py-2.5 px-2 font-mono-tech text-xs font-semibold cursor-pointer hover:opacity-90 ${btn.cls}`}
                            >
                              <div>{btn.label}</div>
                              <div className="text-[10px] opacity-80 mt-0.5">
                                {currentCard.intervals[btn.key]}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="border border-[#171717] bg-white p-10 text-center space-y-2">
              <div className="font-editorial text-3xl text-[#171717]">
                На сегодня все карточки повторены
              </div>
              <p className="text-xs text-[#52504B]">
                Новые слова и устойчивые выражения автоматически добавляются из уроков и диалогов.
              </p>
            </div>
          )
        ) : tab === "stories" ? (
          <div className="space-y-5">
            {/* Generator bar */}
            <div className="border border-[#171717] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                  Контекстное закрепление слабых слов
                </div>
                <p className="text-sm text-[#52504B]">
                  Соберём короткую аудио-историю из ваших самых сложных слов FSRS. Нажмите на любое слово в тексте, чтобы посмотреть перевод.
                </p>
              </div>
              <button
                type="button"
                onClick={generateStory}
                disabled={generatingStory}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <IconRefresh size={14} className={generatingStory ? "animate-spin" : ""} />
                <span>
                  {generatingStory
                    ? "Собираем историю..."
                    : "Собрать историю из сложных слов"}
                </span>
              </button>
            </div>

            {storyError && (
              <div className="border border-[#171717] bg-[#E7A8C6]/45 px-4 py-3 text-sm text-[#80254A]">
                {storyError}
              </div>
            )}

            {activeStory ? (
              <div className="border border-[#171717] bg-white hard-offset">
                <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] uppercase tracking-widest">
                  <span className="text-[#1937E8] font-semibold">АУДИО-МИНИ-ИСТОРИЯ</span>
                  <span className="text-[#52504B]">{formatStoryDate(activeStory.createdAt)}</span>
                </div>

                <div className="p-5 sm:p-7 space-y-5">
                  {activeStoryTerms.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                        Целевые слова в истории
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeStoryTerms.map((term, idx) => (
                          <span
                            key={`${term}-${idx}`}
                            className="inline-flex items-center px-2.5 py-1 border border-[#171717] bg-[#E5EB3C] font-mono-tech text-[11px] text-[#171717] font-medium"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#171717]/15 pb-4">
                    <h2 className="font-editorial text-2xl sm:text-3xl text-[#171717]">
                      {activeStory.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlayStory(activeStory.storyText, 1.0)}
                        className={`inline-flex items-center gap-1.5 h-9 px-3 border border-[#171717] font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer ${
                          playingStoryRate === 1.0
                            ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                            : "bg-[#F1EFE9] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                        }`}
                      >
                        <IconPlay size={12} />
                        <span>Слушать</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePlayStory(activeStory.storyText, 0.8)}
                        className={`inline-flex items-center gap-1.5 h-9 px-3 border border-[#171717] font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer ${
                          playingStoryRate === 0.8
                            ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                            : "bg-white text-[#171717] hover:bg-[#E5EB3C]"
                        }`}
                      >
                        <IconAudio size={13} />
                        <span>Медленно 0.8×</span>
                      </button>
                      {playingStoryRate !== null && (
                        <button
                          type="button"
                          onClick={handleStopStory}
                          className="inline-flex items-center gap-1.5 h-9 px-3 border border-[#171717] bg-[#E7A8C6]/50 text-[#80254A] font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer hover:bg-[#E7A8C6]"
                        >
                          <IconStop size={12} />
                          <span>Стоп</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-base sm:text-[17px] leading-relaxed text-[#171717]">
                    <ClickableText
                      text={activeStory.storyText}
                      language={language}
                      className="text-base sm:text-[17px] leading-relaxed text-[#171717]"
                    />
                  </div>

                  <div className="pt-2 space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowTranslation((prev) => !prev)}
                      className="inline-flex items-center justify-center h-9 px-3.5 border border-[#171717] bg-[#F1EFE9] text-[#171717] font-mono-tech text-[11px] uppercase tracking-wider hover:bg-[#E5EB3C] cursor-pointer"
                    >
                      {showTranslation ? "Скрыть перевод" : "Показать перевод"}
                    </button>

                    {showTranslation && (
                      <div className="border border-[#171717] bg-[#F1EFE9]/70 p-4 text-sm leading-relaxed text-[#171717]">
                        {activeStory.translationRu}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-[#171717] bg-white p-8 text-center space-y-2">
                <div className="font-editorial text-2xl text-[#171717]">
                  Пока нет мини-историй
                </div>
                <p className="text-xs text-[#52504B]">
                  Нажмите «Собрать историю из сложных слов», чтобы сгенерировать первый рассказ для чтения и аудирования.
                </p>
              </div>
            )}

            {stories.length > 1 && (
              <div className="space-y-2">
                <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                  Предыдущие мини-истории ({stories.length})
                </div>
                <div className="border border-[#171717] bg-white divide-y divide-[#171717]/20">
                  {stories.map((story) => {
                    const isSelected = activeStory?.id === story.id;
                    const terms = parseTargetTerms(story.targetTermsJson);
                    return (
                      <button
                        key={story.id}
                        type="button"
                        onClick={() => {
                          handleStopStory();
                          setActiveStoryId(story.id);
                          setShowTranslation(false);
                        }}
                        className={`w-full text-left p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#E5EB3C]/35"
                            : "bg-white hover:bg-[#F1EFE9]"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="font-semibold text-sm text-[#171717]">
                            {story.title}
                          </div>
                          {terms.length > 0 && (
                            <div className="font-mono-tech text-[10px] text-[#52504B]">
                              {terms.slice(0, 6).join(" · ")}
                            </div>
                          )}
                        </div>
                        <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] shrink-0">
                          {formatStoryDate(story.createdAt)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : tab === "all" || tab === "collocations" ? (
          <div className="space-y-4">
            <form
              onSubmit={addWord}
              className="border border-[#171717] bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2 min-w-0"
            >
              <input
                type="text"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                placeholder="Слово или выражение..."
                className="flex-1 min-w-0 w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newTrans}
                onChange={(e) => setNewTrans(e.target.value)}
                placeholder="Перевод на русский..."
                className="flex-1 min-w-0 w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <IconPlus size={14} /> <span>Добавить</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 border border-[#171717] bg-[#171717]/15 gap-px">
              {(tab === "collocations" ? collocations : allItems).map((item) => (
                <div key={item.id} className="p-4 bg-white space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-sm text-[#171717] truncate">
                        {item.term}
                      </span>
                      {(item.activeUses ?? 0) > 0 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 border border-[#171717] bg-[#E5EB3C] font-mono-tech text-[9px] uppercase tracking-wider text-[#171717] shrink-0">
                          Активное
                        </span>
                      )}
                    </div>
                    <span className="font-mono-tech text-[10px] text-[#52504B] shrink-0">
                      REPS: {item.reps}
                    </span>
                  </div>
                  <div className="text-xs text-[#52504B]">{item.translationRu}</div>
                  {item.exampleSentence && (
                    <div className="text-[11px] text-[#52504B]/80 pt-1">
                      {item.exampleSentence}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : tab === "errors" ? (
          <div className="border border-[#171717] bg-white divide-y divide-[#171717]/20">
            {errors.length === 0 ? (
              <div className="p-6 text-sm text-[#52504B]">
                История ошибок пока пуста.
              </div>
            ) : (
              errors.map((e) => (
                <div key={e.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                    <span>{e.grammarTopic}</span>
                    <span className="text-[#80254A]">{e.category}</span>
                  </div>
                  <div className="text-sm">
                    <span className="line-through text-[#80254A]">{e.userInput}</span>{" "}
                    →{" "}
                    <span className="text-[#1937E8] font-semibold">
                      {e.expectedInput}
                    </span>
                  </div>
                  <p className="text-xs text-[#52504B]">{e.explanationRu}</p>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="border border-[#171717] bg-white divide-y divide-[#171717]/20">
            {memories.length === 0 ? (
              <div className="p-6 text-sm text-[#52504B]">
                Заметки преподавателя появятся после диагностики и уроков.
              </div>
            ) : (
              memories.map((m) => (
                <div key={m.id} className="p-4 space-y-1">
                  <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8]">
                    {m.category}
                  </div>
                  <p className="text-sm text-[#171717] leading-relaxed">
                    {m.content}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
