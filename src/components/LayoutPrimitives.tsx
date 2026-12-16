"use client";

import React, { useState } from "react";

export function PageHeader({
  eyebrow,
  title,
  accentWord,
  right,
}: {
  eyebrow: string;
  title: string;
  accentWord?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#171717] pb-3.5">
      <div className="min-w-0">
        <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
          {eyebrow}
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
          {title}{" "}
          {accentWord && <span className="italic">{accentWord}</span>}
        </h1>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function CollapsiblePanel({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border border-[#171717] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 bg-[#F1EFE9]/80 hover:bg-[#E5EB3C]/35 transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold text-[#171717] sm:truncate">
            {title}
          </span>
          {badge && (
            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 border border-[#171717]/40 bg-white text-[#52504B] shrink-0">
              {badge}
            </span>
          )}
        </div>
        <span className="font-mono-tech text-xs text-[#171717] shrink-0">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && <div className="border-t border-[#171717] p-4">{children}</div>}
    </div>
  );
}
