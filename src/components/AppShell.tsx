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

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Сегодня", icon: IconToday },
  { href: "/path", label: "Программа", icon: IconPath },
  { href: "/speaking", label: "Разговор", icon: IconMic },
  { href: "/listening", label: "Аудирование", icon: IconHeadphones },
  { href: "/vocabulary", label: "Словарь", icon: IconVocab },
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
    <div className="min-h-screen flex flex-col bg-[#F1EFE9] text-[#171717]">
      {/* Centered Editorial Top Navigation Bar (NO left sidebar) */}
      <header className="sticky top-0 z-30 bg-[#F1EFE9]/95 backdrop-blur-xs border-b border-[#171717]">
        <div className="max-w-[820px] mx-auto px-4 h-13 flex items-center justify-between gap-3">
          {/* Brand + Language Pill */}
          <Link href="/dashboard" className="flex items-center gap-2 shrink-0">
            <span className="font-editorial italic text-2xl sm:text-[26px] leading-none text-[#1937E8]">
              Parla
            </span>
            {language && (
              <span className="font-mono-tech text-[10px] uppercase tracking-wider px-1.5 py-0.5 bg-[#171717] text-[#E5EB3C] font-semibold">
                {language}·{cefr || "A1"}
              </span>
            )}
          </Link>

          {/* Desktop Centered Nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Основная навигация">
            {PRIMARY_NAV.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/path" && pathname.startsWith("/lessons"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-2.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider transition-colors ${
                    active
                      ? "bg-[#E5EB3C] text-[#171717] border border-[#171717] font-semibold"
                      : "text-[#171717] border border-transparent hover:border-[#171717]/30 hover:bg-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Compact Utility Icons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href="/progress"
              title="Прогресс и навыки"
              aria-label="Прогресс"
              className={`p-1.5 border transition-colors ${
                pathname === "/progress"
                  ? "border-[#171717] bg-[#1937E8] text-[#F1EFE9]"
                  : "border-[#171717]/30 bg-white text-[#171717] hover:border-[#171717]"
              }`}
            >
              <IconProgress size={14} />
            </Link>
            <Link
              href="/settings"
              title={userName ? `Настройки (${userName})` : "Настройки"}
              aria-label="Настройки"
              className={`p-1.5 border transition-colors ${
                pathname === "/settings"
                  ? "border-[#171717] bg-[#1937E8] text-[#F1EFE9]"
                  : "border-[#171717]/30 bg-white text-[#171717] hover:border-[#171717]"
              }`}
            >
              <IconSettings size={14} />
            </Link>
            <button
              onClick={handleLogout}
              title="Выйти"
              aria-label="Выйти"
              className="p-1.5 border border-[#171717]/30 bg-white text-[#171717] hover:bg-[#171717] hover:text-[#F1EFE9] hover:border-[#171717] transition-colors cursor-pointer"
            >
              <IconLogout size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Single Centered Editorial Column */}
      <main className="flex-1 pb-20 md:pb-12 min-w-0">
        <div className="max-w-[820px] mx-auto px-4 py-6 sm:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F1EFE9] border-t border-[#171717] grid grid-cols-5 divide-x divide-[#171717]/20 pb-[env(safe-area-inset-bottom)]">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href === "/path" && pathname.startsWith("/lessons"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-mono-tech uppercase tracking-tight min-w-0 ${
                active
                  ? "bg-[#E5EB3C] text-[#171717] font-semibold"
                  : "text-[#52504B]"
              }`}
            >
              <Icon size={15} />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
