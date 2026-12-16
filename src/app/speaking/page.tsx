"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconAudio,
  IconCheck,
  IconClose,
  IconMic,
  IconMicOff,
  IconPlay,
  IconProgress,
  IconRefresh,
  IconSend,
  IconStop,
} from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import { RetroWindow } from "@/components/RetroWindow";
import { ClickableText } from "@/components/ClickableText";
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

interface DialogueSummaryReport {
  stats: {
    turnCount: number;
    totalWords: number;
    avgWordsPerTurn: number;
    uniqueWords: number;
    uniqueWordRatio: number;
  };
  summaryRu: string;
  strengthsRu: string[];
  overusedWords: Array<{
    basic: string;
    upgrades: string[];
    example: string;
  }>;
  topUpgrades: Array<{
    original: string;
    naturalB2C1: string;
    whyRu: string;
  }>;
}

interface PatternDrillItem {
  id: string;
  promptRu: string;
  hintWords: string[];
  modelAnswer: string;
  literalNoteRu: string;
}

interface PatternDrillSet {
  patternTitle: string;
  patternFormula: string;
  explanationRu: string;
  drills: PatternDrillItem[];
}

interface PatternCheckResult {
  isNatural: boolean;
  correctedVersion: string;
  feedbackRu: string;
}

const PATTERN_PRESETS: Record<"EN" | "ES", Array<{ label: string; value: string }>> = {
  EN: [
    { label: "Подобрать под мой уровень", value: "" },
    { label: "Вежливые вопросы (I was wondering if...)", value: "Polite indirect questions (I was wondering if / Do you happen to know)" },
    { label: "Смягчение мнения (I tend to / What stands out)", value: "Hedging opinions and nuance (I tend to / What stands out to me is)" },
    { label: "Прошлое и сожаления (should have / I wish)", value: "Past regrets and hypotheticals (I should have / I wish I had)" },
    { label: "Привычки (used to / getting used to)", value: "Habits and adaptation (used to / be getting used to)" },
    { label: "Рабочие созвоны и уточнения", value: "Workplace syncs and clarifying next steps" },
  ],
  ES: [
    { label: "Подобрать под мой уровень", value: "" },
    { label: "Вежливые просьбы (Me gustaría / ¿Podrías...)", value: "Polite requests and wishes (Me gustaría / ¿Podrías + infinitivo)" },
    { label: "Рассказ о прошлом (Indefinido vs Imperfecto)", value: "Storytelling in the past (Indefinido vs Imperfecto)" },
    { label: "Мнение и аргументы (Lo que más me llama la atención)", value: "Expressing nuanced opinions (Lo que más me llama la atención / A fin de cuentas)" },
    { label: "Условия и планы (Si pudiera / En cuanto)", value: "Hypotheticals and future plans (Si pudiera / En cuanto + subjuntivo)" },
    { label: "Повседневное общение в городе", value: "Everyday city conversations (café, plans, asking locals)" },
  ],
};

