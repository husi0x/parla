"use client";

import { AlertTriangle, Check, Info, Volume2, X } from "lucide-react";
import { speakText } from "@/lib/speech-client";

interface GrammarBlock {
  title: string;
  pattern?: string;
  explanationRu: string;
  example?: string;
  exampleRu?: string;
}

interface CommonMistake {
  wrong: string;
  right: string;
  noteRu?: string;
}

interface ParsedLegacyGrammar {
  lead: string;
  cards: Array<{ title: string; body: string }>;
  notes: string[];
  mistakes: CommonMistake[];
}

function parseLegacyGrammarText(raw: string): ParsedLegacyGrammar {
  const text = raw.trim();
  const mistakes: CommonMistake[] = [];
  const notes: string[] = [];

  // Extract "Типичные ошибки: ..." section if present
  let mainText = text;
  const mistakeSplit = mainText.split(/Типичные ошибки\s*:/i);
  if (mistakeSplit.length > 1) {
    mainText = mistakeSplit[0].trim();
    const mistakeChunk = mistakeSplit[1].trim();
    const parts = mistakeChunk.split(/[;.]\s*/).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/[«"]([^»"]+)[»"]\s+вместо\s+[«"]?([^»".;]+)[»"]?/i);
      if (m) {
        mistakes.push({ wrong: m[1].trim(), right: m[2].trim() });
      } else if (part.length > 4) {
        notes.push(part.trim());
      }
    }
  }

  // Extract "Важно: ..." callout if present
  const importantSplit = mainText.split(/Важно\s*:/i);
  if (importantSplit.length > 1) {
    mainText = importantSplit[0].trim();
    const rest = importantSplit[1].trim();
    const sentences = rest.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length > 0) {
      notes.unshift(sentences[0]);
      if (sentences.length > 1) {
        notes.push(sentences.slice(1).join(" "));
      }
    }
  }

  // Extract numbered schemes like "1) Утверждение: ... 2) Отрицание: ..."
  const numberedMatches = [...mainText.matchAll(/(?:^|\s)(\d+\))\s*([^:]+):\s*/g)];
  const cards: Array<{ title: string; body: string }> = [];
  let lead = mainText;

  if (numberedMatches.length > 0) {
    const firstIdx = numberedMatches[0].index ?? 0;
    lead = mainText
      .slice(0, firstIdx)
      .replace(/Схемы\s*:\s*$/i, "")
      .trim();

    for (let i = 0; i < numberedMatches.length; i++) {
      const match = numberedMatches[i];
      const title = match[2].trim();
      const bodyStart = (match.index ?? 0) + match[0].length;
      const bodyEnd =
        i + 1 < numberedMatches.length
          ? numberedMatches[i + 1].index ?? mainText.length
          : mainText.length;
      const body = mainText.slice(bodyStart, bodyEnd).trim();
      cards.push({ title, body });
    }
  }

  return { lead, cards, notes, mistakes };
}

export function GrammarBreakdown({
  grammarTopic,
  grammarExplanationRu,
  grammarBlocks,
  commonMistakes,
  language,
}: {
  grammarTopic: string;
  grammarExplanationRu: string;
  grammarBlocks?: GrammarBlock[];
  commonMistakes?: CommonMistake[];
  language: "EN" | "ES";
}) {
  const hasStructured = grammarBlocks && grammarBlocks.length > 0;
  const legacy = hasStructured ? null : parseLegacyGrammarText(grammarExplanationRu);

  const mistakesList =
    commonMistakes && commonMistakes.length > 0
      ? commonMistakes
      : legacy?.mistakes ?? [];

  return (
    <div className="space-y-4">
      {/* Section Header & Core Takeaway */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Грамматика и модели речи
          </h2>
          <span className="text-xs font-medium text-slate-600 bg-stone-100 px-2.5 py-1 rounded-full">
            {grammarTopic}
          </span>
        </div>

        {(hasStructured ? grammarExplanationRu : legacy?.lead) && (
          <p className="text-[15px] text-slate-800 leading-relaxed">
            {hasStructured ? grammarExplanationRu : legacy?.lead}
          </p>
        )}

        {/* Structured Formula Cards */}
        {hasStructured ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {grammarBlocks!.map((block, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-slate-900">
                    {block.title}
                  </div>
                  {block.pattern && (
                    <div className="inline-block font-mono text-xs bg-white border border-stone-200 text-slate-800 px-2.5 py-1 rounded-lg">
                      {block.pattern}
                    </div>
                  )}
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {block.explanationRu}
                  </p>
                </div>

                {block.example && (
                  <div className="pt-2 border-t border-stone-200/80 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {block.example}
                      </div>
                      {block.exampleRu && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {block.exampleRu}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(block.example!, language, 0.95)}
                      className="text-slate-400 hover:text-slate-900 shrink-0 mt-0.5 cursor-pointer"
                      title="Прослушать пример"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : legacy && legacy.cards.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {legacy.cards.map((card, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-900 text-white text-[11px] font-semibold">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {card.title}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {card.body.replace(/\s+Например:\s*/g, "\nНапример: ")}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {/* Important Notes / Rules Callout */}
        {legacy && legacy.notes.length > 0 && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-2 mt-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
              <Info className="w-4 h-4 text-sky-600 shrink-0" />
              На что обратить внимание
            </div>
            <ul className="space-y-1.5 text-xs text-sky-950 leading-relaxed">
              {legacy.notes.map((n, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-sky-500 mt-0.5">•</span>
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Common Mistakes Comparison */}
      {mistakesList.length > 0 && (
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
            <AlertTriangle className="w-4 h-4" />
            Типичные ошибки — как не путаться
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {mistakesList.map((m, i) => (
              <div
                key={i}
                className="rounded-xl border border-stone-200 bg-stone-50/60 p-3.5 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-xs text-red-600 line-through">
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.wrong}</span>
                </div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.right}</span>
                </div>
                {m.noteRu && (
                  <p className="text-[11px] text-slate-500 pt-0.5">{m.noteRu}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
