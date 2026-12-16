"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClickableText } from "@/components/ClickableText";
import {
  IconAudio,
  IconCheck,
  IconClose,
  IconMic,
  IconMicOff,
} from "@/components/icons/ParlaIcons";
import type { AnswerEvaluation, ExerciseItem } from "@/lib/ai/schemas";
import {
  isSpeechRecognitionSupported,
  speakText,
  startVoiceRecognition,
  stopSpeaking,
} from "@/lib/speech-client";

interface ExerciseRendererProps {
  exercise: ExerciseItem;
  language: "EN" | "ES";
  onSubmit: (userAnswer: string, usedVoice?: boolean) => Promise<AnswerEvaluation>;
  onNext: () => void;
}

const TYPE_LABELS: Record<ExerciseItem["type"], string> = {
  multiple_choice: "ВЫБОР ОТВЕТА",
  fill_blank: "ПРОПУСК",
  sentence_build: "СБОРКА ФРАЗЫ",
  translation: "ПЕРЕВОД",
  listening: "АУДИРОВАНИЕ",
  reading: "ЧТЕНИЕ",
  writing: "ПИСЬМО",
  speaking: "ГОВОРЕНИЕ",
  dialogue: "ДИАЛОГ",
};

export function ExerciseRenderer({
  exercise,
  language,
  onSubmit,
  onNext,
}: ExerciseRendererProps) {
  const [answer, setAnswer] = useState("");
  const [selectedTokens, setSelectedTokens] = useState<number[]>([]);
  const [usedVoice, setUsedVoice] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [evaluation, setEvaluation] = useState<AnswerEvaluation | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setAnswer("");
    setSelectedTokens([]);
    setUsedVoice(false);
    setIsRecording(false);
    setShowTranscript(false);
    setEvaluation(null);
    stopSpeaking();
    stopRecRef.current?.();
  }, [exercise.id]);

  const tokens = exercise.tokens ?? [];
  const options = exercise.options ?? [];

  const handleCheck = useCallback(async () => {
    if (!answer.trim() || submitting || evaluation) return;
    setSubmitting(true);
    stopSpeaking();
    stopRecRef.current?.();
    setIsRecording(false);
    try {
      const ev = await onSubmit(answer.trim(), usedVoice);
      setEvaluation(ev);
    } finally {
      setSubmitting(false);
    }
  }, [answer, submitting, evaluation, onSubmit, usedVoice]);

  // Keyboard shortcuts: 1-4 to pick MCQ option, Enter to check or continue
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === "INPUT" || tag === "TEXTAREA";

      if (evaluation && e.key === "Enter" && !isInput) {
        e.preventDefault();
        onNext();
        return;
      }

      if (!evaluation && options.length > 0 && !isInput) {
        const idx = ["1", "2", "3", "4"].indexOf(e.key);
        if (idx >= 0 && idx < options.length) {
          e.preventDefault();
          setAnswer(options[idx]);
          return;
        }
        if (e.key === "Enter" && answer.trim()) {
          e.preventDefault();
          handleCheck();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [evaluation, options, answer, handleCheck, onNext]);

  function toggleToken(idx: number) {
    if (evaluation) return;
    setSelectedTokens((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      setAnswer(next.map((i) => tokens[i]).join(" "));
      return next;
    });
  }

  function handleVoiceToggle() {
    if (isRecording) {
      stopRecRef.current?.();
      setIsRecording(false);
      return;
    }
    const stopFn = startVoiceRecognition({
      language,
      onTranscript: (text) => {
        setAnswer(text);
        setUsedVoice(true);
      },
      onEnd: () => setIsRecording(false),
    });
    if (stopFn) {
      stopRecRef.current = stopFn;
      setIsRecording(true);
    }
  }

  return (
    /* Clean Functional Focus Card: Pure white paper, zero textures */
    <div className="border border-[#171717] bg-white">
      <div className="border-b border-[#171717]/20 bg-[#F1EFE9]/70 px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-[#171717]">
          {TYPE_LABELS[exercise.type]} · {exercise.skill}
        </span>
        {exercise.hintRu && !evaluation && (
          <span className="text-[11px] text-[#52504B]">Подсказка: {exercise.hintRu}</span>
        )}
      </div>

      <div className="p-5 sm:p-7 space-y-5">
        <p className="text-xs text-[#52504B]">{exercise.instructionRu}</p>

        {/* Reading Context */}
        {exercise.contextText && (
          <div className="border-l-4 border-[#171717] bg-[#F1EFE9]/60 p-4 text-[15px] text-[#171717] leading-relaxed">
            <ClickableText text={exercise.contextText} language={language} />
          </div>
        )}

        {/* Dialogue Partner Lines */}
        {exercise.type === "dialogue" && exercise.dialoguePartnerLines && (
          <div className="space-y-2">
            {exercise.dialoguePartnerLines.map((line, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-3 border border-[#171717] bg-[#F1EFE9]/50 p-3 text-sm text-[#171717]"
              >
                <span>{line}</span>
                <button
                  type="button"
                  onClick={() => speakText(line, language)}
                  className="p-1.5 border border-[#171717] bg-white hover:bg-[#1937E8] hover:text-[#F1EFE9] shrink-0 cursor-pointer"
                  title="Прослушать реплику"
                >
                  <IconAudio size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Audio Player */}
        {exercise.audioText && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => speakText(exercise.audioText!, language, 1.0)}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer transition-colors"
              >
                <IconAudio size={14} />
                Слушать (1.0x)
              </button>
              <button
                type="button"
                onClick={() => speakText(exercise.audioText!, language, 0.78)}
                className="px-3 py-2 border border-[#171717] bg-[#F1EFE9] font-mono-tech text-xs hover:bg-white cursor-pointer"
              >
                0.78x
              </button>
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B] hover:text-[#171717] underline underline-offset-4 ml-auto cursor-pointer"
              >
                {showTranscript ? "Скрыть текст" : "Показать текст"}
              </button>
            </div>
            {showTranscript && (
              <div className="text-sm text-[#171717] bg-[#F1EFE9]/70 border border-[#171717]/25 p-3">
                <ClickableText text={exercise.audioText} language={language} />
              </div>
            )}
          </div>
        )}

        <h3 className="text-lg sm:text-xl font-semibold text-[#171717] leading-snug">
          {exercise.prompt}
        </h3>

        {/* Input Area */}
        {options.length > 0 ? (
          <div className="space-y-2">
            {options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                disabled={Boolean(evaluation)}
                onClick={() => setAnswer(opt)}
                className={`w-full text-left px-4 py-3 border border-[#171717] text-sm transition-colors cursor-pointer flex items-baseline gap-3 ${
                  answer === opt
                    ? "bg-[#1937E8] text-[#F1EFE9] font-medium hard-offset-sm"
                    : "bg-white text-[#171717] hover:bg-[#F1EFE9]"
                }`}
              >
                <span className="font-mono-tech text-[11px] opacity-70 tabular-nums">
                  {idx + 1}.
                </span>
                <span>{opt}</span>
              </button>
            ))}
          </div>
        ) : exercise.type === "sentence_build" && tokens.length > 0 ? (
          <div className="space-y-3">
            <div className="min-h-12 border border-dashed border-[#171717] bg-[#F1EFE9]/50 p-2.5 flex flex-wrap gap-1.5">
              {selectedTokens.length === 0 ? (
                <span className="font-mono-tech text-xs text-[#52504B] self-center">
                  Нажимайте на слова ниже, чтобы собрать фразу
                </span>
              ) : (
                selectedTokens.map((idx) => (
                  <button
                    key={`sel-${idx}`}
                    type="button"
                    disabled={Boolean(evaluation)}
                    onClick={() => toggleToken(idx)}
                    className="px-2.5 py-1 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] text-sm cursor-pointer"
                  >
                    {tokens[idx]}
                  </button>
                ))
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tokens.map((tok, idx) => {
                const used = selectedTokens.includes(idx);
                return (
                  <button
                    key={`tok-${idx}`}
                    type="button"
                    disabled={used || Boolean(evaluation)}
                    onClick={() => toggleToken(idx)}
                    className={`px-2.5 py-1 border text-sm transition-colors cursor-pointer ${
                      used
                        ? "border-[#171717]/20 text-[#52504B]/40 bg-[#F1EFE9]/40"
                        : "border-[#171717] bg-white text-[#171717] hover:bg-[#E5EB3C]"
                    }`}
                  >
                    {tok}
                  </button>
                );
              })}
            </div>
          </div>
        ) : exercise.type === "speaking" || exercise.type === "dialogue" ? (
          <div className="space-y-2.5">
            {isSpeechRecognitionSupported() && (
              <button
                type="button"
                disabled={Boolean(evaluation)}
                onClick={handleVoiceToggle}
                className={`inline-flex items-center gap-2 px-4 py-2 border border-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                  isRecording
                    ? "bg-[#80254A] text-[#F1EFE9]"
                    : "bg-[#E5EB3C] text-[#171717] hover:bg-[#1937E8] hover:text-[#F1EFE9]"
                }`}
              >
                {isRecording ? (
                  <>
                    <IconMicOff size={14} /> Остановить запись
                  </>
                ) : (
                  <>
                    <IconMic size={14} /> Произнести в микрофон
                  </>
                )}
              </button>
            )}
            <textarea
              rows={3}
              disabled={Boolean(evaluation)}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !evaluation) {
                  e.preventDefault();
                  handleCheck();
                }
              }}
              placeholder={
                exercise.type === "speaking"
                  ? "Нажмите микрофон и произнесите ответ..."
                  : "Введите или продиктуйте вашу реплику..."
              }
              className="w-full border border-[#171717] bg-[#F1EFE9]/40 p-3 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
            />
          </div>
        ) : exercise.type === "writing" || exercise.type === "translation" ? (
          <textarea
            rows={3}
            disabled={Boolean(evaluation)}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !evaluation) {
                e.preventDefault();
                handleCheck();
              }
            }}
            placeholder="Напишите ваш ответ... (Ctrl+Enter для проверки)"
            className="w-full border border-[#171717] bg-[#F1EFE9]/40 p-3 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
          />
        ) : (
          <input
            type="text"
            autoFocus
            disabled={Boolean(evaluation)}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !evaluation) {
                e.preventDefault();
                handleCheck();
              }
            }}
            placeholder="Введите пропущенное слово или фразу..."
            className="w-full border border-[#171717] bg-[#F1EFE9]/40 px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
          />
        )}

        {/* Evaluation Feedback */}
        {evaluation && (
          <div
            className={`border border-[#171717] p-4 space-y-1.5 ${
              evaluation.isCorrect
                ? "bg-[#E5EB3C]/45 text-[#171717]"
                : "bg-[#E7A8C6]/35 text-[#171717]"
            }`}
          >
            <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold uppercase tracking-wider">
              {evaluation.isCorrect ? (
                <IconCheck size={14} className="text-[#1937E8]" />
              ) : (
                <IconClose size={14} className="text-[#80254A]" />
              )}
              <span>{evaluation.isCorrect ? "ВЕРНО" : "РАЗБОР ОШИБКИ"}</span>
            </div>
            <p className="text-sm leading-relaxed">{evaluation.feedbackRu}</p>
            {evaluation.correctedAnswer && (
              <div className="text-xs pt-1 border-t border-[#171717]/15">
                Естественный вариант:{" "}
                <strong className="font-semibold text-[#1937E8]">
                  {evaluation.correctedAnswer}
                </strong>
              </div>
            )}
          </div>
        )}

        {/* Predictable Bottom Action Bar */}
        <div className="flex items-center justify-between pt-3 border-t border-[#171717]/15">
          <span className="hidden sm:inline font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
            {evaluation
              ? "ENTER — ДАЛЕЕ"
              : options.length > 0
              ? "1–4 ВЫБОР · ENTER ПРОВЕРИТЬ"
              : "ENTER ПРОВЕРИТЬ"}
          </span>

          {!evaluation ? (
            <button
              type="button"
              disabled={!answer.trim() || submitting}
              onClick={handleCheck}
              className="ml-auto px-5 py-2.5 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-40 cursor-pointer transition-colors"
            >
              {submitting ? "ПРОВЕРЯЕМ..." : "ПРОВЕРИТЬ"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="ml-auto px-5 py-2.5 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset-sm hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer transition-colors"
            >
              ДАЛЕЕ →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
