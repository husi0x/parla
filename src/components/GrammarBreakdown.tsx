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
    <div className="space-y-6">
      {/* Functional Surface: Pure white paper, zero texture behind text */}
      <div className="border border-[#171717] bg-white">
        <div className="border-b border-[#171717] px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#F1EFE9]">
          <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-[#171717]">
            01 // ГРАММАТИКА И МОДЕЛИ РЕЧИ
          </h2>
          <span className="font-mono-tech text-[11px] text-[#1937E8] font-medium">
            {grammarTopic}
          </span>
        </div>

        <div className="p-6 space-y-5">
          {(hasStructured ? grammarExplanationRu : legacy?.lead) && (
            <p className="text-[15px] text-[#171717] leading-relaxed max-w-2xl">
              {hasStructured ? grammarExplanationRu : legacy?.lead}
            </p>
          )}

          {/* Structured Formula Cards */}
          {hasStructured ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {grammarBlocks!.map((block, idx) => (
                <div
                  key={idx}
                  className="border border-[#171717] bg-[#F1EFE9]/50 p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#171717]">
                        {block.title}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#52504B]">
                        0{idx + 1}
                      </span>
                    </div>
                    {block.pattern && (
                      <div className="inline-block font-mono-tech text-xs bg-[#E5EB3C] border border-[#171717] text-[#171717] px-2.5 py-1 font-medium">
                        {block.pattern}
                      </div>
                    )}
                    <p className="text-xs text-[#52504B] leading-relaxed">
                      {block.explanationRu}
                    </p>
                  </div>

                  {block.example && (
                    <div className="pt-3 border-t border-[#171717]/20 flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-[#171717]">
                          {block.example}
                        </div>
                        {block.exampleRu && (
                          <div className="text-xs text-[#52504B] mt-0.5">
                            {block.exampleRu}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(block.example!, language, 0.95)}
                        className="p-1.5 border border-[#171717] bg-white hover:bg-[#1937E8] hover:text-[#F1EFE9] shrink-0 cursor-pointer transition-colors"
                        title="Прослушать пример"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : legacy && legacy.cards.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {legacy.cards.map((card, idx) => (
                <div
                  key={idx}
                  className="border border-[#171717] bg-[#F1EFE9]/50 p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2 border-b border-[#171717]/15 pb-2">
                    <span className="font-mono-tech text-[11px] font-semibold px-1.5 py-0.5 bg-[#1937E8] text-[#F1EFE9]">
                      0{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-[#171717]">
                      {card.title}
                    </span>
                  </div>
                  <p className="text-xs text-[#171717] leading-relaxed whitespace-pre-line">
                    {card.body.replace(/\s+Например:\s*/g, "\nНапример: ")}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Important Notes */}
          {legacy && legacy.notes.length > 0 && (
            <div className="border-l-4 border-[#1937E8] bg-[#F1EFE9]/70 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-wider font-semibold text-[#1937E8]">
                <Info className="w-3.5 h-3.5 shrink-0" />
                НА ЧТО ОБРАТИТЬ ВНИМАНИЕ
              </div>
              <ul className="space-y-1.5 text-xs text-[#171717] leading-relaxed">
                {legacy.notes.map((n, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono-tech text-[#1937E8]">—</span>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Common Mistakes */}
      {mistakesList.length > 0 && (
        <div className="border border-[#171717] bg-white">
          <div className="border-b border-[#171717] px-5 py-2.5 bg-[#E7A8C6]/35 flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#80254A]">
            <AlertTriangle className="w-3.5 h-3.5" />
            ТИПИЧНЫЕ ОШИБКИ — КАК НЕ ПУТАТЬСЯ
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#171717]/20">
            {mistakesList.map((m, i) => (
              <div key={i} className="p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-[#80254A] line-through">
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.wrong}</span>
                </div>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1937E8]">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.right}</span>
                </div>
                {m.noteRu && (
                  <p className="text-[11px] text-[#52504B] pt-0.5">{m.noteRu}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
