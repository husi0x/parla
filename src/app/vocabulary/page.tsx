"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconAudio, IconPlus } from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { speakText } from "@/lib/speech-client";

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

export default function VocabularyPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [tab, setTab] = useState<"review" | "all" | "collocations" | "errors" | "memory">("review");
  const [dueItems, setDueItems] = useState<VocabRecord[]>([]);
  const [allItems, setAllItems] = useState<VocabRecord[]>([]);
  const [collocations, setCollocations] = useState<VocabRecord[]>([]);
  const [errors, setErrors] = useState<ErrorRecord[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [newTerm, setNewTerm] = useState("");
  const [newTrans, setNewTrans] = useState("");
  const [newCollocation, setNewCollocation] = useState(false);

  async function loadVocab() {
    setLoading(true);
    try {
      const res = await fetch("/api/vocab");
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const d = await res.json();
      setLanguage(d.language);
      setDueItems(d.dueItems || []);
      setAllItems(d.allItems || []);
      setCollocations(d.collocations || []);
      setErrors(d.errors || []);
      setMemories(d.memories || []);
      setRevealed(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadVocab();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function rateCard(rating: "again" | "hard" | "good" | "easy") {
    const current = dueItems[0];
    if (!current) return;
    await fetch("/api/vocab/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vocabItemId: current.id, rating }),
    });
    setRevealed(false);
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

  const currentCard = dueItems[0];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="border-b border-[#171717] pb-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
            Интервальное повторение · FSRS
          </div>
          <h1 className="section-title mt-1.5">
            Словарь
          </h1>
        </div>

        {/* Sharp Editorial Tabs — uniform h-9 height */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "review", label: `Повторение (${dueItems.length})` },
            { id: "all", label: `Словарь (${allItems.length})` },
            { id: "collocations", label: `Выражения (${collocations.length})` },
            { id: "errors", label: `Ошибки (${errors.length})` },
            { id: "memory", label: `Память (${memories.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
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
            /* Functional Clean Flashcard */
            <div className="max-w-xl mx-auto border border-[#171717] bg-white hard-offset">
              <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-2.5 flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-widest">
                <span>ОСТАЛОСЬ: {dueItems.length}</span>
                <span>REPS: {currentCard.reps}</span>
              </div>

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
                <div
                  key={item.id}
                  className="p-4 bg-white space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#171717]">
                      {item.term}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#52504B]">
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
