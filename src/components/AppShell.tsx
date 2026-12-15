"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Compass,
  Headphones,
  LayoutDashboard,
  Library,
  LogOut,
  Mic,
  Settings,
  TrendingUp,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/dashboard", code: "01", label: "Сегодня", icon: LayoutDashboard },
  { href: "/path", code: "02", label: "Программа", icon: Compass },
  { href: "/speaking", code: "03", label: "Разговор", icon: Mic },
  { href: "/listening", code: "04", label: "Аудирование", icon: Headphones },
  { href: "/vocabulary", code: "05", label: "Словарь", icon: Library },
  { href: "/progress", code: "06", label: "Прогресс", icon: TrendingUp },
  { href: "/settings", code: "07", label: "Настройки", icon: Settings },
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
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F1EFE9] text-[#171717]">
      {/* Desktop Swiss Editorial Rail */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[#171717] bg-[#F1EFE9]">
        {/* Brand Masthead */}
        <div className="border-b border-[#171717] px-5 py-5 bg-[#1937E8] text-[#F1EFE9]">
          <Link href="/dashboard" className="block">
            <div className="flex items-baseline justify-between">
              <span className="font-editorial italic text-4xl leading-none tracking-tight">
                Parla
              </span>
              <span className="font-mono-tech text-[10px] uppercase tracking-widest border border-[#F1EFE9]/60 px-1.5 py-0.5">
                v2.0
              </span>
            </div>
            <div className="mt-2 font-mono-tech text-[10px] uppercase tracking-widest text-[#E5EB3C]">
              {language ? `${language === "ES" ? "ESPAÑOL" : "ENGLISH"} // CEFR ${cefr || "A1"}` : "LANGUAGE SYSTEM"}
            </div>
          </Link>
        </div>

        {/* Indexed Navigation */}
        <nav className="flex-1 divide-y divide-[#171717]/15 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href === "/path" && pathname.startsWith("/lessons"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-5 py-3.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#E5EB3C] text-[#171717] font-semibold"
                    : "text-[#171717] hover:bg-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="font-mono-tech text-[11px] opacity-60">
                    {item.code}
                  </span>
                  <span>{item.label}</span>
                </span>
                <Icon className="w-4 h-4 shrink-0" />
              </Link>
            );
          })}
        </nav>

        {/* Bottom Utility Block */}
        <div className="border-t border-[#171717] bg-white">
          <Link
            href="/placement"
            className="flex items-center justify-between px-5 py-3 border-b border-[#171717]/20 font-mono-tech text-[11px] uppercase tracking-wider text-[#1937E8] hover:bg-[#1937E8] hover:text-[#F1EFE9] transition-colors"
          >
            <span>Диагностика</span>
            <span>→</span>
          </Link>
          <div className="flex items-center justify-between px-5 py-3">
            <div className="min-w-0">
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#52504B]">
                Участник
              </div>
              <div className="text-xs font-semibold truncate">
                {userName || "Аккаунт"}
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Выйти"
              className="p-2 border border-[#171717] hover:bg-[#171717] hover:text-[#F1EFE9] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#1937E8] text-[#F1EFE9] border-b border-[#171717]">
        <Link href="/dashboard" className="flex items-baseline gap-2">
          <span className="font-editorial italic text-2xl leading-none">
            Parla
          </span>
          {language && (
            <span className="font-mono-tech text-[10px] uppercase tracking-widest bg-[#E5EB3C] text-[#171717] px-1.5 py-0.5 font-semibold">
              {language}·{cefr || "A1"}
            </span>
          )}
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="p-1.5 border border-[#F1EFE9]/50 text-[#F1EFE9]"
            aria-label="Настройки"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            onClick={handleLogout}
            className="p-1.5 border border-[#F1EFE9]/50 text-[#F1EFE9]"
            aria-label="Выйти"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F1EFE9] border-t border-[#171717] grid grid-cols-5 divide-x divide-[#171717]/20">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href === "/path" && pathname.startsWith("/lessons"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-mono-tech uppercase tracking-tight ${
                active
                  ? "bg-[#E5EB3C] text-[#171717] font-semibold"
                  : "text-[#52504B]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