export default function SpeakingPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [cefr, setCefr] = useState<string>("B1");
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selected, setSelected] = useState<Scenario | null>(null);
  const [mode, setMode] = useState<"dialogue" | "patterns" | "shadowing">("dialogue");

  // Dialogue state
  const [messages, setMessages] = useState<DialogueMsg[]>([]);
  const [input, setInput] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [recordingStt, setRecordingStt] = useState(false);
  const [sending, setSending] = useState(false);
  const [activatedVocab, setActivatedVocab] = useState<string[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [dialogueSummary, setDialogueSummary] = useState<DialogueSummaryReport | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const stopSttRef = useRef<(() => void) | null>(null);

  // Pattern Drills state
  const [patternFocus, setPatternFocus] = useState("");
  const [patternTopic, setPatternTopic] = useState("");
  const [patternLoading, setPatternLoading] = useState(false);
  const [drillSet, setDrillSet] = useState<PatternDrillSet | null>(null);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillInput, setDrillInput] = useState("");
  const [drillUsedVoice, setDrillUsedVoice] = useState(false);
  const [patternRecordingStt, setPatternRecordingStt] = useState(false);
  const [drillChecking, setDrillChecking] = useState(false);
  const [drillRevealed, setDrillRevealed] = useState(false);
  const [drillResult, setDrillResult] = useState<PatternCheckResult | null>(null);
  const [drillCompleted, setDrillCompleted] = useState(false);
  const [drillNaturalCount, setDrillNaturalCount] = useState(0);
  const [patternActivatedVocab, setPatternActivatedVocab] = useState<string[]>([]);
  const stopPatternSttRef = useRef<(() => void) | null>(null);

  // Shadowing state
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
          if (d.cefr) setCefr(d.cefr);
          setScenarios(d.scenarios || []);
          if (d.scenarios?.[0]) {
            selectScenario(d.scenarios[0]);
          }
        }
      });

    return () => {
      stopSpeaking();
      stopSttRef.current?.();
      stopPatternSttRef.current?.();
    };
  }, [router]);

  function switchMode(nextMode: "dialogue" | "patterns" | "shadowing") {
    stopSpeaking();
    stopSttRef.current?.();
    stopPatternSttRef.current?.();
    setRecordingStt(false);
    setPatternRecordingStt(false);
    setMode(nextMode);
  }

  function selectScenario(sc: Scenario) {
    stopSpeaking();
    setSelected(sc);
    setMessages([{ role: "assistant", text: sc.openingLine }]);
    setShadowIdx(0);
    setRecordedUrl(null);
    setActivatedVocab([]);
    setDialogueSummary(null);
    setSummaryError(null);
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
      if (Array.isArray(data.activatedVocab) && data.activatedVocab.length > 0) {
        setActivatedVocab(data.activatedVocab);
      }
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
        speakText(turn.reply, language);
      }
      setUsedVoice(false);
    } finally {
      setSending(false);
    }
  }

  async function requestDialogueSummary() {
    if (!selected || summaryLoading) return;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await fetch("/api/speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dialogue_summary",
          scenarioTitle: selected.title,
          history: messages.map((m) => ({ role: m.role, content: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSummaryError(data.error || "Не удалось построить отчёт.");
        return;
      }
      setDialogueSummary(data);
    } catch {
      setSummaryError("Ошибка сети при формировании отчёта.");
    } finally {
      setSummaryLoading(false);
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
        feedback: dialogueSummary ?? undefined,
        durationSec: messages.length * 25,
      }),
    });
    alert("Сессия диалога сохранена в историю.");
  }

  // Pattern Drills actions
  async function generatePatternDrills(customFocus?: string) {
    if (patternLoading) return;
    stopSpeaking();
    stopPatternSttRef.current?.();
    setPatternRecordingStt(false);
    setPatternLoading(true);
    setPatternActivatedVocab([]);

    const focusToUse = customFocus !== undefined ? customFocus : patternFocus;
    try {
      const res = await fetch("/api/speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pattern_drill_generate",
          patternFocus: focusToUse.trim() || undefined,
          topic: patternTopic.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.drills?.length) {
        setDrillSet(data);
        setDrillIdx(0);
        setDrillInput("");
        setDrillUsedVoice(false);
        setDrillRevealed(false);
        setDrillResult(null);
        setDrillCompleted(false);
        setDrillNaturalCount(0);
      }
    } finally {
      setPatternLoading(false);
    }
  }

  function togglePatternVoiceInput() {
    if (patternRecordingStt) {
      stopPatternSttRef.current?.();
      setPatternRecordingStt(false);
      return;
    }
    stopSpeaking();
    const stopFn = startVoiceRecognition({
      language,
      onTranscript: (text) => {
        setDrillInput(text);
        setDrillUsedVoice(true);
      },
      onEnd: () => setPatternRecordingStt(false),
    });
    if (stopFn) {
      stopPatternSttRef.current = stopFn;
      setPatternRecordingStt(true);
    }
  }

  async function checkPatternAnswer() {
    if (!drillSet || !drillInput.trim() || drillChecking) return;
    const current = drillSet.drills[drillIdx];
    if (!current) return;

    stopPatternSttRef.current?.();
    setPatternRecordingStt(false);
    setDrillChecking(true);

    try {
      const res = await fetch("/api/speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pattern_drill_check",
          promptRu: current.promptRu,
          modelAnswer: current.modelAnswer,
          userTranscript: drillInput.trim(),
          usedVoice: drillUsedVoice,
          drillIndex: drillIdx,
          totalDrills: drillSet.drills.length,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDrillResult({
          isNatural: Boolean(data.isNatural),
          correctedVersion: data.correctedVersion || current.modelAnswer,
          feedbackRu: data.feedbackRu || "",
        });
        if (data.isNatural) {
          setDrillNaturalCount((c) => c + 1);
        }
        if (Array.isArray(data.activatedVocab) && data.activatedVocab.length > 0) {
          setPatternActivatedVocab(data.activatedVocab);
        }
        setDrillRevealed(true);
        speakText(current.modelAnswer, language);
      }
    } finally {
      setDrillChecking(false);
    }
  }

  function revealPatternAnswer() {
    if (!drillSet) return;
    const current = drillSet.drills[drillIdx];
    if (!current) return;
    stopPatternSttRef.current?.();
    setPatternRecordingStt(false);
    setDrillRevealed(true);
    speakText(current.modelAnswer, language);
  }

  function nextPatternDrill() {
    if (!drillSet) return;
    stopSpeaking();
    stopPatternSttRef.current?.();
    setPatternRecordingStt(false);
    setPatternActivatedVocab([]);

    if (drillIdx + 1 >= drillSet.drills.length) {
      setDrillCompleted(true);
      return;
    }

    setDrillIdx((i) => i + 1);
    setDrillInput("");
    setDrillUsedVoice(false);
    setDrillRevealed(false);
    setDrillResult(null);
  }

  function restartCurrentDrillSet() {
    stopSpeaking();
    setDrillIdx(0);
    setDrillInput("");
    setDrillUsedVoice(false);
    setDrillRevealed(false);
    setDrillResult(null);
    setDrillCompleted(false);
    setDrillNaturalCount(0);
    setPatternActivatedVocab([]);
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
  const userTurnsCount = messages.filter((m) => m.role === "user").length;
  const currentDrill = drillSet?.drills[drillIdx] ?? null;
  const presets = PATTERN_PRESETS[language];

  return (
    <AppShell language={language}>
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#171717] pb-5">
          <div className="min-w-0">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
              {language === "ES" ? "Испанский" : "Английский"} · {cefr} · устная практика
            </div>
            <h1 className="section-title mt-1.5">
              Разговор
            </h1>
          </div>
          <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto border border-[#171717] bg-white divide-x divide-[#171717] shrink-0">
            <button
              type="button"
              onClick={() => switchMode("dialogue")}
              className={`inline-flex items-center justify-center h-9 px-2.5 sm:px-4 font-mono-tech text-[11px] sm:text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                mode === "dialogue"
                  ? "bg-[#1937E8] text-[#F1EFE9] font-semibold"
                  : "text-[#171717] hover:bg-[#F1EFE9]"
              }`}
            >
              Диалог
            </button>
            <button
              type="button"
              onClick={() => switchMode("patterns")}
              className={`inline-flex items-center justify-center h-9 px-2.5 sm:px-4 font-mono-tech text-[11px] sm:text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                mode === "patterns"
                  ? "bg-[#E7A8C6] text-[#171717] font-semibold"
                  : "text-[#171717] hover:bg-[#F1EFE9]"
              }`}
            >
              Паттерны
            </button>
            <button
              type="button"
              onClick={() => switchMode("shadowing")}
              className={`inline-flex items-center justify-center h-9 px-2.5 sm:px-4 font-mono-tech text-[11px] sm:text-xs leading-none uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                mode === "shadowing"
                  ? "bg-[#E5EB3C] text-[#171717] font-semibold"
                  : "text-[#171717] hover:bg-[#F1EFE9]"
              }`}
            >
              Shadowing
            </button>
          </div>
        </div>

        {/* Scenario Selector (for Dialogue & Shadowing) */}
        {mode !== "patterns" && (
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
        )}

        {mode === "dialogue" ? (
          <div className="space-y-5 min-w-0">
            {activatedVocab.length > 0 && (
              <div className="flex items-center justify-between gap-2 border border-[#171717] bg-[#E5EB3C]/45 px-3.5 py-2 text-xs text-[#171717] min-w-0">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <IconCheck size={14} className="text-[#1937E8] shrink-0" />
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider font-semibold text-[#1937E8]">
                    Активировано из словаря:
                  </span>
                  <span className="font-medium break-words">
                    {activatedVocab.join(", ")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivatedVocab([])}
                  aria-label="Скрыть уведомление"
                  className="p-0.5 hover:bg-white border border-transparent hover:border-[#171717] cursor-pointer shrink-0"
                >
                  <IconClose size={13} />
                </button>
              </div>
            )}

            <RetroWindow
              title={`DIALOGUE_SESSION // ${selected?.title || "READY"}`}
              tag="LIVE"
              accent="cobalt"
            >
              <div className="bg-white flex flex-col">
                <div className="p-4 sm:p-6 space-y-4 max-h-[55vh] overflow-y-auto">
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
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="min-w-0 break-words">
                              {m.role === "assistant" ? (
                                <ClickableText text={m.text} language={language} />
                              ) : (
                                m.text
                              )}
                            </span>
                            {m.role === "assistant" && (
                              <button
                                type="button"
                                onClick={() => speakText(m.text, language)}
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
                        <div className="border-l-4 border-[#1937E8] bg-[#E5EB3C]/25 p-3.5 text-xs text-[#171717] space-y-1.5 min-w-0 break-words">
                          <div className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold text-[#1937E8]">
                            РАЗБОР РЕПЛИКИ
                          </div>
                          <p>{m.feedbackRu}</p>
                          {m.naturalAlternative && (
                            <p>
                              Естественнее:{" "}
                              <strong className="font-semibold text-[#1937E8]">
                                <ClickableText
                                  text={m.naturalAlternative}
                                  language={language}
                                />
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
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#52504B]">
                    <span className="min-w-0">
                      Кликните на любое слово в реплике ИИ, чтобы перевести и сохранить в словарь. Разбираем грамматику и лексику без фейковой оценки акцента.
                    </span>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {userTurnsCount >= 2 && (
                        <button
                          type="button"
                          disabled={summaryLoading}
                          onClick={requestDialogueSummary}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-[11px] uppercase tracking-wider font-semibold hover:bg-[#1937E8] hover:text-[#F1EFE9] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <IconProgress size={13} />
                          <span>
                            {summaryLoading ? "Анализируем..." : "Разбор речи (B2/C1)"}
                          </span>
                        </button>
                      )}
                      {messages.length >= 3 && (
                        <button
                          type="button"
                          onClick={saveDialogueSession}
                          className="font-mono-tech text-[11px] uppercase tracking-wider text-[#1937E8] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Сохранить диалог
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </RetroWindow>

            {summaryError && (
              <div className="border border-[#80254A] bg-[#E7A8C6]/25 px-4 py-3 text-xs text-[#80254A]">
                {summaryError}
              </div>
            )}

            {dialogueSummary && (
              <RetroWindow
                title="FLUENCY_REPORT // B2–C1 LEXICAL UPGRADE"
                tag={`${dialogueSummary.stats.turnCount} TURNS`}
                accent="acid"
              >
                <div className="p-4 sm:p-6 bg-white space-y-5 min-w-0">
                  {/* Real Metrics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="border border-[#171717] bg-[#F1EFE9] p-3">
                      <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                        Слов в среднем / реплика
                      </div>
                      <div className="font-serif text-2xl text-[#171717] mt-0.5">
                        {dialogueSummary.stats.avgWordsPerTurn}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#52504B]">
                        Всего слов: {dialogueSummary.stats.totalWords}
                      </div>
                    </div>
                    <div className="border border-[#171717] bg-[#F1EFE9] p-3">
                      <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                        Лексическое разнообразие
                      </div>
                      <div className="font-serif text-2xl text-[#1937E8] mt-0.5">
                        {dialogueSummary.stats.uniqueWordRatio}%
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#52504B]">
                        Уникальных: {dialogueSummary.stats.uniqueWords}
                      </div>
                    </div>
                    <div className="border border-[#171717] bg-[#F1EFE9] p-3">
                      <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                        Проанализировано реплик
                      </div>
                      <div className="font-serif text-2xl text-[#80254A] mt-0.5">
                        {dialogueSummary.stats.turnCount}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#52504B]">
                        Только ваша речь
                      </div>
                    </div>
                  </div>

                  {/* Summary & Strengths */}
                  <div className="space-y-2.5">
                    <p className="text-sm text-[#171717] leading-relaxed">
                      {dialogueSummary.summaryRu}
                    </p>
                    {dialogueSummary.strengthsRu.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {dialogueSummary.strengthsRu.map((s, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 border border-[#171717] bg-[#E5EB3C]/35 px-2.5 py-1 text-xs text-[#171717]"
                          >
                            <IconCheck size={12} className="text-[#1937E8] shrink-0" />
                            <span>{s}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Overused basic words */}
                  {dialogueSummary.overusedWords.length > 0 && (
                    <div className="space-y-2.5 pt-3 border-t border-[#171717]/15">
                      <div className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#80254A]">
                        Базовые слова → замены уровня B2/C1
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {dialogueSummary.overusedWords.map((item, idx) => (
                          <div
                            key={idx}
                            className="border border-[#171717] bg-[#F1EFE9]/60 p-3 space-y-2 min-w-0 break-words"
                          >
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="font-mono-tech text-xs px-2 py-0.5 border border-[#80254A] text-[#80254A] bg-white line-through">
                                {item.basic}
                              </span>
                              <span className="font-mono-tech text-xs text-[#52504B]">→</span>
                              {item.upgrades.map((u, ui) => (
                                <span
                                  key={ui}
                                  className="font-mono-tech text-xs px-2 py-0.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-semibold"
                                >
                                  {u}
                                </span>
                              ))}
                            </div>
                            <p className="text-xs text-[#171717] leading-relaxed">
                              <ClickableText text={item.example} language={language} />
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Top Phrase Upgrades */}
                  {dialogueSummary.topUpgrades.length > 0 && (
                    <div className="space-y-2.5 pt-3 border-t border-[#171717]/15">
                      <div className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#1937E8]">
                        Переформулировки ваших фраз
                      </div>
                      <div className="space-y-2.5">
                        {dialogueSummary.topUpgrades.map((up, idx) => (
                          <div
                            key={idx}
                            className="border-l-4 border-[#1937E8] bg-[#F1EFE9]/70 p-3.5 space-y-1.5 min-w-0 break-words"
                          >
                            <div className="text-xs text-[#52504B]">
                              Было:{" "}
                              <span className="line-through text-[#80254A]">
                                {up.original}
                              </span>
                            </div>
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <div className="text-sm font-medium text-[#171717] min-w-0 break-words">
                                <ClickableText
                                  text={up.naturalB2C1}
                                  language={language}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => speakText(up.naturalB2C1, language)}
                                className="p-1 border border-[#171717] bg-white text-[#171717] hover:bg-[#E5EB3C] shrink-0 cursor-pointer"
                                title="Озвучить"
                              >
                                <IconAudio size={13} />
                              </button>
                            </div>
                            <div className="text-xs text-[#52504B]">{up.whyRu}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </RetroWindow>
            )}
          </div>
        ) : mode === "patterns" ? (
          <div className="space-y-5 min-w-0">
            {/* Pattern Focus Selector */}
            <RetroWindow
              title="PATTERN_DRILL_SETUP // HANDS-FREE ORAL TRANSFORMATION"
              tag={cefr}
              accent="paper"
            >
              <div className="p-4 sm:p-5 bg-white space-y-4 min-w-0">
                <div className="text-xs text-[#52504B] leading-relaxed">
                  8 быстрых устных карточек на одну живую конструкцию: видите русскую фразу → произносите вслух на{" "}
                  {language === "ES" ? "испанском" : "английском"} → сразу слышите эталон и получаете точечный разбор.
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPatternFocus(p.value)}
                      className={`px-3 py-1.5 border border-[#171717] font-mono-tech text-[11px] text-left break-words transition-colors cursor-pointer ${
                        patternFocus === p.value
                          ? "bg-[#171717] text-[#E7A8C6] font-semibold"
                          : "bg-white text-[#171717] hover:bg-[#E7A8C6]/30"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    type="text"
                    value={patternTopic}
                    onChange={(e) => setPatternTopic(e.target.value)}
                    placeholder="Опционально: своя тема (например, путешествия, IT-собеседование)…"
                    className="flex-1 min-w-0 w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
                  />
                  <button
                    type="button"
                    disabled={patternLoading}
                    onClick={() => generatePatternDrills()}
                    className="inline-flex items-center justify-center gap-2 h-9 sm:h-auto px-4 py-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <IconRefresh size={13} />
                    <span>
                      {patternLoading
                        ? "Собираем сет..."
                        : drillSet
                        ? "Новый сет (8 фраз)"
                        : "Сгенерировать 8 карточек"}
                    </span>
                  </button>
                </div>
              </div>
            </RetroWindow>

            {/* Active Pattern Drill Session */}
            {drillSet && currentDrill && !drillCompleted && (
              <RetroWindow
                title={`PATTERN_DRILL // ${drillIdx + 1} OF ${drillSet.drills.length}`}
                tag={`${drillIdx + 1} / ${drillSet.drills.length}`}
                accent="pink"
              >
                <div className="p-4 sm:p-6 bg-white space-y-5 min-w-0">
                  {/* Pattern Header & Formula */}
                  <div className="border-b border-[#171717]/15 pb-4 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h2 className="font-serif text-xl sm:text-2xl text-[#171717] leading-tight">
                        {drillSet.patternTitle}
                      </h2>
                      <span className="font-mono-tech text-xs font-semibold px-2.5 py-1 border border-[#171717] bg-[#E5EB3C] text-[#171717] self-start sm:self-auto shrink-0">
                        {drillIdx + 1} / {drillSet.drills.length}
                      </span>
                    </div>
                    <div className="inline-block max-w-full border border-[#171717] bg-[#F1EFE9] px-3 py-1 font-mono-tech text-xs text-[#1937E8] font-semibold break-words">
                      {drillSet.patternFormula}
                    </div>
                    <p className="text-xs text-[#52504B] leading-relaxed">
                      {drillSet.explanationRu}
                    </p>
                    {/* Progress Bar */}
                    <div className="h-2 w-full border border-[#171717] bg-[#F1EFE9] overflow-hidden">
                      <div
                        className="h-full bg-[#1937E8] transition-all duration-300"
                        style={{
                          width: `${Math.round(
                            ((drillIdx + 1) / drillSet.drills.length) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Russian Cue Card */}
                  <div className="border-l-4 border-[#80254A] bg-[#F1EFE9]/75 p-4 sm:p-5 space-y-3 min-w-0">
                    <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#80254A] font-semibold">
                      СКАЖИТЕ ВСЛУХ НА {language === "ES" ? "ИСПАНСКОМ" : "АНГЛИЙСКОМ"}
                    </div>
                    <div className="text-lg sm:text-xl font-medium text-[#171717] leading-snug break-words">
                      {currentDrill.promptRu}
                    </div>
                    {currentDrill.hintWords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
                          Опора:
                        </span>
                        {currentDrill.hintWords.map((hw, i) => (
                          <span
                            key={i}
                            className="font-mono-tech text-[11px] px-2 py-0.5 border border-[#171717]/40 bg-white text-[#171717]"
                          >
                            {hw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Voice & Optional Text Input */}
                  <div className="space-y-3 min-w-0">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0">
                      {voiceSupported && (
                        <button
                          type="button"
                          onClick={togglePatternVoiceInput}
                          className={`inline-flex items-center justify-center gap-2.5 h-12 px-5 border border-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider cursor-pointer shrink-0 ${
                            patternRecordingStt
                              ? "bg-[#80254A] text-[#F1EFE9]"
                              : "bg-[#E5EB3C] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                          }`}
                        >
                          {patternRecordingStt ? (
                            <>
                              <IconMicOff size={16} />
                              <span>Слушаю… (стоп)</span>
                            </>
                          ) : (
                            <>
                              <IconMic size={16} />
                              <span>Говорить</span>
                            </>
                          )}
                        </button>
                      )}
                      <input
                        type="text"
                        value={drillInput}
                        onChange={(e) => {
                          setDrillInput(e.target.value);
                          setDrillUsedVoice(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && drillInput.trim() && !drillChecking) {
                            checkPatternAnswer();
                          }
                        }}
                        placeholder={
                          voiceSupported
                            ? "Или введите ваш вариант текстом…"
                            : "Введите ваш вариант ответа…"
                        }
                        className="flex-1 min-w-0 w-full h-12 border border-[#171717] bg-white px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!drillInput.trim() || drillChecking}
                        onClick={checkPatternAnswer}
                        className="inline-flex items-center justify-center gap-2 h-10 px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-40 cursor-pointer"
                      >
                        <IconCheck size={14} />
                        <span>{drillChecking ? "Проверяем..." : "Проверить ответ"}</span>
                      </button>
                      {!drillRevealed && (
                        <button
                          type="button"
                          onClick={revealPatternAnswer}
                          className="inline-flex items-center justify-center gap-2 h-10 px-4 border border-[#171717] bg-white text-[#171717] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9] cursor-pointer"
                        >
                          <IconPlay size={12} />
                          <span>Показать ответ</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Activated Vocab Pill */}
                  {patternActivatedVocab.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap border border-[#171717] bg-[#E5EB3C]/45 px-3 py-1.5 text-xs text-[#171717]">
                      <IconCheck size={13} className="text-[#1937E8] shrink-0" />
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider font-semibold text-[#1937E8]">
                        Активировано из словаря:
                      </span>
                      <span className="font-medium break-words">
                        {patternActivatedVocab.join(", ")}
                      </span>
                    </div>
                  )}

                  {/* Feedback & Model Answer */}
                  {drillRevealed && (
                    <div className="space-y-3 pt-2 border-t border-[#171717]/15">
                      {drillResult && (
                        <div
                          className={`border-l-4 p-3.5 space-y-2 text-xs min-w-0 break-words ${
                            drillResult.isNatural
                              ? "border-[#1937E8] bg-[#E5EB3C]/25"
                              : "border-[#80254A] bg-[#E7A8C6]/25"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono-tech text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5 border border-[#171717] ${
                                drillResult.isNatural
                                  ? "bg-[#E5EB3C] text-[#171717]"
                                  : "bg-[#80254A] text-[#F1EFE9]"
                              }`}
                            >
                              {drillResult.isNatural ? "Естественно" : "Можно точнее"}
                            </span>
                          </div>
                          <p className="text-[#171717] leading-relaxed">
                            {drillResult.feedbackRu}
                          </p>
                          {drillResult.correctedVersion && (
                            <div className="flex items-start justify-between gap-2 pt-1 min-w-0">
                              <div className="text-sm font-medium text-[#1937E8] min-w-0 break-words">
                                <ClickableText
                                  text={drillResult.correctedVersion}
                                  language={language}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  speakText(drillResult.correctedVersion, language)
                                }
                                className="p-1 border border-[#171717] bg-white text-[#171717] hover:bg-[#E5EB3C] shrink-0 cursor-pointer"
                                title="Озвучить исправленный вариант"
                              >
                                <IconAudio size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="border border-[#171717] bg-[#F1EFE9] p-4 space-y-2 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B] font-semibold">
                            ЭТАЛОННЫЙ ОТВЕТ
                          </span>
                          <button
                            type="button"
                            onClick={() => speakText(currentDrill.modelAnswer, language)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#171717] bg-white text-[#171717] hover:bg-[#E5EB3C] font-mono-tech text-[10px] uppercase tracking-wider cursor-pointer shrink-0"
                          >
                            <IconAudio size={13} />
                            <span>Слушать</span>
                          </button>
                        </div>
                        <div className="text-base sm:text-lg font-medium text-[#171717] leading-relaxed break-words">
                          <ClickableText
                            text={currentDrill.modelAnswer}
                            language={language}
                          />
                        </div>
                        {currentDrill.literalNoteRu && (
                          <div className="text-xs text-[#52504B] pt-1 border-t border-[#171717]/15">
                            {currentDrill.literalNoteRu}
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={nextPatternDrill}
                          className="inline-flex items-center gap-2 h-10 px-5 border border-[#171717] bg-[#171717] text-[#E5EB3C] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer"
                        >
                          <span>
                            {drillIdx + 1 >= drillSet.drills.length
                              ? "Завершить сет"
                              : "Следующая"}
                          </span>
                          <IconArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </RetroWindow>
            )}

            {/* Drill Set Completed */}
            {drillSet && drillCompleted && (
              <RetroWindow
                title="PATTERN_DRILL // SESSION_COMPLETE"
                tag="DONE"
                accent="acid"
              >
                <div className="p-6 sm:p-8 bg-white space-y-5">
                  <div className="space-y-1.5">
                    <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
                      СЕТ ЗАВЕРШЁН · +2 МИН К ПРАКТИКЕ РЕЧИ
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl text-[#171717]">
                      {drillSet.patternTitle}
                    </h2>
                    <p className="text-sm text-[#52504B]">
                      Пройдено карточек: {drillSet.drills.length}. Естественных ответов с проверкой ИИ:{" "}
                      <strong className="text-[#171717]">{drillNaturalCount}</strong>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => generatePatternDrills()}
                      className="inline-flex items-center gap-2 h-10 px-4 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer"
                    >
                      <IconRefresh size={13} />
                      <span>Новый паттерн</span>
                    </button>
                    <button
                      type="button"
                      onClick={restartCurrentDrillSet}
                      className="inline-flex items-center gap-2 h-10 px-4 border border-[#171717] bg-white text-[#171717] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9] cursor-pointer"
                    >
                      <IconArrowLeft size={13} />
                      <span>Повторить этот сет</span>
                    </button>
                  </div>
                </div>
              </RetroWindow>
            )}
          </div>
        ) : (
          <RetroWindow
            title={`SHADOWING_DECK // ${shadowIdx + 1} OF ${selected?.shadowingPhrases.length || 1}`}
            tag="A/B AUDIO"
            accent="acid"
          >
            <div className="p-6 sm:p-8 bg-white space-y-6">
              <div className="flex items-center justify-between gap-2 flex-wrap">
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

              <div className="border-l-4 border-[#1937E8] bg-[#F1EFE9]/60 p-5 text-xl font-medium text-[#171717] leading-relaxed break-words">
                <ClickableText text={currentShadowPhrase} language={language} />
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
