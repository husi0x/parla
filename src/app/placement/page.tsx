"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Mic, MicOff, Volume2, ArrowRight, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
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
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Адаптивная диагностика ({language === "ES" ? "Español" : "English"})
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Раздельная оценка 6 навыков: Grammar, Vocabulary, Reading, Listening, Writing и Speaking.
            </p>
          </div>
          {result && (
            <button
              onClick={() => loadPlacement(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Пройти заново
            </button>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            Подготавливаем диагностику...
          </div>
        ) : result ? (
          <div className="space-y-6">
            <div className="bg-white border border-stone-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-500">
                    Рекомендуемый стартовый уровень
                  </div>
                  <div className="text-2xl font-bold text-slate-900">
                    CEFR {result.overallCefr}
                  </div>
                </div>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{result.summaryRu}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.skills.map((s) => (
                <div
                  key={s.skill}
                  className="bg-white border border-stone-200 rounded-xl p-4"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-slate-900">
                      {SKILL_LABELS[s.skill] || s.skill}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        s.status === "ASSESSED"
                          ? "bg-slate-900 text-white"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {s.status === "ASSESSED" ? s.cefrLevel : "Не оценён"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">{s.notes}</p>
                </div>
              ))}
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white py-3 text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Перейти к персональному плану обучения
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : question ? (
          <div className="space-y-4">
            {/* Progress Bar */}
            <div>
              <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                <span>
                  Блок: <strong className="text-slate-800">{SKILL_LABELS[question.skill] || question.skill}</strong>
                </span>
                <span>
                  Шаг {step} из {totalSteps}
                </span>
              </div>
              <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-900 transition-all duration-300"
                  style={{ width: `${Math.min(100, (step / totalSteps) * 100)}%` }}
                />
              </div>
            </div>

            {lastFeedback && (
              <div className="text-xs text-slate-600 bg-stone-100 border border-stone-200 rounded-xl px-4 py-2.5">
                Предыдущий шаг: {lastFeedback}
              </div>
            )}

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-slate-700">
                  {SKILL_LABELS[question.skill]} · уровень вопроса {question.level}
                </span>
              </div>

              <p className="text-sm text-slate-500">{question.instructionRu}</p>

              {question.contextText && (
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 text-sm text-slate-800 leading-relaxed">
                  {question.contextText}
                </div>
              )}

              {question.audioText && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakText(question.audioText!, language, 1.0)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    Прослушать (1.0x)
                  </button>
                  <button
                    type="button"
                    onClick={() => speakText(question.audioText!, language, 0.8)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-slate-700 text-sm hover:bg-stone-50 cursor-pointer"
                  >
                    Медленнее (0.8x)
                  </button>
                </div>
              )}

              <h2 className="text-lg font-medium text-slate-900 leading-snug">
                {question.prompt}
              </h2>

              {/* Options MCQ */}
              {question.options && question.options.length > 0 ? (
                <div className="space-y-2.5">
                  {question.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAnswer(opt)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors cursor-pointer ${
                        answer === opt
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-stone-200 bg-white text-slate-800 hover:border-slate-400"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : question.skill === "SPEAKING" ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleVoiceRecording}
                      disabled={!isSpeechRecognitionSupported()}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                        isRecording
                          ? "bg-red-600 text-white"
                          : "bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <MicOff className="w-4 h-4" /> Остановить запись
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" /> Ответить голосом
                        </>
                      )}
                    </button>
                    {!isSpeechRecognitionSupported() && (
                      <span className="text-xs text-amber-700">
                        Ваш браузер не поддерживает Web Speech API — пропустите шаг, чтобы не искажать оценку Speaking.
                      </span>
                    )}
                  </div>

                  {voiceError && (
                    <p className="text-xs text-red-600">{voiceError}</p>
                  )}

                  {answer && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-sm text-emerald-950">
                      <div className="text-xs font-medium text-emerald-700 mb-1">
                        Распознанная речь (голос):
                      </div>
                      {answer}
                    </div>
                  )}

                  <p className="text-xs text-slate-500">
                    Принцип LINGO 2.0: мы не оцениваем разговорную речь по письменному вводу. Если микрофон сейчас недоступен, нажмите «Пропустить блок Speaking».
                  </p>
                </div>
              ) : (
                <textarea
                  rows={4}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Напишите ваш ответ здесь..."
                  className="w-full rounded-xl border border-stone-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitAnswer(true)}
                  className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {question.skill === "SPEAKING"
                    ? "Пропустить блок Speaking"
                    : "Не знаю / пропустить"}
                </button>
                <button
                  type="button"
                  disabled={
                    submitting ||
                    (question.skill === "SPEAKING" ? !usedVoice || !answer.trim() : !answer.trim())
                  }
                  onClick={() => submitAnswer(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? "Проверяем..." : "Далее"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
