"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  IconAudio,
  IconMic,
  IconMicOff,
  IconPlay,
  IconSend,
  IconStop,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { RetroWindow } from "@/components/RetroWindow";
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

  const [messages, setMessages] = useState<DialogueMsg[]>([]);
  const [input, setInput] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [recordingStt, setRecordingStt] = useState(false);
  const [sending, setSending] = useState(false);
  const stopSttRef = useRef<(() => void) | null>(null);

  const [shadowIdx, setShadowIdx] = useState(0);
  const [shadowRate, setShadowRate] = useState(1.0);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [voiceSupported, setVoiceSupported] = useState(false);

  useEffect(() => {
    setVoiceSupported(isSpeechRecognitionSupported());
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
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#171717] pb-5">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
              {language === "ES" ? "Испанский" : "Английский"} · устная практика
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
              Разговор и <span className="italic">shadowing</span>
            </h1>
          </div>
          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto border border-[#171717] bg-white divide-x divide-[#171717] shrink-0">
            <button
              type="button"
              onClick={() => setMode("dialogue")}
              className={`inline-flex items-center justify-center h-9 px-4 font-mono-tech text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                mode === "dialogue"
                  ? "bg-[#1937E8] text-[#F1EFE9] font-semibold"
                  : "text-[#171717] hover:bg-[#F1EFE9]"
              }`}
            >
              Диалог с ИИ
            </button>
            <button
              type="button"
              onClick={() => setMode("shadowing")}
              className={`inline-flex items-center justify-center h-9 px-4 font-mono-tech text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                mode === "shadowing"
                  ? "bg-[#E5EB3C] text-[#171717] font-semibold"
                  : "text-[#171717] hover:bg-[#F1EFE9]"
              }`}
            >
              Shadowing
            </button>
          </div>
        </div>

        {/* Scenario Selector */}
        <div className="flex flex-wrap gap-1.5">
          {scenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => selectScenario(sc)}
              className={`px-3 py-1.5 border border-[#171717] font-mono-tech text-[11px] text-left break-words transition-colors cursor-pointer ${
                selected?.id === sc.id
                  ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                  : "bg-white text-[#171717] hover:bg-[#E5EB3C]/40"
              }`}
            >
              {sc.title} · {sc.level}
            </button>
          ))}
        </div>

        {mode === "dialogue" ? (
          <RetroWindow
            title={`DIALOGUE_SESSION // ${selected?.title || "READY"}`}
            tag="LIVE"
            accent="cobalt"
          >
            <div className="bg-white flex flex-col">
              <div className="p-5 sm:p-6 space-y-4 max-h-[55vh] overflow-y-auto">
                {messages.map((m, idx) => (
                  <div key={idx} className="space-y-2.5">
                    <div
                      className={`flex ${
                        m.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] sm:max-w-[85%] min-w-0 break-words border border-[#171717] px-3.5 py-2.5 text-sm leading-relaxed ${
                          m.role === "user"
                            ? "bg-[#1937E8] text-[#F1EFE9]"
                            : "bg-[#F1EFE9] text-[#171717]"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span>{m.text}</span>
                          {m.role === "assistant" && (
                            <button
                              type="button"
                              onClick={() => speakText(m.text, language, 0.95)}
                              className="p-1 border border-[#171717] bg-white text-[#171717] hover:bg-[#E5EB3C] shrink-0 cursor-pointer"
                              title="Озвучить"
                            >
                              <IconAudio size={14} />
                            </button>
                          )}
                        </div>
                        {m.translationRu && (
                          <div className="text-xs text-[#52504B] mt-2 pt-2 border-t border-[#171717]/15">
                            {m.translationRu}
                          </div>
                        )}
                      </div>
                    </div>

                    {m.feedbackRu && (
                      <div className="border-l-4 border-[#1937E8] bg-[#E5EB3C]/25 p-3.5 text-xs text-[#171717] space-y-1.5">
                        <div className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold text-[#1937E8]">
                          РАЗБОР РЕПЛИКИ
                        </div>
                        <p>{m.feedbackRu}</p>
                        {m.naturalAlternative && (
                          <p>
                            Естественнее:{" "}
                            <strong className="font-semibold text-[#1937E8]">
                              {m.naturalAlternative}
                            </strong>
                          </p>
                        )}
                        {m.errors && m.errors.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {m.errors.map((e, ei) => (
                              <li key={ei}>
                                <span className="line-through text-[#80254A]">
                                  {e.userFragment}
                                </span>{" "}
                                →{" "}
                                <strong className="text-[#1937E8]">
                                  {e.correction}
                                </strong>{" "}
                                — {e.explanationRu}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="border-t border-[#171717] p-3 sm:p-4 bg-[#F1EFE9] space-y-2.5">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  {voiceSupported && (
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`inline-flex items-center justify-center size-11 sm:size-10 border border-[#171717] shrink-0 cursor-pointer ${
                        recordingStt
                          ? "bg-[#80254A] text-[#F1EFE9]"
                          : "bg-[#E5EB3C] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                      }`}
                      title="Голосовой ввод"
                      aria-label="Голосовой ввод"
                    >
                      {recordingStt ? (
                        <IconMicOff size={15} />
                      ) : (
                        <IconMic size={15} />
                      )}
                    </button>
                  )}
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") sendTurn();
                    }}
                    placeholder="Ваша реплика…"
                    className="flex-1 min-w-0 w-full border border-[#171717] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
                  />
                  <button
                    type="button"
                    disabled={!input.trim() || sending}
                    onClick={sendTurn}
                    aria-label="Отправить"
                    className="min-w-11 inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <IconSend size={14} />
                    <span className="hidden sm:inline">
                      {sending ? "..." : "Отправить"}
                    </span>
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-[#52504B]">
                  <span className="min-w-0">
                    Разбираем грамматику и лексику без фейковой оценки акцента.
                  </span>
                  {messages.length >= 3 && (
                    <button
                      type="button"
                      onClick={saveDialogueSession}
                      className="font-mono-tech text-[11px] uppercase tracking-wider text-[#1937E8] font-semibold hover:underline cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      Сохранить диалог
                    </button>
                  )}
                </div>
              </div>
            </div>
          </RetroWindow>
        ) : (
          <RetroWindow
            title={`SHADOWING_DECK // ${shadowIdx + 1} OF ${selected?.shadowingPhrases.length || 1}`}
            tag="A/B AUDIO"
            accent="acid"
          >
            <div className="p-6 sm:p-8 bg-white space-y-6">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-xs uppercase tracking-widest text-[#52504B]">
                  СКОРОСТЬ ЭТАЛОНА
                </span>
                <div className="flex items-center border border-[#171717]">
                  {[0.8, 1.0, 1.15].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setShadowRate(r)}
                      className={`px-2.5 py-1 font-mono-tech text-xs cursor-pointer ${
                        shadowRate === r
                          ? "bg-[#171717] text-[#E5EB3C] font-semibold"
                          : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-l-4 border-[#1937E8] bg-[#F1EFE9]/60 p-5 text-xl font-medium text-[#171717] leading-relaxed">
                {currentShadowPhrase}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => speakText(currentShadowPhrase, language, shadowRate)}
                  className="inline-flex items-center justify-center gap-2 h-10 px-5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer whitespace-nowrap"
                >
                  <IconPlay size={13} />
                  <span>1. Слушать эталон</span>
                </button>

                <button
                  type="button"
                  onClick={toggleShadowRecord}
                  className={`inline-flex items-center justify-center gap-2 h-10 px-5 border border-[#171717] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                    recordingAudio
                      ? "bg-[#80254A] text-[#F1EFE9]"
                      : "bg-[#E5EB3C] text-[#171717] hover:bg-white"
                  }`}
                >
                  {recordingAudio ? (
                    <>
                      <IconStop size={13} /> <span>Остановить запись</span>
                    </>
                  ) : (
                    <>
                      <IconMic size={13} /> <span>2. Записать голос</span>
                    </>
                  )}
                </button>
              </div>

              {recordedUrl && (
                <div className="border border-[#171717] bg-[#E5EB3C]/30 p-4 space-y-2">
                  <div className="font-mono-tech text-[11px] uppercase tracking-wider font-semibold text-[#171717]">
                    3. Сравните ритм и интонацию с эталоном:
                  </div>
                  <audio controls src={recordedUrl} className="w-full h-9" />
                </div>
              )}

              <div className="flex justify-between pt-4 border-t border-[#171717]/15 font-mono-tech text-xs uppercase tracking-wider">
                <button
                  type="button"
                  disabled={shadowIdx === 0}
                  onClick={() => {
                    setShadowIdx((i) => Math.max(0, i - 1));
                    setRecordedUrl(null);
                  }}
                  className="text-[#52504B] hover:text-[#171717] disabled:opacity-30 cursor-pointer"
                >
                  ← Предыдущая
                </button>
                <button
                  type="button"
                  disabled={!selected || shadowIdx + 1 >= selected.shadowingPhrases.length}
                  onClick={() => {
                    setShadowIdx((i) => i + 1);
                    setRecordedUrl(null);
                  }}
                  className="text-[#1937E8] font-semibold disabled:opacity-30 cursor-pointer"
                >
                  Следующая →
                </button>
              </div>
            </div>
          </RetroWindow>
        )}
      </div>
    </AppShell>
  );
}
