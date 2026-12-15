"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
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
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Настройки</h1>
          <p className="text-sm text-slate-500 mt-1">
            Переключение языка, персональные цели и коды приглашений для второго пользователя.
          </p>
        </div>

        <form
          onSubmit={saveProfile}
          className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Имя
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Активный язык обучения (прогресс по языкам хранится отдельно)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(["EN", "ES"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`py-2.5 rounded-xl border text-sm font-medium cursor-pointer ${
                    language === lang
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-stone-300 bg-white text-slate-700"
                  }`}
                >
                  {lang === "EN" ? "English" : "Español"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Дневная цель (мин)
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Скорость озвучивания ({preferredVoiceRate}x)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={preferredVoiceRate}
                onChange={(e) => setPreferredVoiceRate(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Интересы (используются ИИ при подборе примеров и подкастов)
            </label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="Фильмы, технологии, путешествия, музыка..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Учебные цели
            </label>
            <textarea
              rows={2}
              value={learningGoals}
              onChange={(e) => setLearningGoals(e.target.value)}
              placeholder="Уверенно говорить с носителями, смотреть фильмы без субтитров..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>

          {savedMsg && (
            <div className="text-xs text-emerald-700 font-medium">{savedMsg}</div>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
          >
            Сохранить настройки
          </button>
        </form>

        {/* Invite Codes */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Коды приглашений
              </h2>
              <p className="text-xs text-slate-500">
                Поделитесь кодом со вторым пользователем для независимой регистрации.
              </p>
            </div>
            <button
              type="button"
              onClick={createInvite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Новый код
            </button>
          </div>

          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-xl border border-stone-200 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900">
                    {inv.code}
                  </span>
                  {inv.label && (
                    <span className="text-slate-500 ml-2">{inv.label}</span>
                  )}
                </div>
                <span className="text-slate-500">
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
