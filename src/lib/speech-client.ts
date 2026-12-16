"use client";

let player: HTMLAudioElement | undefined;
let pending: AbortController | undefined;

export function speakText(
  text: string,
  language: "EN" | "ES",
  rate?: number,
  onEnd?: () => void
) {
  if (typeof window === "undefined") return;
  stopSpeaking();
  const audio = player ??= new Audio();
  // Unlock the same element during the original tap in iOS WebViews.
  audio.src = "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";
  void audio.play().catch(() => {});
  const controller = new AbortController();
  pending = controller;
  const finish = (fallback: boolean) => {
    if (pending !== controller) return;
    stopSpeaking();
    if (fallback) speakLocal(text, language, rate, onEnd);
    else onEnd?.();
  };
  void fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language }),
    signal: controller.signal,
  }).then(async response => {
    if (!response.ok) throw new Error("TTS unavailable");
    const blob = await response.blob();
    // WebKit can reject an otherwise valid MP3 behind a blob URL.
    const source = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (controller.signal.aborted) return;
    audio.src = source;
    const speed = rate ?? (Number(response.headers.get("x-voice-rate")) || 1);
    audio.defaultPlaybackRate = audio.playbackRate = Math.max(.6, Math.min(1.4, speed));
    audio.preservesPitch = true;
    audio.onended = () => finish(false);
    audio.onerror = () => finish(true);
    await audio.play();
  }).catch(() => finish(true));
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
    params.onError?.("Браузер не поддерживает голосовой ввод (Web Speech API). Используйте Chrome/Edge/Safari.");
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
