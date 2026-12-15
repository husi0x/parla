"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  BookOpen,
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
  { href: "/dashboard", label: "Сегодня", icon: LayoutDashboard },
  { href: "/path", label: "Программа", icon: Compass },
  { href: "/speaking", label: "Разговор", icon: Mic },
  { href: "/listening", label: "Аудирование", icon: Headphones },
  { href: "/vocabulary", label: "Словарь", icon: Library },
  { href: "/progress", label: "Прогресс", icon: TrendingUp },
  { href: "/settings", label: "Настройки", icon: Settings },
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
    <div className="min-h-screen flex flex-col md:flex-row bg-[#fafaf9]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-stone-200 bg-white px-4 py-6">
        <div className="flex items-center justify-between px-2 mb-8">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white font-bold text-sm">
              P
            </span>
            <span className="font-semibold tracking-tight text-slate-900">
              Parla
            </span>
          </Link>
          {language && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-stone-100 text-slate-700 border border-stone-200">
              {language} · {cefr || "A1"}
            </span>
          )}
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href === "/path" && pathname.startsWith("/lessons"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-stone-100 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-stone-200 space-y-2">
          <Link
            href="/placement"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-stone-100"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Диагностика уровня
          </Link>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-xs font-medium text-slate-700 truncate">
              {userName || "Аккаунт"}
            </span>
            <button
              onClick={handleLogout}
              title="Выйти"
              className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-white/95 backdrop-blur border-b border-stone-200">
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white font-bold text-xs">
            P
          </span>
          <span className="font-semibold text-sm text-slate-900">Parla</span>
        </Link>
        <div className="flex items-center gap-2">
          {language && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-stone-100 text-slate-700 border border-stone-200">
              {language} · {cefr || "A1"}
            </span>
          )}
          <button
            onClick={handleLogout}
            className="p-1.5 text-slate-500 hover:text-slate-800"
            aria-label="Выйти"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-20 md:pb-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-stone-200 flex justify-around py-1.5 px-1">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium ${
                active ? "text-slate-900" : "text-slate-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
