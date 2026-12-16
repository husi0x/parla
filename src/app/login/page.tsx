"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RetroWindow } from "@/components/RetroWindow";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Ошибка входа");
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Сетевая ошибка. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="entry-screen min-h-screen bg-[#F1EFE9] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Expressive Editorial Poster */}
      <div className="hidden lg:flex lg:col-span-6 bg-[#1937E8] text-[#F1EFE9] border-r border-[#171717] p-12 flex-col justify-between bg-halftone-cobalt">
        <div className="flex items-center justify-between font-mono-tech text-xs uppercase tracking-widest">
          <Link href="/" className="font-editorial italic text-3xl normal-case tracking-normal">
            Parla
          </Link>
          <span className="bg-[#E5EB3C] text-[#171717] px-2 py-0.5 font-semibold">
            AUTH // SESSION
          </span>
        </div>

        <div className="max-w-md mx-auto w-full my-8">
          <div className="border border-[#171717] bg-[#F1EFE9] hard-offset overflow-hidden">
            <img
              src="/art/archive-fragment-yellow.webp"
              alt="Classical marble fragment with cobalt and acid yellow modernist geometry"
              className="w-full h-auto block"
            />
          </div>
        </div>

        <div className="font-mono-tech text-[11px] uppercase tracking-widest opacity-80 flex justify-between">
          <span>CEFR A0–C1 · EN / ES</span>
          <span>FSRS MEMORY ENGINE</span>
        </div>
      </div>

      {/* Right Login Window */}
      <div className="lg:col-span-6 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          <Link href="/" className="lg:hidden flex h-24 border border-[#171717] mb-4 bg-[#1937E8] text-[#F1EFE9]">
            <span className="flex flex-col justify-between p-3 flex-1">
              <span className="font-editorial italic text-4xl leading-none">Parla</span>
              <span className="font-mono-tech text-[10px] tracking-widest">01 / ВХОД</span>
            </span>
            <span className="w-1/2 overflow-hidden border-l border-[#171717]">
              <img src="/art/hero-bust-cobalt.webp" alt="" className="w-full h-full object-cover object-[center_30%]" />
            </span>
          </Link>
          <RetroWindow title="Вход в Parla" accent="acid">
            <div className="p-4 sm:p-8 space-y-6 bg-white">
              <div>
                <h1 className="font-editorial text-4xl leading-none text-[#171717]">
                  Вход
                </h1>
                <p className="text-sm text-[#52504B] mt-2">
                  Войдите, чтобы продолжить программу и повторение FSRS.
                </p>
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
                  />
                </div>

                <div>
                  <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                    Пароль
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1937E8]"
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
                  className="w-full border border-[#171717] bg-[#1937E8] text-[#F1EFE9] py-3 font-mono-tech text-xs font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {loading ? "ВХОД..." : "ВОЙТИ В PARLA →"}
                </button>
              </form>

              <p className="text-center text-xs text-[#52504B] pt-2 border-t border-[#171717]/15">
                Есть код приглашения?{" "}
                <Link
                  href="/register"
                  className="text-[#1937E8] font-semibold underline underline-offset-4"
                >
                  Создать аккаунт
                </Link>
              </p>
            </div>
          </RetroWindow>
        </div>
      </div>
    </div>
  );
}
