"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Play, Send, Square, Volume2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  isSpeechRecognitionSupported,
  speakText,
  startVoiceRecognition,
  stopSpeaking,
} from "@/lib/speech-client";

interface Scenario {
  id: string;
  title: string;
  level: string;
  partnerRole: string;
  openingLine: string;
  shadowingPhrases: string[];
}

interface DialogueMsg {
  role: "assistant" | "user";
  text: string;
  translationRu?: string;
  feedbackRu?: string;
  naturalAlternative?: string;
  errors?: Array<{ userFragment: string; correction: string; explanationRu: string }>;
}

export default function SpeakingPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selected, setSelected] = useState<Scenario | null>(null);
  const [mode, setMode] = useState<"dialogue" | "shadowing">("dialogue");

  // Dialogue state
  const [messages, setMessages] = useState<DialogueMsg[]>([]);
  const [input, setInput] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [recordingStt, setRecordingStt] = useState(false);
  const [sending, setSending] = useState(false);
  const stopSttRef = useRef<(() => void) | null>(null);

  // Shadowing MediaRecorder state
  const [shadowIdx, setShadowIdx] = useState(0);
  const [shadowRate, setShadowRate] = useState(1.0);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    fetch("/api/speaking")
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
          setScenarios(d.scenarios || []);
          if (d.scenarios?.[0]) {
            selectScenario(d.scenarios[0]);
          }
        }
      });

    return () => {
      stopSpeaking();
      stopSttRef.current?.();
    };
  }, [router]);

  function selectScenario(sc: Scenario) {
    setSelected(sc);
    setMessages([{ role: "assistant", text: sc.openingLine }]);
    setShadowIdx(0);
    setRecordedUrl(null);
  }

  function toggleVoiceInput() {
    if (recordingStt) {
      stopSttRef.current?.();
      setRecordingStt(false);
      return;
    }
    const stopFn = startVoiceRecognition({
      language,
      onTranscript: (text) => {
        setInput(text);
        setUsedVoice(true);
      },
      onEnd: () => setRecordingStt(false),
    });
    if (stopFn) {
      stopSttRef.current = stopFn;
      setRecordingStt(true);
    }
  }

  async function sendTurn() {
    if (!input.trim() || !selected || sending) return;
    setSending(true);
    stopSttRef.current?.();
    setRecordingStt(false);

    const userText = input.trim();
    const nextHistory = [...messages, { role: "user" as const, text: userText }];
    setMessages(nextHistory);
    setInput("");

    try {
      const res = await fetch("/api/speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dialogue_turn",
          scenarioTitle: selected.title,
          partnerRole: selected.partnerRole,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          userText,
          usedVoice,
        }),
      });
      const data = await res.json();
      const turn = data.turn;
      if (turn) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: turn.reply,
            translationRu: turn.replyTranslationRu,
            feedbackRu: turn.feedbackRu,
            naturalAlternative: turn.naturalAlternative,
            errors: turn.errors,
          },
        ]);
        speakText(turn.reply, language, 0.95);
      }
      setUsedVoice(false);
    } finally {
      setSending(false);
    }
  }

  async function saveDialogueSession() {
    if (!selected || messages.length < 2) return;
    await fetch("/api/speaking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_session",
        mode: "DIALOGUE",
        scenarioTitle: selected.title,
        transcript: messages,
        durationSec: messages.length * 25,
      }),
    });
    alert("Сессия диалога сохранена в историю.");
  }

  async function toggleShadowRecord() {
    if (recordingAudio) {
      mediaRecRef.current?.stop();
      setRecordingAudio(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordingAudio(true);
    } catch {
      alert("Не удалось получить доступ к микрофону.");
    }
  }

  const currentShadowPhrase = selected?.shadowingPhrases[shadowIdx] ?? "";

  return (
    <AppShell language={language}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Разговорный тренажёр ({language === "ES" ? "Español" : "English"})
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Живые диалоги с ИИ и режим shadowing с записью собственного голоса для честного A/B сравнения.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 self-start">
            <button
              type="button"
              onClick={() => setMode("dialogue")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                mode === "dialogue" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Диалог с ИИ
            </button>
            <button
              type="button"
              onClick={() => setMode("shadowing")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                mode === "shadowing" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Shadowing
            </button>
          </div>
        </div>

        {/* Scenario Selector */}
        <div className="flex flex-wrap gap-2">
          {scenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => selectScenario(sc)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                selected?.id === sc.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-stone-200 bg-white text-slate-700 hover:border-slate-400"
              }`}
            >
              {sc.title} · {sc.level}
            </button>
          ))}
        </div>

        {mode === "dialogue" ? (
          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto">
              {messages.map((m, idx) => (
                <div key={idx} className="space-y-2">
                  <div
                    className={`flex ${
                      m.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-slate-900 text-white"
                          : "bg-stone-100 text-slate-900"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span>{m.text}</span>
                        {m.role === "assistant" && (
                          <button
                            type="button"
                            onClick={() => speakText(m.text, language, 0.95)}
                            className="text-slate-500 hover:text-slate-900 shrink-0 mt-0.5 cursor-pointer"
                            title="Озвучить"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {m.translationRu && (
                        <div className="text-xs text-slate-500 mt-1.5 pt-1.5 border-t border-stone-200">
                          {m.translationRu}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Coaching feedback for previous user turn */}
                  {m.feedbackRu && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-950 space-y-1.5">
                      <div className="font-semibold">Разбор вашей реплики:</div>
                      <p>{m.feedbackRu}</p>
                      {m.naturalAlternative && (
                        <p>
                          Естественнее сказать:{" "}
                          <strong className="font-semibold">{m.naturalAlternative}</strong>
                        </p>
                      )}
                      {m.errors && m.errors.length > 0 && (
                        <ul className="space-y-1 pt-1">
                          {m.errors.map((e, ei) => (
                            <li key={ei}>
                              <span className="line-through text-red-600">{e.userFragment}</span>{" "}
                              → <strong className="text-emerald-800">{e.correction}</strong> —{" "}
                              {e.explanationRu}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-stone-200 p-4 bg-stone-50/50 space-y-2.5">
              <div className="flex items-center gap-2">
                {isSpeechRecognitionSupported() && (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`inline-flex items-center justify-center h-10 w-10 rounded-xl shrink-0 cursor-pointer ${
                      recordingStt
                        ? "bg-red-600 text-white"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                    title="Голосовой ввод"
                  >
                    {recordingStt ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                )}
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendTurn();
                  }}
                  placeholder="Нажмите микрофон и говорите (или напишите реплику)..."
                  className="flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <button
                  type="button"
                  disabled={!input.trim() || sending}
                  onClick={sendTurn}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {sending ? "..." : "Отправить"}
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  ИИ разбирает грамматику, лексику и естественность формулировок (без фейковой оценки акцента по тексту).
                </span>
                {messages.length >= 3 && (
                  <button
                    type="button"
                    onClick={saveDialogueSession}
                    className="text-slate-800 font-medium hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Сохранить диалог
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Режим Shadowing · Фраза {shadowIdx + 1} из{" "}
                {selected?.shadowingPhrases.length || 1}
              </span>
              <div className="flex items-center gap-1.5">
                {[0.8, 1.0, 1.15].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setShadowRate(r)}
                    className={`px-2 py-1 rounded-md text-xs cursor-pointer ${
                      shadowRate === r
                        ? "bg-slate-900 text-white"
                        : "bg-stone-100 text-slate-600"
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-5 text-lg font-medium text-slate-900 leading-relaxed">
              {currentShadowPhrase}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => speakText(currentShadowPhrase, language, shadowRate)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                1. Слушать эталон
              </button>

              <button
                type="button"
                onClick={toggleShadowRecord}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                  recordingAudio
                    ? "bg-red-600 text-white"
                    : "border border-stone-300 bg-white text-slate-800 hover:bg-stone-50"
                }`}
              >
                {recordingAudio ? (
                  <>
                    <Square className="w-4 h-4" /> Остановить запись
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" /> 2. Записать свой голос
                  </>
                )}
              </button>
            </div>

            {recordedUrl && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
                <div className="text-xs font-medium text-emerald-900">
                  3. Прослушайте свою запись и сравните ритм и интонацию с эталоном:
                </div>
                <audio controls src={recordedUrl} className="w-full h-9" />
              </div>
            )}

            <div className="flex justify-between pt-2 border-t border-stone-100">
              <button
                type="button"
                disabled={shadowIdx === 0}
                onClick={() => {
                  setShadowIdx((i) => Math.max(0, i - 1));
                  setRecordedUrl(null);
                }}
                className="text-xs font-medium text-slate-600 disabled:opacity-30 cursor-pointer"
              >
                ← Предыдущая фраза
              </button>
              <button
                type="button"
                disabled={!selected || shadowIdx + 1 >= selected.shadowingPhrases.length}
                onClick={() => {
                  setShadowIdx((i) => i + 1);
                  setRecordedUrl(null);
                }}
                className="text-xs font-medium text-slate-900 disabled:opacity-30 cursor-pointer"
              >
                Следующая фраза →
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
