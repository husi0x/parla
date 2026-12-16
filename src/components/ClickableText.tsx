"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconAudio,
  IconCheck,
  IconClose,
  IconPlus,
} from "@/components/icons/ParlaIcons";
import { speakText } from "@/lib/speech-client";

interface TranslateResult {
  term: string;
  baseForm: string;
  translationRu: string;
  partOfSpeech: string;
  contextNoteRu: string;
  exampleSentence: string;
  exampleTranslationRu: string;
  alreadySaved: boolean;
}

interface PopoverState {
  word: string;
  tokenIndex: number;
  rect: {
    top: number;
    bottom: number;
    left: number;
    width: number;
  };
}

const WORD_SPLIT_RE = /([\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*)/u;
const translationCache = new Map<string, TranslateResult>();

function extractContextSentence(text: string, approxOffset: number): string {
  if (text.length <= 500) return text;
  const startSearch = Math.max(0, approxOffset - 220);
  const endSearch = Math.min(text.length, approxOffset + 280);
  const slice = text.slice(startSearch, endSearch).trim();
  return slice.slice(0, 500);
}

export function ClickableText({
  text,
  language,
  className,
}: {
  text: string;
  language: "EN" | "ES";
  className?: string;
}) {
  const [active, setActive] = useState<PopoverState | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const tokens = useMemo(() => text.split(WORD_SPLIT_RE), [text]);

  const tokenOffsets = useMemo(() => {
    const offsets: number[] = [];
    let pos = 0;
    for (const tok of tokens) {
      offsets.push(pos);
      pos += tok.length;
    }
    return offsets;
  }, [tokens]);

  const closePopover = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setActive(null);
    setLoading(false);
    setError(null);
  }, []);

  useEffect(() => {
    if (!active) return;

    function handlePointerDown(e: MouseEvent | TouchEvent) {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      closePopover();
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closePopover();
      }
    }

    function handleScrollOrResize() {
      closePopover();
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [active, closePopover]);

  async function handleWordClick(
    word: string,
    tokenIndex: number,
    el: HTMLElement
  ) {
    if (active && active.tokenIndex === tokenIndex) {
      closePopover();
      return;
    }

    abortRef.current?.abort();
    triggerRef.current = el;
    const rect = el.getBoundingClientRect();
    setActive({
      word,
      tokenIndex,
      rect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        width: rect.width,
      },
    });
    setError(null);
    setSaving(false);

    const sentence = extractContextSentence(text, tokenOffsets[tokenIndex] ?? 0);
    const cacheKey = `${language}:${word.toLowerCase()}:${sentence.slice(0, 80)}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      setSaved(cached.alreadySaved);
      setLoading(false);
      return;
    }

    setResult(null);
    setSaved(false);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, sentence, language }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Не удалось перевести слово");
        return;
      }

      const translated = data as TranslateResult;
      translationCache.set(cacheKey, translated);
      setResult(translated);
      setSaved(Boolean(translated.alreadySaved));
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError("Ошибка сети при переводе");
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  async function handleAddToVocab() {
    if (!result || saving || saved || !active) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vocab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term: result.baseForm || result.term || active.word,
          translationRu: result.translationRu,
          exampleSentence: result.exampleSentence || "",
          exampleTranslationRu: result.exampleTranslationRu || "",
          partOfSpeech: result.partOfSpeech || "word",
        }),
      });
      if (res.ok) {
        setSaved(true);
        const sentence = extractContextSentence(
          text,
          tokenOffsets[active.tokenIndex] ?? 0
        );
        const cacheKey = `${language}:${active.word.toLowerCase()}:${sentence.slice(0, 80)}`;
        const prev = translationCache.get(cacheKey);
        if (prev) {
          translationCache.set(cacheKey, { ...prev, alreadySaved: true });
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const popoverStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!active || typeof window === "undefined") return undefined;
    const margin = 12;
    const width = Math.min(310, window.innerWidth - margin * 2);
    const center = active.rect.left + active.rect.width / 2;
    const left = Math.max(
      margin,
      Math.min(center - width / 2, window.innerWidth - width - margin)
    );
    const spaceBelow = window.innerHeight - active.rect.bottom;
    const openAbove = spaceBelow < 230 && active.rect.top > 200;

    if (openAbove) {
      return {
        position: "fixed",
        left,
        bottom: Math.max(margin, window.innerHeight - active.rect.top + 8),
        width,
        zIndex: 60,
      };
    }

    return {
      position: "fixed",
      left,
      top: Math.min(active.rect.bottom + 8, window.innerHeight - 180),
      width,
      zIndex: 60,
    };
  }, [active]);

  return (
    <>
      <span className={className}>
        {tokens.map((token, idx) => {
          if (idx % 2 === 0) {
            return token ? <span key={idx}>{token}</span> : null;
          }
          const isSelected = active?.tokenIndex === idx;
          return (
            <span
              key={idx}
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                void handleWordClick(token, idx, e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleWordClick(token, idx, e.currentTarget);
                }
              }}
              className={`cursor-pointer rounded-[1px] transition-colors underline decoration-dotted underline-offset-[3px] ${
                isSelected
                  ? "bg-[#E5EB3C] text-[#171717] decoration-[#1937E8]"
                  : "decoration-[#171717]/30 hover:decoration-[#1937E8] hover:bg-[#E5EB3C]/45"
              }`}
            >
              {token}
            </span>
          );
        })}
      </span>

      {active &&
        popoverStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Перевод: ${active.word}`}
            style={popoverStyle}
            className="border border-[#171717] bg-white text-[#171717] hard-offset-sm"
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#171717]/20 bg-[#F1EFE9]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-sm truncate">
                  {result?.baseForm || active.word}
                </span>
                {result?.partOfSpeech && (
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-[#171717]/40 bg-white text-[#52504B] shrink-0">
                    {result.partOfSpeech}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    speakText(result?.baseForm || active.word, language)
                  }
                  title="Произнести"
                  aria-label="Произнести слово"
                  className="inline-flex items-center justify-center size-7 min-h-0! border border-[#171717] bg-white hover:bg-[#1937E8] hover:text-[#F1EFE9] transition-colors cursor-pointer"
                >
                  <IconAudio size={13} />
                </button>
                <button
                  type="button"
                  onClick={closePopover}
                  title="Закрыть"
                  aria-label="Закрыть перевод"
                  className="inline-flex items-center justify-center size-7 min-h-0! border border-[#171717]/30 bg-white hover:bg-[#171717] hover:text-[#F1EFE9] transition-colors cursor-pointer"
                >
                  <IconClose size={12} />
                </button>
              </div>
            </div>

            <div className="p-3 space-y-2.5">
              {loading ? (
                <div className="space-y-2 py-1">
                  <div className="h-4 w-2/3 bg-[#F1EFE9] animate-pulse" />
                  <div className="h-3 w-full bg-[#F1EFE9] animate-pulse" />
                </div>
              ) : error ? (
                <p className="text-xs text-[#80254A]">{error}</p>
              ) : result ? (
                <>
                  <div className="text-base font-semibold text-[#1937E8] leading-snug">
                    {result.translationRu}
                  </div>
                  {result.contextNoteRu && (
                    <p className="text-xs text-[#52504B] leading-relaxed">
                      {result.contextNoteRu}
                    </p>
                  )}
                  <div className="pt-1">
                    {saved ? (
                      <div className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-[11px] font-semibold uppercase tracking-wider">
                        <IconCheck size={13} />
                        <span>Уже в словаре</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleAddToVocab}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-0! border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-[11px] font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <IconPlus size={13} />
                        <span>{saving ? "Сохраняем..." : "+ В словарь FSRS"}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
