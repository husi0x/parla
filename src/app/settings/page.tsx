"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconAudio, IconPlus, IconSend } from "@/components/icons/ParlaIcons";
import { AppShell } from "@/components/AppShell";
import {
  clearSpeechClientCache,
  speakText,
  stopSpeaking,
} from "@/lib/speech-client";
import { VOICE_OPTIONS } from "@/lib/voices";

interface Invite {
  id: string;
  code: string;
  label: string | null;
  usedCount: number;
  maxUses: number;
}

const VOICE_SAMPLE: Record<"EN" | "ES", string> = {
  EN: "Hello! Let's practice natural English together at your own pace.",
  ES: "¡Hola! Vamos a practicar español natural juntos a tu ritmo.",
};

const REMINDER_HOURS = Array.from({ length: 15 }, (_, idx) => idx + 8); // 08:00–22:00 MSK

export default function SettingsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<"EN" | "ES">("EN");
  const [cefr, setCefr] = useState<string | undefined>(undefined);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(20);
  const [preferredVoiceRate, setPreferredVoiceRate] = useState(1.0);
  const [preferredVoice, setPreferredVoice] = useState("auto");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [dailyReminderHour, setDailyReminderHour] = useState<string>("");
  const [interests, setInterests] = useState("");
  const [learningGoals, setLearningGoals] = useState("");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pingLoading, setPingLoading] = useState(false);
  const [pingStatus, setPingStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);

  async function loadAll() {
    const [settingsRes, invRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/invites"),
    ]);
    if (settingsRes.status === 401) {
      router.push("/login");
      return;
    }
    if (settingsRes.ok) {
      const data = await settingsRes.json();
      if (data.user) {
        setName(data.user.name || "");
      }
      const p = data.profile;
      if (p) {
        setLanguage(p.language);
        setCefr(p.overallCefr);
        setDailyGoalMinutes(p.dailyGoalMinutes || 20);
        setPreferredVoiceRate(p.preferredVoiceRate || 1.0);
        setPreferredVoice(p.preferredVoice || "auto");
        setTelegramChatId(p.telegramChatId || "");
        setDailyReminderHour(
          p.dailyReminderHour !== null && p.dailyReminderHour !== undefined
            ? String(p.dailyReminderHour)
            : ""
        );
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
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLanguageSelect(nextLang: "EN" | "ES") {
    setLanguage(nextLang);
    if (
      preferredVoice !== "auto" &&
      !VOICE_OPTIONS.some(
        (v) => v.id === preferredVoice && v.language === nextLang
      )
    ) {
      setPreferredVoice("auto");
    }
  }

  function previewVoice(voiceId: string) {
    setPreviewingVoice(voiceId);
    speakText(
      VOICE_SAMPLE[language],
      language,
      preferredVoiceRate,
      () => setPreviewingVoice(null),
      voiceId === "auto" ? undefined : voiceId
    );
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          language,
          dailyGoalMinutes,
          preferredVoiceRate,
          preferredVoice,
          telegramChatId: telegramChatId.trim() || null,
          dailyReminderHour:
            dailyReminderHour === "" ? null : Number(dailyReminderHour),
          interests,
          learningGoals,
        }),
      });
      if (res.ok) {
        clearSpeechClientCache();
        setSavedMsg("Настройки сохранены.");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function sendTelegramTestPing() {
    setPingStatus(null);
    const trimmedChatId = telegramChatId.trim();
    if (!trimmedChatId) {
      setPingStatus({
        ok: false,
        text: "Укажите Telegram Chat ID перед отправкой тестового пинга.",
      });
      return;
    }

    setPingLoading(true);
    try {
      // Save Telegram fields first so the test ping uses the latest values
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegramChatId: trimmedChatId,
          dailyReminderHour:
            dailyReminderHour === "" ? null : Number(dailyReminderHour),
        }),
      });

      const res = await fetch("/api/telegram/send-daily", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPingStatus({
          ok: false,
          text: data.error || `Ошибка сервера (HTTP ${res.status})`,
        });
        return;
      }
      if (data.sent > 0) {
        setPingStatus({
          ok: true,
          text: "Тестовое напоминание отправлено в Telegram.",
        });
      } else {
        setPingStatus({
          ok: false,
          text:
            (Array.isArray(data.errors) && data.errors[0]) ||
            "Не удалось отправить сообщение. Убедитесь, что вы запустили @eng_os_bot.",
        });
      }
    } catch {
      setPingStatus({
        ok: false,
        text: "Сетевая ошибка при отправке тестового пинга.",
      });
    } finally {
      setPingLoading(false);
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

  const languageVoices = VOICE_OPTIONS.filter((v) => v.language === language);

  return (
    <AppShell userName={name} language={language} cefr={cefr}>
      <div className="max-w-2xl space-y-8">
        <div className="border-b border-[#171717] pb-5">
          <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#1937E8] font-semibold">
            Профиль, голос и напоминания
          </div>
          <h1 className="section-title mt-1.5">Настройки</h1>
        </div>

        <form
          onSubmit={saveProfile}
          className="border border-[#171717] bg-white p-5 sm:p-6 space-y-6"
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
                  onClick={() => handleLanguageSelect(lang)}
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
                Скорость речи ({preferredVoiceRate.toFixed(2)}×)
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

          {/* Voice & Accent Picker */}
          <div className="border-t border-[#171717]/20 pt-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] font-semibold">
                Голос и акцент ({language})
              </label>
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#52504B]">
                Azure Neural TTS
              </span>
            </div>

            <div className="border border-[#171717] divide-y divide-[#171717]/20">
              <div
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                  preferredVoice === "auto" ? "bg-[#E5EB3C]/40" : "bg-[#F1EFE9]/30"
                }`}
              >
                <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                  <input
                    type="radio"
                    name="preferredVoice"
                    value="auto"
                    checked={preferredVoice === "auto"}
                    onChange={() => setPreferredVoice("auto")}
                    className="accent-[#1937E8] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#171717]">
                      Авто (по умолчанию)
                    </div>
                    <div className="text-xs text-[#52504B]">
                      {language === "EN"
                        ? "Andrew · US English"
                        : "Álvaro · Испания"}
                    </div>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => previewVoice("auto")}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 border border-[#171717] bg-white text-[#171717] font-mono-tech text-[10px] uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] transition-colors cursor-pointer shrink-0"
                >
                  <IconAudio size={13} />
                  <span>{previewingVoice === "auto" ? "Звучит..." : "Прослушать"}</span>
                </button>
              </div>

              {languageVoices.map((voice) => {
                const selected = preferredVoice === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                      selected ? "bg-[#E5EB3C]/40" : "bg-white"
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                      <input
                        type="radio"
                        name="preferredVoice"
                        value={voice.id}
                        checked={selected}
                        onChange={() => setPreferredVoice(voice.id)}
                        className="accent-[#1937E8] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#171717]">
                          {voice.label}
                        </div>
                        <div className="text-xs text-[#52504B] truncate">
                          {voice.accent}
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => previewVoice(voice.id)}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 border border-[#171717] bg-white text-[#171717] font-mono-tech text-[10px] uppercase tracking-wider hover:bg-[#1937E8] hover:text-[#F1EFE9] transition-colors cursor-pointer shrink-0"
                    >
                      <IconAudio size={13} />
                      <span>
                        {previewingVoice === voice.id ? "Звучит..." : "Прослушать"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Telegram Reminders */}
          <div className="border-t border-[#171717]/20 pt-5 space-y-3.5">
            <div>
              <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] font-semibold">
                Telegram-напоминания (@eng_os_bot)
              </div>
              <p className="text-xs text-[#52504B] mt-1 leading-relaxed">
                Узнайте свой Chat ID через{" "}
                <span className="font-mono-tech text-[#171717]">@userinfobot</span>{" "}
                и нажмите <span className="font-mono-tech text-[#171717]">/start</span>{" "}
                в боте <span className="font-mono-tech text-[#171717]">@eng_os_bot</span>,
                чтобы получать ежедневные напоминания о словах FSRS и следующем уроке.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                  Telegram Chat ID
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="Например, 123456789"
                  className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 font-mono-tech text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#171717] mb-1.5">
                  Время напоминания (МСК)
                </label>
                <select
                  value={dailyReminderHour}
                  onChange={(e) => setDailyReminderHour(e.target.value)}
                  className="w-full border border-[#171717] bg-[#F1EFE9]/50 px-3.5 py-2.5 font-mono-tech text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1937E8]"
                >
                  <option value="">Выключено</option>
                  {REMINDER_HOURS.map((h) => (
                    <option key={h} value={String(h)}>
                      {String(h).padStart(2, "0")}:00 МСК
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={pingLoading}
                onClick={sendTelegramTestPing}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 border border-[#171717] bg-[#F1EFE9] text-[#171717] font-mono-tech text-[11px] leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <IconSend size={13} />
                <span>{pingLoading ? "Отправка..." : "Тестовый пинг"}</span>
              </button>

              {pingStatus && (
                <span
                  className={`font-mono-tech text-xs ${
                    pingStatus.ok ? "text-[#1937E8] font-semibold" : "text-[#80254A]"
                  }`}
                >
                  {pingStatus.ok ? "✓ " : "! "}
                  {pingStatus.text}
                </span>
              )}
            </div>
          </div>

          <div className="border-t border-[#171717]/20 pt-5 space-y-5">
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
          </div>

          {savedMsg && (
            <div className="font-mono-tech text-xs text-[#1937E8] font-semibold">
              ✓ {savedMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center h-10 px-6 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs leading-none font-semibold uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] disabled:opacity-50 cursor-pointer transition-colors w-full sm:w-auto"
          >
            {saving ? "Сохраняем..." : "Сохранить настройки"}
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
