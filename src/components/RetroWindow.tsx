import React from "react";

export function RetroWindow({
  title,
  tag,
  accent = "paper",
  children,
  className = "",
}: {
  title: string;
  tag?: string;
  accent?: "paper" | "cobalt" | "acid" | "pink";
  children: React.ReactNode;
  className?: string;
}) {
  const barStyles = {
    paper: "bg-[#F1EFE9] text-[#171717]",
    cobalt: "bg-[#1937E8] text-[#F1EFE9]",
    acid: "bg-[#E5EB3C] text-[#171717]",
    pink: "bg-[#E7A8C6] text-[#171717]",
  }[accent];

  return (
    <div className={`border border-[#171717] bg-white hard-offset-sm sm:hard-offset min-w-0 max-w-full overflow-hidden ${className}`}>
      <div
        className={`flex items-center justify-between border-b border-[#171717] px-3 py-1.5 ${barStyles}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 border border-current inline-block" />
            <span className="w-2.5 h-2.5 border border-current inline-block bg-current" />
          </span>
          <span className="font-mono-tech text-[11px] uppercase tracking-wider sm:truncate">
            {title}
          </span>
        </div>
        {tag && (
          <span className="font-mono-tech text-[10px] uppercase tracking-widest opacity-80 shrink-0 ml-2">
            {tag}
          </span>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
}
