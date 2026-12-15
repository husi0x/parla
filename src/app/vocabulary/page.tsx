"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Volume2 } from "lucide-react";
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
  const [tab, setTab] = useState<"review" | "all" | "collocations" | "errors" | "memory">("review");
  const [dueItems, setDueItems] = useState<VocabRecord[]>([]);
  const [allItems, setAllItems] = useState<VocabRecord[]>([]);
  const [collocations, setCollocations] = useState<VocabRecord[]>([]);
  const [errors, setErrors] = useState<ErrorRecord[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);

  // Add word form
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
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Словарь, FSRS и память преподавателя
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Интервальное повторение на алгоритме FSRS, устойчивые выражения и журнал ошибок.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-stone-200 pb-3">
          {[
            { id: "review", label: `Повторение (${dueItems.length})` },
            { id: "all", label: `Все слова (${allItems.length})` },
            { id: "collocations", label: `Выражения (${collocations.length})` },
            { id: "errors", label: `Ошибки (${errors.length})` },
            { id: "memory", label: `Память преподавателя (${memories.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-stone-200 text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-sm text-slate-500 py-8">Загружаем словарь...</div>
        ) : tab === "review" ? (
          currentCard ? (
            <div className="max-w-xl mx-auto bg-white border border-stone-200 rounded-2xl p-8 space-y-6 text-center">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Осталось сегодня: {dueItems.length}</span>
                <span>Повторений: {currentCard.reps}</span>
              </div>

              <div className="py-4 space-y-3">
                <div className="inline-flex items-center gap-2">
                  <h2 className="text-3xl font-semibold text-slate-900">
                    {currentCard.term}
                  </h2>
                  <button
                    type="button"
                    onClick={() => speakText(currentCard.term, "EN", 0.95)}
                    className="text-slate-400 hover:text-slate-900 cursor-pointer"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>
                {currentCard.isCollocation && (
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Устойчивое выражение
                  </div>
                )}
              </div>

              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Показать перевод и пример
                </button>
              ) : (
                <div className="space-y-5 pt-4 border-t border-stone-200">
                  <div className="space-y-1.5">
                    <div className="text-xl font-medium text-slate-900">
                      {currentCard.translationRu}
                    </div>
                    {currentCard.exampleSentence && (
                      <p className="text-sm text-slate-600 pt-1">
                        {currentCard.exampleSentence}
                      </p>
                    )}
                    {currentCard.exampleTranslationRu && (
                      <p className="text-xs text-slate-400">
                        {currentCard.exampleTranslationRu}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { key: "again", label: "Снова", cls: "border-red-200 bg-red-50 text-red-800" },
                        { key: "hard", label: "Трудно", cls: "border-amber-200 bg-amber-50 text-amber-800" },
                        { key: "good", label: "Хорошо", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
                        { key: "easy", label: "Легко", cls: "border-sky-200 bg-sky-50 text-sky-800" },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => rateCard(btn.key)}
                        className={`rounded-xl border py-2.5 px-2 text-xs font-medium cursor-pointer hover:opacity-90 ${btn.cls}`}
                      >
                        <div>{btn.label}</div>
                        <div className="text-[10px] opacity-75 mt-0.5">
                          {currentCard.intervals[btn.key]}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-2">
              <div className="text-base font-medium text-slate-900">
                На сегодня все карточки повторены!
              </div>
              <p className="text-xs text-slate-500">
                Новые слова и устойчивые выражения автоматически добавляются из уроков и диалогов.
              </p>
            </div>
          )
        ) : tab === "all" || tab === "collocations" ? (
          <div className="space-y-4">
            <form
              onSubmit={addWord}
              className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                placeholder="Слово или выражение..."
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newTrans}
                onChange={(e) => setNewTrans(e.target.value)}
                placeholder="Перевод на русский..."
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Добавить
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(tab === "collocations" ? collocations : allItems).map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-stone-200 rounded-xl p-4 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">
                      {item.term}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      повторений: {item.reps}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">{item.translationRu}</div>
                  {item.exampleSentence && (
                    <div className="text-[11px] text-slate-400 pt-1">
                      {item.exampleSentence}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : tab === "errors" ? (
          <div className="space-y-3">
            {errors.length === 0 ? (
              <div className="text-sm text-slate-500">История ошибок пока пуста.</div>
            ) : (
              errors.map((e) => (
                <div
                  key={e.id}
                  className="bg-white border border-stone-200 rounded-xl p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{e.grammarTopic}</span>
                    <span>{e.category}</span>
                  </div>
                  <div className="text-sm">
                    <span className="line-through text-red-600">{e.userInput}</span>{" "}
                    → <span className="text-emerald-700 font-medium">{e.expectedInput}</span>
                  </div>
                  <p className="text-xs text-slate-600">{e.explanationRu}</p>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {memories.length === 0 ? (
              <div className="text-sm text-slate-500">
                Заметки преподавателя появятся после диагностики и уроков.
              </div>
            ) : (
              memories.map((m) => (
                <div
                  key={m.id}
                  className="bg-white border border-stone-200 rounded-xl p-4 space-y-1"
                >
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {m.category}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">{m.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
