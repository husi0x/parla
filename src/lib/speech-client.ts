"use client";

let player: HTMLAudioElement | undefined;
let pending: AbortController | undefined;
const clientAudioCache = new Map<string, { dataUrl: string; defaultRate: number }>();

function playDataUrl(
  audio: HTMLAudioElement,
  dataUrl: string,
  speed: number,
  onDone: (fallback: boolean) => void
) {
  audio.src = dataUrl;
  audio.defaultPlaybackRate = audio.playbackRate = Math.max(0.6, Math.min(1.4, speed));
  audio.preservesPitch = true;
  audio.onended = () => onDone(false);
  audio.onerror = () => onDone(true);
  void audio.play().catch(() => onDone(true));
}

export function clearSpeechClientCache() {
  clientAudioCache.clear();
}

export function speakText(
  text: string,
  language: "EN" | "ES",
  rate?: number,
  onEnd?: () => void,
  voice?: string
) {
  if (typeof window === "undefined") return;
  const clean = text.trim();
  if (!clean) return;

  stopSpeaking();
  const audio = (player ??= new Audio());

  const cacheKey = `${language}:${voice ?? "default"}:${clean}`;
  const cached = clientAudioCache.get(cacheKey);
  if (cached) {
    const controller = new AbortController();
    pending = controller;
    const finish = (fallback: boolean) => {
      if (pending !== controller) return;
      stopSpeaking();
      if (fallback) speakLocal(clean, language, rate ?? cached.defaultRate, onEnd);
      else onEnd?.();
    };
    playDataUrl(audio, cached.dataUrl, rate ?? cached.defaultRate, finish);
    return;
  }

  // Unlock the same element during the original tap in iOS WebViews.
  audio.src =
    "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";
  void audio.play().catch(() => {});

  const controller = new AbortController();
  pending = controller;
  const finish = (fallback: boolean) => {
    if (pending !== controller) return;
    stopSpeaking();
    if (fallback) speakLocal(clean, language, rate, onEnd);
    else onEnd?.();
  };

  void fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: clean, language, ...(voice ? { voice } : {}) }),
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`TTS HTTP ${response.status}`);
      const blob = await response.blob();
      // WebKit can reject an otherwise valid MP3 behind a blob URL.
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      if (controller.signal.aborted) return;

      const defaultRate = Number(response.headers.get("x-voice-rate")) || 1;
      if (clientAudioCache.size >= 80) {
        const oldestKey = clientAudioCache.keys().next().value;
        if (oldestKey) clientAudioCache.delete(oldestKey);
      }
      clientAudioCache.set(cacheKey, { dataUrl, defaultRate });

      playDataUrl(audio, dataUrl, rate ?? defaultRate, finish);
    })
    .catch((err) => {
      // Do NOT fall back to robotic speechSynthesis if user simply cancelled/clicked another phrase
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      finish(true);
    });
}

function speakLocal(
  text: string,
  language: "EN" | "ES",
  rate = 1.0,
  onEnd?: () => void
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const langPrefix = language === "ES" ? "es" : "en";
  utterance.lang = language === "ES" ? "es-ES" : "en-US";
  utterance.rate = Math.max(0.6, Math.min(1.4, rate));

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith(langPrefix) &&
        (v.name.includes("Natural") ||
          v.name.includes("Google") ||
          v.name.includes("Samantha") ||
          v.name.includes("Monica"))
    ) || voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));

  if (preferred) {
    utterance.voice = preferred;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  pending?.abort();
  pending = undefined;
  if (player) {
    player.onended = player.onerror = null;
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoiceRecognition(params: {
  language: "EN" | "ES";
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (err: string) => void;
  onEnd?: () => void;
}): (() => void) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    params.onError?.(
      "Браузер не поддерживает голосовой ввод (Web Speech API). Используйте Chrome/Edge/Safari."
    );
    return null;
  }

  const rec = new Ctor();
  rec.lang = params.language === "ES" ? "es-ES" : "en-US";
  rec.interimResults = true;
  rec.continuous = false;

  rec.onresult = (event) => {
    let full = "";
    let hasFinal = false;
    for (let i = 0; i < event.results.length; i++) {
      const res = event.results[i];
      if (res[0]) full += res[0].transcript;
      if (res.isFinal) hasFinal = true;
    }
    params.onTranscript(full.trim(), hasFinal);
  };

  rec.onerror = (ev) => {
    params.onError?.(ev.error || "Ошибка распознавания речи");
  };

  rec.onend = () => {
    params.onEnd?.();
  };

  rec.start();
  return () => {
    try {
      rec.stop();
    } catch {
      // ignore
    }
  };
}
