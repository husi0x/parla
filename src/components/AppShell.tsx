"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  IconHeadphones,
  IconLogout,
  IconMic,
  IconPath,
  IconProgress,
  IconSettings,
  IconToday,
  IconVocab,
} from "./icons/ParlaIcons";

const DESKTOP_NAV = [
  { href: "/dashboard", label: "Сегодня" },
  { href: "/path", label: "Программа" },
  { href: "/speaking", label: "Разговор" },
  { href: "/listening", label: "Аудирование" },
  { href: "/media", label: "Медиа" },
  { href: "/vocabulary", label: "Словарь" },
];

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Сегодня", shortLabel: "Сегодня", icon: IconToday },
  { href: "/path", label: "Программа", shortLabel: "Курс", icon: IconPath },
  { href: "/speaking", label: "Разговор", shortLabel: "Речь", icon: IconMic },
  { href: "/listening", label: "Аудирование", shortLabel: "Слух", icon: IconHeadphones },
  { href: "/vocabulary", label: "Словарь", shortLabel: "Слова", icon: IconVocab },
];

export function AppShell({
  children,
  userName,
  language,
  cefr,
}: {
  children: React.ReactNode;
  userName?: string;
  language?: "EN" | "ES";
  cefr?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F1EFE9] text-[#171717] w-full max-w-full">
      {/* Centered Editorial Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F1EFE9] pt-[env(safe-area-inset-top)] border-b border-[#171717] w-full">
        <div className="max-w-[920px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 min-w-0">
          {/* Brand + Language Pill */}
          <Link href="/dashboard" className="inline-flex items-center gap-2.5 shrink-0 min-w-0">
            <span className="font-editorial italic text-[34px] leading-none text-[#1937E8]">
              Parla
            </span>
            {language && (
              <span className="inline-flex items-center h-5 px-2 bg-[#171717] text-[#E5EB3C] font-mono-tech text-[10px] leading-none uppercase tracking-wider font-semibold shrink-0">
                {language}·{cefr || "A1"}
              </span>
            )}
          </Link>

          {/* Desktop Centered Nav — uniform h-8 items */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Основная навигация">
            {DESKTOP_NAV.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/path" && pathname.startsWith("/lessons")) ||
                (item.href === "/media" && pathname.startsWith("/media"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center justify-center h-8 px-2.5 font-mono-tech text-[11px] leading-none uppercase tracking-wider border transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#E5EB3C] text-[#171717] border-[#171717] font-semibold"
                      : "text-[#171717] border-transparent hover:border-[#171717]/30 hover:bg-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Compact Utility Icons — uniform h-8 w-8 squares */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href="/progress"
              title="Прогресс и навыки"
              aria-label="Прогресс"
              className={`inline-flex items-center justify-center size-11 md:size-8 border transition-colors ${
                pathname === "/progress"
                  ? "border-[#171717] bg-[#1937E8] text-[#F1EFE9]"
                  : "border-[#171717]/40 bg-white text-[#171717] hover:border-[#171717]"
              }`}
            >
              <IconProgress size={14} />
            </Link>
            <Link
              href="/settings"
              title={userName ? `Настройки (${userName})` : "Настройки"}
              aria-label="Настройки"
              className={`inline-flex items-center justify-center size-11 md:size-8 border transition-colors ${
                pathname === "/settings"
                  ? "border-[#171717] bg-[#1937E8] text-[#F1EFE9]"
                  : "border-[#171717]/40 bg-white text-[#171717] hover:border-[#171717]"
              }`}
            >
              <IconSettings size={14} />
            </Link>
            <button
              onClick={handleLogout}
              title="Выйти"
              aria-label="Выйти"
              className="inline-flex items-center justify-center size-11 md:size-8 border border-[#171717]/40 bg-white text-[#171717] hover:bg-[#171717] hover:text-[#F1EFE9] hover:border-[#171717] transition-colors cursor-pointer"
            >
              <IconLogout size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Single Centered Editorial Column */}
      <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-16 w-full min-w-0">
        <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-5 sm:py-10 min-w-0">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Мобильная навигация"
        className="lg:hidden fixed bottom-0 left-0 right-0 w-full z-40 bg-[#F1EFE9] border-t border-[#171717] grid grid-cols-5 divide-x divide-[#171717]/20 pb-[env(safe-area-inset-bottom)]"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href === "/path" && pathname.startsWith("/lessons"));
          return (
            <Link
              key={item.href}
              aria-current={active ? "page" : undefined}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 h-[60px] text-[10px] font-mono-tech leading-none uppercase tracking-tight min-w-0 ${
                active
                  ? "bg-[#1937E8] text-white font-semibold"
                  : "text-[#52504B]"
              }`}
            >
              <Icon size={20} />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
