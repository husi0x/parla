"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Mic, MicOff, Volume2, XCircle } from "lucide-react";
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
  multiple_choice: "Выбор ответа",
  fill_blank: "Заполнение пропуска",
  sentence_build: "Сборка предложения",
  translation: "Перевод",
  listening: "Аудирование",
  reading: "Чтение",
  writing: "Письмо",
  speaking: "Говорение",
  dialogue: "Мини-диалог",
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

  async function handleCheck() {
    if (!answer.trim() || submitting) return;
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
  }

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-slate-700">
          {TYPE_LABELS[exercise.type]} · {exercise.skill}
        </span>
        {exercise.hintRu && !evaluation && (
          <span className="text-xs text-slate-400">Подсказка: {exercise.hintRu}</span>
        )}
      </div>

      <p className="text-sm text-slate-500">{exercise.instructionRu}</p>

      {/* Reading Context */}
      {exercise.contextText && (
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 text-sm text-slate-800 leading-relaxed">
          {exercise.contextText}
        </div>
      )}

      {/* Dialogue Partner Lines */}
      {exercise.type === "dialogue" && exercise.dialoguePartnerLines && (
        <div className="space-y-2">
          {exercise.dialoguePartnerLines.map((line, idx) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-3 bg-stone-50 border border-stone-200 rounded-xl p-3.5 text-sm text-slate-800"
            >
              <span>{line}</span>
              <button
                type="button"
                onClick={() => speakText(line, language, 0.95)}
                className="text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer"
                title="Прослушать реплику"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Audio Player for Listening / Speaking */}
      {exercise.audioText && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => speakText(exercise.audioText!, language, 1.0)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Озвучить (1.0x)
            </button>
            <button
              type="button"
              onClick={() => speakText(exercise.audioText!, language, 0.78)}
              className="px-3 py-2 rounded-lg border border-stone-300 text-slate-700 text-xs font-medium hover:bg-stone-50 cursor-pointer"
            >
              0.78x
            </button>
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="text-xs text-slate-500 hover:text-slate-800 ml-auto cursor-pointer"
            >
              {showTranscript ? "Скрыть текст" : "Показать текст"}
            </button>
          </div>
          {showTranscript && (
            <div className="text-xs text-slate-600 bg-stone-50 border border-stone-200 rounded-lg p-3">
              {exercise.audioText}
            </div>
          )}
        </div>
      )}

      <h3 className="text-lg font-medium text-slate-900 leading-snug">
        {exercise.prompt}
      </h3>

      {/* Exercise Input Area */}
      {exercise.options && exercise.options.length > 0 ? (
        <div className="space-y-2.5">
          {exercise.options.map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={Boolean(evaluation)}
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
      ) : exercise.type === "sentence_build" && tokens.length > 0 ? (
        <div className="space-y-3">
          <div className="min-h-14 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-3 flex flex-wrap gap-2">
            {selectedTokens.length === 0 ? (
              <span className="text-xs text-slate-400 self-center">
                Нажимайте на слова ниже, чтобы собрать предложение
              </span>
            ) : (
              selectedTokens.map((idx) => (
                <button
                  key={`sel-${idx}`}
                  type="button"
                  disabled={Boolean(evaluation)}
                  onClick={() => toggleToken(idx)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-sm cursor-pointer"
                >
                  {tokens[idx]}
                </button>
              ))
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {tokens.map((tok, idx) => {
              const used = selectedTokens.includes(idx);
              return (
                <button
                  key={`tok-${idx}`}
                  type="button"
                  disabled={used || Boolean(evaluation)}
                  onClick={() => toggleToken(idx)}
                  className={`px-3 py-1.5 rounded-lg border text-sm transition-colors cursor-pointer ${
                    used
                      ? "border-stone-200 text-stone-300 bg-stone-50"
                      : "border-stone-300 bg-white text-slate-800 hover:border-slate-900"
                  }`}
                >
                  {tok}
                </button>
              );
            })}
          </div>
        </div>
      ) : exercise.type === "speaking" || exercise.type === "dialogue" ? (
        <div className="space-y-3">
          {isSpeechRecognitionSupported() && (
            <button
              type="button"
              disabled={Boolean(evaluation)}
              onClick={handleVoiceToggle}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                isRecording
                  ? "bg-red-600 text-white"
                  : "bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {isRecording ? (
                <>
                  <MicOff className="w-4 h-4" /> Остановить запись
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" /> Произнести в микрофон
                </>
              )}
            </button>
          )}
          <textarea
            rows={3}
            disabled={Boolean(evaluation)}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={
              exercise.type === "speaking"
                ? "Нажмите микрофон и произнесите ответ (или отредактируйте распознанный текст)..."
                : "Введите или продиктуйте вашу реплику в диалоге..."
            }
            className="w-full rounded-xl border border-stone-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>
      ) : exercise.type === "writing" || exercise.type === "translation" ? (
        <textarea
          rows={3}
          disabled={Boolean(evaluation)}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Напишите ваш ответ..."
          className="w-full rounded-xl border border-stone-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
      ) : (
        <input
          type="text"
          disabled={Boolean(evaluation)}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !evaluation) handleCheck();
          }}
          placeholder="Введите пропущенное слово или фразу..."
          className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
      )}

      {/* Evaluation Feedback (Russian) */}
      {evaluation && (
        <div
          className={`rounded-xl border p-4 space-y-2 ${
            evaluation.isCorrect
              ? "bg-emerald-50 border-emerald-200 text-emerald-950"
              : "bg-amber-50 border-amber-200 text-amber-950"
          }`}
        >
          <div className="flex items-center gap-2 font-medium text-sm">
            {evaluation.isCorrect ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <XCircle className="w-4 h-4 text-amber-700" />
            )}
            <span>
              {evaluation.isCorrect
                ? "Отлично!"
                : "Разбор ошибки"}
            </span>
          </div>
          <p className="text-sm leading-relaxed">{evaluation.feedbackRu}</p>
          {evaluation.correctedAnswer && (
            <div className="text-xs pt-1">
              Естественный вариант:{" "}
              <strong className="font-semibold">{evaluation.correctedAnswer}</strong>
            </div>
          )}
        </div>
      )}

      {/* Action Button */}
      <div className="flex justify-end pt-1">
        {!evaluation ? (
          <button
            type="button"
            disabled={!answer.trim() || submitting}
            onClick={handleCheck}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {submitting ? "Проверяем..." : "Проверить ответ"}
          </button>
        ) : (
          <button
            type="button"
            onClick={onNext}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
          >
            Следующее задание →
          </button>
        )}
      </div>
    </div>
  );
}
