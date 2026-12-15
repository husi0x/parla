"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconPlus } from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";

interface Invite {
  id: string;
  code: string;
  label: string | null;
  usedCount: number;
  maxUses: number;
}

export default function SettingsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(20);
  const [preferredVoiceRate, setPreferredVoiceRate] = useState(1.0);
  const [interests, setInterests] = useState("");
  const [learningGoals, setLearningGoals] = useState("");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function loadAll() {
    const [meRes, invRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/invites"),
    ]);
    if (meRes.status === 401) {
      router.push("/login");
      return;
    }
    const me = await meRes.json();
    if (me.user) {
      setName(me.user.name || "");
      const p = me.user.activeProfile;
      if (p) {
        setLanguage(p.language);
        setDailyGoalMinutes(p.dailyGoalMinutes || 20);
        setPreferredVoiceRate(p.preferredVoiceRate || 1.0);
        setInterests(p.interests || "");
        setLearningGoals(p.learningGoals || "");
      }
    }
    if (invRes.ok) {
      const inv = await invRes.json();
      setInvites(inv.invites || []);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        language,
        dailyGoalMinutes,
        preferredVoiceRate,
        interests,
        learningGoals,
      }),
    });
    if (res.ok) {
      setSavedMsg("Настройки сохранены.");
      router.refresh();
    }
  }

  async function createInvite() {
    const res = await fetch("/api/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ maxUses: 1 }),
    });
    if (res.ok) {
      loadAll();
    }
  }

  return (
    <AppShell userName={name} language={language}>
      <div className="max-w-2xl space-y-8">
        <div className="border-b border-[#171717] pb-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
            Профиль и приглашения
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl leading-none text-[#171717] mt-1">
            Настройки
          </h1>
        </div>

        <form
          onSubmit={saveProfile}
          className="border border-[#171717] bg-white p-6 space-y-5"
        >
          <div>
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
              Имя
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
            />
          </div>

          <div>
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-2">
              Активный язык (прогресс хранится раздельно)
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["EN", "ES"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`py-3 border border-[#171717] font-editorial text-2xl cursor-pointer transition-colors ${
                    language === lang
                      ? lang === "EN"
                        ? "bg-[#1937E8] text-[#F1EFE9] hard-offset-sm"
                        : "bg-[#80254A] text-[#F1EFE9] hard-offset-sm"
                      : "bg-[#F1EFE9]/50 text-[#171717]"
                  }`}
                >
                  {lang === "EN" ? "English" : "Español"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                Дневная цель (мин)
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 font-mono-tech text-sm"
              />
            </div>
            <div>
              <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                Скорость речи ({preferredVoiceRate}x)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={preferredVoiceRate}
                onChange={(e) => setPreferredVoiceRate(Number(e.target.value))}
                className="w-full mt-3 accent-[#1937E8]"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
              Интересы (для примеров и подкастов)
            </label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="Фильмы, технологии, путешествия, музыка..."
              className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
            />
          </div>

          <div>
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
              Учебные цели
            </label>
            <textarea
              rows={2}
              value={learningGoals}
              onChange={(e) => setLearningGoals(e.target.value)}
              placeholder="Уверенно говорить с носителями, смотреть фильмы без субтитров..."
              className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
            />
          </div>

          {savedMsg && (
            <div className="font-mono-tech text-xs text-[#1937E8] font-semibold">
              ✓ {savedMsg}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center justify-center h-10 px-6 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] cursor-pointer transition-colors w-full sm:w-auto"
          >
            Сохранить настройки
          </button>
        </form>

        {/* Invite Codes */}
        <div className="border border-[#171717] bg-white">
          <div className="border-b border-[#171717] bg-[#F1EFE9] px-5 py-3 flex items-center justify-between">
            <span className="font-mono-tech text-[11px] uppercase tracking-widest font-semibold">
              КОДЫ ПРИГЛАШЕНИЙ
            </span>
            <button
              type="button"
              onClick={createInvite}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 border border-[#171717] bg-[#E5EB3C] text-[#171717] font-mono-tech text-[11px] leading-none font-semibold uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] cursor-pointer whitespace-nowrap"
            >
              <IconPlus size={13} /> <span>Новый код</span>
            </button>
          </div>

          <div className="divide-y divide-[#171717]/15">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between px-5 py-3 text-xs"
              >
                <div>
                  <span className="font-mono-tech font-semibold text-[#171717]">
                    {inv.code}
                  </span>
                  {inv.label && (
                    <span className="text-[#52504B] ml-2">{inv.label}</span>
                  )}
                </div>
                <span className="font-mono-tech text-[#52504B]">
                  {inv.usedCount} / {inv.maxUses}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
