"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  IconArrowRight,
  IconAudio,
  IconMic,
  IconMicOff,
  IconRefresh,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { RetroWindow } from "@/components/RetroWindow";
import {
  isSpeechRecognitionSupported,
  speakText,
  startVoiceRecognition,
  stopSpeaking,
} from "@/lib/speech-client";

interface PlacementQuestion {
  id: string;
  language: "EN" | "ES";
  skill: string;
  level: string;
  instructionRu: string;
  prompt: string;
  contextText?: string;
  audioText?: string;
  options?: string[];
}

interface PlacementResult {
  overallCefr: string;
  summaryRu: string;
  skills: Array<{
    skill: string;
    cefrLevel: string;
    score: number;
    status: "ASSESSED" | "UNASSESSED";
    notes: string;
  }>;
}

const SKILL_LABELS: Record<string, string> = {
  GRAMMAR: "Грамматика",
  VOCABULARY: "Словарный запас",
  READING: "Чтение",
  LISTENING: "Аудирование",
  WRITING: "Письмо",
  SPEAKING: "Разговорная речь",
};

export default function PlacementPage() {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string>("");
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [step, setStep] = useState(1);
  const [totalSteps, setTotalSteps] = useState(12);
  const [question, setQuestion] = useState<PlacementQuestion | null>(null);
  const [answer, setAnswer] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const stopRecRef = useRef<(() => void) | null>(null);

  async function loadPlacement(restart = false) {
    setLoading(true);
    setResult(null);
    setLastFeedback(null);
    try {
      const res = await fetch(`/api/placement${restart ? "?restart=1" : ""}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      setSessionId(data.sessionId);
      setLanguage(data.language);
      setStep(data.step || 1);
      setTotalSteps(data.totalSteps || 12);
      setQuestion(data.question || null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlacement(false);
    return () => {
      stopSpeaking();
      stopRecRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitAnswer(skipped = false) {
    if (!question || !sessionId) return;
    setSubmitting(true);
    stopSpeaking();
    stopRecRef.current?.();
    setIsRecording(false);

    try {
      const res = await fetch("/api/placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: question.id,
          answer: skipped ? "" : answer,
          usedVoice: question.skill === "SPEAKING" ? usedVoice : false,
          skipped,
        }),
      });
      const data = await res.json();
      if (data.lastRecord?.feedbackRu) {
        setLastFeedback(data.lastRecord.feedbackRu);
      }

      if (data.completed) {
        setResult(data.result);
        setQuestion(null);
      } else {
        setStep(data.step);
        setTotalSteps(data.totalSteps);
        setQuestion(data.question);
        setAnswer("");
        setUsedVoice(false);
        setVoiceError(null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function toggleVoiceRecording() {
    if (isRecording) {
      stopRecRef.current?.();
      setIsRecording(false);
      return;
    }
    setVoiceError(null);
    const stopFn = startVoiceRecognition({
      language,
      onTranscript: (text) => {
        setAnswer(text);
        setUsedVoice(true);
      },
      onError: (err) => {
        setVoiceError(err);
        setIsRecording(false);
      },
      onEnd: () => {
        setIsRecording(false);
      },
    });
    if (stopFn) {
      stopRecRef.current = stopFn;
      setIsRecording(true);
    }
  }

  return (
    <AppShell language={language} cefr={result?.overallCefr}>
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-end justify-between border-b border-[#171717] pb-4">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
              {language === "ES" ? "Испанский" : "Английский"} · адаптивный тест
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
              Диагностика уровня
            </h1>
          </div>
          {result && (
            <button
              onClick={() => loadPlacement(true)}
              className="inline-flex items-center gap-1.5 font-mono-tech text-xs uppercase tracking-wider text-[#52504B] hover:text-[#1937E8] cursor-pointer"
            >
              <IconRefresh size={14} />
              Заново
            </button>
          )}
        </div>

        {loading ? (
          <div className="border border-[#171717] bg-white p-10 text-center font-mono-tech text-xs uppercase tracking-widest text-[#52504B]">
            ПОДГОТАВЛИВАЕМ ДИАГНОСТИКУ...
          </div>
        ) : result ? (
          /* Expressive Result Achievement Screen */
          <div className="space-y-6">
            <RetroWindow title="PLACEMENT_RESULT // CEFR PROFILE" tag="COMPLETE" accent="cobalt">
              <div className="sm:hidden h-20 overflow-hidden border-b border-[#171717]">
                <img src="/art/sculpture-dialogue-pink.webp" alt="" className="w-full h-full object-cover object-[center_39%] scale-[2.4]" />
              </div>
              <div className="p-6 sm:p-8 bg-white space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#171717]/20 pb-4">
                  <div>
                    <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B]">
                      СТАРТОВЫЙ УРОВЕНЬ
                    </div>
                    <div className="font-editorial text-6xl leading-none text-[#1937E8] mt-1">
                      CEFR {result.overallCefr}
                    </div>
                  </div>
                  <span className="font-mono-tech text-xs bg-[#E5EB3C] border border-[#171717] px-3 py-1 font-semibold">
                    МАРШРУТ ПОСТРОЕН
                  </span>
                </div>
                <p className="text-sm text-[#171717] leading-relaxed">
                  {result.summaryRu}
                </p>
              </div>
            </RetroWindow>

            <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#171717] bg-[#171717]/15 gap-px">
              {result.skills.map((s) => (
                <div
                  key={s.skill}
                  className="p-4 bg-white space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-xs uppercase tracking-wider font-semibold">
                      {SKILL_LABELS[s.skill] || s.skill}
                    </span>
                    <span
                      className={`font-mono-tech text-xs font-semibold px-2 py-0.5 ${
                        s.status === "ASSESSED"
                          ? "bg-[#171717] text-[#E5EB3C]"
                          : "bg-[#E7A8C6] text-[#80254A]"
                      }`}
                    >
                      {s.status === "ASSESSED" ? s.cefrLevel : "НЕ ОЦЕНЁН"}
                    </span>
                  </div>
                  <p className="text-xs text-[#52504B] leading-relaxed">{s.notes}</p>
                </div>
              ))}
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="w-full inline-flex items-center justify-center gap-2 border border-[#171717] bg-[#E5EB3C] text-[#171717] py-4 font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset hover:bg-[#1937E8] hover:text-[#F1EFE9] transition-colors cursor-pointer"
            >
              ПЕРЕЙТИ К ПЕРСОНАЛЬНОМУ ПЛАНУ
              <IconArrowRight size={15} />
            </button>
          </div>
        ) : question ? (
          <div className="space-y-4">
            {/* Progress */}
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono-tech text-[11px] uppercase tracking-wider text-[#52504B]">
                <span>
                  БЛОК: <strong className="text-[#171717]">{SKILL_LABELS[question.skill] || question.skill}</strong>
                </span>
                <span>
                  ШАГ {step} / {totalSteps}
                </span>
              </div>
              <div className="h-2 w-full border border-[#171717] bg-white">
                <div
                  className="h-full bg-[#1937E8] transition-all"
                  style={{ width: `${Math.min(100, (step / totalSteps) * 100)}%` }}
                />
              </div>
            </div>

            {lastFeedback && (
              <div className="text-xs text-[#171717] bg-[#E5EB3C]/40 border border-[#171717] px-4 py-2.5">
                Предыдущий шаг: {lastFeedback}
              </div>
            )}

            {/* Functional Test Card: Pure white paper */}
            <div className="border border-[#171717] bg-white">
              <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-2.5 flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-wider">
                <span>{SKILL_LABELS[question.skill]}</span>
                <span className="text-[#1937E8] font-semibold">
                  СЛОЖНОСТЬ {question.level}
                </span>
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                <p className="text-sm text-[#52504B]">{question.instructionRu}</p>

                {question.contextText && (
                  <div className="border-l-4 border-[#171717] bg-[#F1EFE9]/60 p-4 text-[15px] text-[#171717] leading-relaxed">
                    {question.contextText}
                  </div>
                )}

                {question.audioText && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakText(question.audioText!, language, 1.0)}
                      className="inline-flex items-center gap-2 px-4 py-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer"
                    >
                      <IconAudio size={15} />
                      Прослушать (1.0x)
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(question.audioText!, language, 0.8)}
                      className="px-3 py-2 border border-[#171717] bg-[#F1EFE9] font-mono-tech text-xs cursor-pointer"
                    >
                      0.8x
                    </button>
                  </div>
                )}

                <h2 className="text-xl font-semibold text-[#171717] leading-snug">
                  {question.prompt}
                </h2>

                {question.options && question.options.length > 0 ? (
                  <div className="space-y-2.5">
                    {question.options.map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswer(opt)}
                        className={`w-full text-left px-4 py-3.5 border border-[#171717] text-sm transition-colors cursor-pointer flex items-baseline gap-3 ${
                          answer === opt
                            ? "bg-[#1937E8] text-[#F1EFE9] font-medium hard-offset-sm"
                            : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                        }`}
                      >
                        <span className="font-mono-tech text-xs opacity-70">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>
                ) : question.skill === "SPEAKING" ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={toggleVoiceRecording}
                        disabled={!isSpeechRecognitionSupported()}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 border border-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                          isRecording
                            ? "bg-[#80254A] text-[#F1EFE9]"
                            : "bg-[#E5EB3C] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9] disabled:opacity-40"
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <IconMicOff size={15} /> Остановить запись
                          </>
                        ) : (
                          <>
                            <IconMic size={15} /> Ответить голосом
                          </>
                        )}
                      </button>
                      {!isSpeechRecognitionSupported() && (
                        <span className="text-xs text-[#80254A]">
                          Браузер не поддерживает Web Speech API — пропустите шаг, чтобы не искажать оценку Speaking.
                        </span>
                      )}
                    </div>

                    {voiceError && (
                      <p className="text-xs text-[#80254A]">{voiceError}</p>
                    )}

                    {answer && (
                      <div className="border border-[#171717] bg-[#E5EB3C]/35 p-3.5 text-sm text-[#171717]">
                        <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold mb-1">
                          РАСПОЗНАННАЯ РЕЧЬ:
                        </div>
                        {answer}
                      </div>
                    )}

                    <p className="text-xs text-[#52504B] border-l-2 border-[#80254A] pl-3">
                      Принцип Parla: мы не оцениваем разговорную речь по письменному вводу. Если микрофона нет, пропустите шаг — навык останется с пометкой «Не оценён».
                    </p>
                  </div>
                ) : (
                  <textarea
                    rows={4}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Напишите ваш ответ здесь..."
                    className="w-full border border-[#171717] bg-[#F1EFE9]/40 p-3.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-[#171717]/15">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitAnswer(true)}
                    className="font-mono-tech text-xs uppercase tracking-wider text-[#52504B] hover:text-[#171717] underline underline-offset-4 self-center sm:self-auto cursor-pointer"
                  >
                    {question.skill === "SPEAKING"
                      ? "Пропустить Speaking"
                      : "Пропустить"}
                  </button>
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      (question.skill === "SPEAKING"
                        ? !usedVoice || !answer.trim()
                        : !answer.trim())
                    }
                    onClick={() => submitAnswer(false)}
                    className="inline-flex items-center justify-center gap-2 h-10 px-6 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-40 cursor-pointer transition-colors w-full sm:w-auto"
                  >
                    <span>{submitting ? "Проверяем..." : "Далее"}</span>
                    <IconArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
