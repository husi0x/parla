"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RetroWindow } from "@/components/RetroWindow";

export default function RegisterPage() {
  const router = useRouter();
  const [inviteCode, setInviteCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [learningGoals, setLearningGoals] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode,
          name,
          email,
          password,
          language,
          learningGoals,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Ошибка регистрации");
        return;
      }
      router.push(data.redirectTo || "/placement");
      router.refresh();
    } catch {
      setError("Сетевая ошибка. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="entry-screen min-h-screen bg-[#F1EFE9] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Expressive Onboarding Column */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#E7A8C6]/45 border-r border-[#171717] p-10 flex-col justify-between bg-halftone-paper">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-editorial italic text-3xl text-[#171717]">
            Parla
          </Link>
          <span className="font-mono-tech text-[10px] uppercase tracking-widest border border-[#171717] bg-[#E5EB3C] px-2 py-0.5 font-semibold">
            INVITE ONLY
          </span>
        </div>

        <div className="space-y-5 my-6">
          <div className="border border-[#171717] bg-white hard-offset overflow-hidden">
            <img
              src="/art/sculpture-dialogue-pink.webp"
              alt="Classical sculpture print in dusty pink and burgundy"
              className="w-full h-auto block"
            />
          </div>
          <div className="space-y-2">
            <div className="font-mono-tech text-[11px] uppercase tracking-widest text-[#80254A]">
              // ЭТАП 01 → ДИАГНОСТИКА
            </div>
            <p className="font-editorial text-3xl leading-tight text-[#171717]">
              Выберите язык и пройдите честную оценку 6 навыков.
            </p>
          </div>
        </div>

        <div className="font-mono-tech text-[11px] text-[#52504B]">
          Прогресс и словарь каждого участника полностью изолированы.
        </div>
      </div>

      {/* Right Form + Expressive Language Selection */}
      <div className="lg:col-span-7 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-lg">
          <Link href="/" className="lg:hidden flex h-24 border border-[#171717] mb-4 bg-[#E7A8C6] text-[#80254A]">
            <span className="flex flex-col justify-between p-3 flex-1">
              <span className="font-editorial italic text-4xl leading-none">Parla</span>
              <span className="font-mono-tech text-[10px] tracking-widest">02 / РЕГИСТРАЦИЯ</span>
            </span>
            <span className="w-1/2 overflow-hidden border-l border-[#171717]">
              <img src="/art/sculpture-dialogue-pink.webp" alt="" className="w-full h-full object-cover scale-[2.4] object-[center_14%]" />
            </span>
          </Link>
          <RetroWindow title="Регистрация" tag="Шаг 1" accent="cobalt">
            <form onSubmit={onSubmit} className="p-4 sm:p-8 space-y-5 bg-white">
              <div>
                <h1 className="font-editorial text-4xl leading-none text-[#171717]">
                  Регистрация по приглашению
                </h1>
                <p className="text-sm text-[#52504B] mt-2">
                  После создания профиля сразу откроется адаптивная диагностика.
                </p>
              </div>

              {/* Expressive Language Specimen Selector */}
              <div>
                <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-2">
                  01 · Выберите язык обучения
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setLanguage("EN")}
                    className={`min-w-0 text-left p-2.5 sm:p-4 border border-[#171717] transition-colors cursor-pointer ${
                      language === "EN"
                        ? "bg-[#1937E8] text-[#F1EFE9] hard-offset-sm"
                        : "bg-[#F1EFE9]/50 text-[#171717] hover:bg-[#F1EFE9]"
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-1 font-mono-tech text-[10px] uppercase sm:tracking-widest mb-1">
                      <span>TRACK_EN</span>
                      {language === "EN" && (
                        <span className="bg-[#E5EB3C] text-[#171717] px-1.5 py-0.5 font-semibold">
                          ВЫБРАН
                        </span>
                      )}
                    </div>
                    <div className="font-editorial text-2xl">English</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      CEFR A0–C1 · Подкасты и речь
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLanguage("ES")}
                    className={`min-w-0 text-left p-2.5 sm:p-4 border border-[#171717] transition-colors cursor-pointer ${
                      language === "ES"
                        ? "bg-[#80254A] text-[#F1EFE9] hard-offset-sm"
                        : "bg-[#F1EFE9]/50 text-[#171717] hover:bg-[#F1EFE9]"
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-1 font-mono-tech text-[10px] uppercase sm:tracking-widest mb-1">
                      <span>TRACK_ES</span>
                      {language === "ES" && (
                        <span className="bg-[#E5EB3C] text-[#171717] px-1.5 py-0.5 font-semibold">
                          ВЫБРАН
                        </span>
                      )}
                    </div>
                    <div className="font-editorial text-2xl">Español</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      CEFR A0–C1 · С нуля до C1
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1">
                    Код приглашения
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="LINGO-USER-1"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2.5 font-mono-tech text-sm uppercase tracking-wider focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1">
                    Имя
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ваше имя"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1">
                    Пароль (8+ симв.)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1">
                  Цель обучения (необязательно)
                </label>
                <input
                  type="text"
                  value={learningGoals}
                  onChange={(e) => setLearningGoals(e.target.value)}
                  placeholder="Понимать фильмы, подкасты и свободно говорить"
                  className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                />
              </div>

              {error && (
                <div className="text-xs font-medium text-[#80254A] bg-[#E7A8C6]/35 border border-[#80254A] px-3.5 py-2.5">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full border border-[#171717] bg-[#E5EB3C] text-[#171717] py-3 font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset-sm hover:bg-[#1937E8] hover:text-[#F1EFE9] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading ? "СОЗДАЁМ ПРОФИЛЬ..." : "ПЕРЕЙТИ К ДИАГНОСТИКЕ →"}
              </button>

              <p className="text-center text-xs text-[#52504B] pt-2 border-t border-[#171717]/15">
                Уже есть аккаунт?{" "}
                <Link
                  href="/login"
                  className="text-[#1937E8] font-semibold underline underline-offset-4"
                >
                  Войти
                </Link>
              </p>
            </form>
          </RetroWindow>
        </div>
      </div>
    </div>
  );
}
