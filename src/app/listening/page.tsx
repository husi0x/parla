"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Sparkles, Volume2, XCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { speakText, stopSpeaking } from "@/lib/speech-client";

interface ListeningDrill {
  id: string;
  title: string;
  level: string;
  contextRu: string;
  transcript: string;
  transcriptTranslationRu: string;
  connectedSpeechNotesRu: string[];
  keyExpressions: Array<{ term: string; translationRu: string }>;
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanationRu: string;
  }>;
}

export default function ListeningPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [cefr, setCefr] = useState("B1");
  const [drills, setDrills] = useState<ListeningDrill[]>([]);
  const [activeDrill, setActiveDrill] = useState<ListeningDrill | null>(null);
  const [rate, setRate] = useState(1.0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [topic, setTopic] = useState("");
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    fetch("/api/listening")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (d) {
          setLanguage(d.language);
          setCefr(d.overallCefr);
          setDrills(d.drills || []);
          setActiveDrill(d.drills?.[0] || null);
        }
      });

    return () => stopSpeaking();
  }, [router]);

  function selectDrill(d: ListeningDrill) {
    stopSpeaking();
    setActiveDrill(d);
    setAnswers({});
    setChecked(false);
    setShowTranscript(false);
  }

  async function generateNewClip() {
    setGenerating(true);
    try {
      const res = await fetch("/api/listening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim() || undefined }),
      });
      const data = await res.json();
      if (data.drill) {
        setDrills((prev) => [data.drill, ...prev]);
        selectDrill(data.drill);
        setTopic("");
      }
    } finally {
      setGenerating(false);
    }
  }

  return (
    <AppShell language={language} cefr={cefr}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Тренировка аудирования ({language === "ES" ? "Español" : "English"})
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Слушайте живую речь без субтитров, отвечайте на вопросы и разбирайте особенности связной речи носителей.
          </p>
        </div>

        {/* AI Generator Bar */}
        <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Тема нового аудио-отрывка (например: подкаст про кино, путешествия, стартапы)..."
            className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <button
            type="button"
            disabled={generating}
            onClick={generateNewClip}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Генерируем..." : "Создать аудио-клип"}
          </button>
        </div>

        {/* Drill Selector */}
        <div className="flex flex-wrap gap-2">
          {drills.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => selectDrill(d)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                activeDrill?.id === d.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-stone-200 bg-white text-slate-700 hover:border-slate-400"
              }`}
            >
              {d.title} · {d.level}
            </button>
          ))}
        </div>

        {activeDrill && (
          <div className="space-y-5">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {activeDrill.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeDrill.contextRu}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {[0.75, 1.0, 1.15].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={`px-2 py-1 rounded-md text-xs cursor-pointer ${
                        rate === r
                          ? "bg-slate-900 text-white"
                          : "bg-stone-100 text-slate-600"
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => speakText(activeDrill.transcript, language, rate)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  Слушать фрагмент
                </button>
                <button
                  type="button"
                  onClick={() => stopSpeaking()}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs font-medium text-slate-700 hover:bg-stone-50 cursor-pointer"
                >
                  Стоп
                </button>
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="text-xs text-slate-500 hover:text-slate-900 ml-auto cursor-pointer"
                >
                  {showTranscript ? "Скрыть транскрипт" : "Показать транскрипт и перевод"}
                </button>
              </div>

              {showTranscript && (
                <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2.5 text-sm">
                  <p className="text-slate-900 leading-relaxed">{activeDrill.transcript}</p>
                  <p className="text-xs text-slate-500 border-t border-stone-200 pt-2">
                    {activeDrill.transcriptTranslationRu}
                  </p>
                </div>
              )}
            </div>

            {/* Comprehension Questions */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Проверка понимания
              </h3>
              {activeDrill.questions.map((q, qi) => (
                <div key={q.id} className="space-y-2.5">
                  <div className="text-sm font-medium text-slate-900">
                    {qi + 1}. {q.prompt}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const selected = answers[q.id] === opt;
                      const isRight = opt === q.correctAnswer;
                      let style = "border-stone-200 bg-white text-slate-800";
                      if (checked) {
                        if (isRight) style = "border-emerald-500 bg-emerald-50 text-emerald-950";
                        else if (selected) style = "border-red-400 bg-red-50 text-red-900";
                      } else if (selected) {
                        style = "border-slate-900 bg-slate-900 text-white";
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={checked}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`w-full text-left px-4 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer ${style}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {checked && (
                    <div className="flex items-start gap-2 text-xs text-slate-600 pt-1">
                      {answers[q.id] === q.correctAnswer ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span>{q.explanationRu}</span>
                    </div>
                  )}
                </div>
              ))}

              {!checked && (
                <button
                  type="button"
                  onClick={() => {
                    setChecked(true);
                    setShowTranscript(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Проверить ответы
                </button>
              )}
            </div>

            {/* Connected Speech & Key Expressions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Особенности живой речи
                </h3>
                <ul className="space-y-2 text-xs text-slate-600 list-disc pl-4">
                  {activeDrill.connectedSpeechNotesRu.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Устойчивые выражения из отрывка
                </h3>
                <div className="space-y-2">
                  {activeDrill.keyExpressions.map((k, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between text-xs border-b border-stone-100 pb-1.5"
                    >
                      <span className="font-medium text-slate-900">{k.term}</span>
                      <span className="text-slate-500">{k.translationRu}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
