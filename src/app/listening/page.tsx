"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconAudio, IconCheck, IconClose } from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { ClickableText } from "@/components/ClickableText";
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
        <div className="border-b border-[#171717] pb-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
            {language === "ES" ? "Испанский" : "Английский"} · уровень {cefr}
          </div>
          <h1 className="section-title mt-1.5">
            Аудирование
          </h1>
          <p className="text-sm text-[#52504B] mt-2">
            Слушайте естественную речь без субтитров, проверяйте понимание и разбирайте редукцию и связки носителей.
          </p>
        </div>

        {/* AI Generator Bar */}
        <div className="border border-[#171717] bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2 min-w-0">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Тема клипа, например кино"
            className="flex-1 min-w-0 w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
          />
          <button
            type="button"
            disabled={generating}
            onClick={generateNewClip}
            className="inline-flex items-center justify-center h-10 px-5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] disabled:opacity-50 cursor-pointer shrink-0 transition-colors whitespace-nowrap"
          >
            {generating ? "Генерируем..." : "+ Создать клип"}
          </button>
        </div>

        {/* Drill Selector */}
        <div className="flex flex-wrap gap-1.5">
          {drills.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => selectDrill(d)}
              className={`px-3 py-1.5 border border-[#171717] font-mono-tech text-[11px] text-left break-words cursor-pointer ${
                activeDrill?.id === d.id
                  ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                  : "bg-white text-[#171717] hover:bg-[#E5EB3C]/40"
              }`}
            >
              {d.title} · {d.level}
            </button>
          ))}
        </div>

        {activeDrill && (
          <div className="space-y-6">
            {/* Functional Audio Deck */}
            <div className="border border-[#171717] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-3xl text-[#171717]">
                    {activeDrill.title}
                  </h2>
                  <p className="text-xs text-[#52504B] mt-1">
                    {activeDrill.contextRu}
                  </p>
                </div>
                <div className="flex items-center border border-[#171717]">
                  {[0.75, 1.0, 1.15].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={`px-2.5 py-1 font-mono-tech text-xs cursor-pointer ${
                        rate === r
                          ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                          : "bg-white text-[#171717]"
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakText(activeDrill.transcript, language, rate)}
                    className="inline-flex items-center justify-center gap-2 h-10 px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer whitespace-nowrap"
                  >
                    <IconAudio size={14} />
                    <span>Слушать</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stopSpeaking()}
                    className="inline-flex items-center justify-center h-10 px-4 border border-[#171717] bg-[#F1EFE9] font-mono-tech text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  >
                    Стоп
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="font-mono-tech text-[11px] uppercase tracking-wider text-[#52504B] hover:text-[#171717] underline underline-offset-4 self-start sm:self-auto cursor-pointer"
                >
                  {showTranscript ? "Скрыть транскрипт" : "Показать транскрипт"}
                </button>
              </div>

              {showTranscript && (
                <div className="border-l-4 border-[#1937E8] bg-[#F1EFE9]/70 p-4 space-y-2.5 text-sm">
                  <p className="text-[#171717] leading-relaxed">
                    <ClickableText
                      text={activeDrill.transcript}
                      language={language}
                    />
                  </p>
                  <p className="text-xs text-[#52504B] border-t border-[#171717]/15 pt-2">
                    {activeDrill.transcriptTranslationRu}
                  </p>
                </div>
              )}
            </div>

            {/* Comprehension Questions */}
            <div className="border border-[#171717] bg-white p-6 space-y-6">
              <div className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#171717]">
                ПРОВЕРКА ПОНИМАНИЯ
              </div>
              {activeDrill.questions.map((q, qi) => (
                <div key={q.id} className="space-y-3">
                  <div className="text-base font-semibold text-[#171717]">
                    {qi + 1}. {q.prompt}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const selected = answers[q.id] === opt;
                      const isRight = opt === q.correctAnswer;
                      let style = "bg-white text-[#171717] hover:bg-[#F1EFE9]";
                      if (checked) {
                        if (isRight) style = "bg-[#E5EB3C] text-[#171717] font-semibold";
                        else if (selected) style = "bg-[#E7A8C6]/50 text-[#80254A]";
                      } else if (selected) {
                        style = "bg-[#1937E8] text-[#F1EFE9] font-medium";
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={checked}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                          }
                          className={`w-full text-left px-4 py-3 border border-[#171717] text-sm transition-colors cursor-pointer ${style}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {checked && (
                    <div className="flex items-start gap-2 text-xs text-[#171717] bg-[#F1EFE9] p-3">
                      {answers[q.id] === q.correctAnswer ? (
                        <IconCheck size={15} className="text-[#1937E8]" />
                      ) : (
                        <IconClose size={15} className="text-[#80254A]" />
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
                  className="px-6 py-3 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer"
                >
                  Проверить ответы
                </button>
              )}
            </div>

            {/* Connected Speech & Key Expressions */}
            <div className="grid grid-cols-1 md:grid-cols-2 border border-[#171717] bg-white divide-y md:divide-y-0 md:divide-x divide-[#171717]">
              <div className="p-5 space-y-3">
                <div className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#1937E8]">
                  ОСОБЕННОСТИ ЖИВОЙ РЕЧИ
                </div>
                <ul className="space-y-2 text-xs text-[#171717] leading-relaxed">
                  {activeDrill.connectedSpeechNotesRu.map((n, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono-tech text-[#1937E8]">—</span>
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-5 space-y-3">
                <div className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#80254A]">
                  УСТОЙЧИВЫЕ ВЫРАЖЕНИЯ
                </div>
                <div className="space-y-2">
                  {activeDrill.keyExpressions.map((k, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 text-xs border-b border-[#171717]/15 pb-1.5"
                    >
                      <span className="font-semibold text-[#171717]">{k.term}</span>
                      <span className="text-[#52504B] text-right">{k.translationRu}</span>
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
