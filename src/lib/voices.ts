export interface VoiceOption {
  id: string;
  language: "EN" | "ES";
  label: string;
  accent: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "en-US-AndrewNeural",
    language: "EN",
    label: "Andrew",
    accent: "US English (нейтральный)",
  },
  {
    id: "en-GB-RyanNeural",
    language: "EN",
    label: "Ryan",
    accent: "UK English (британский)",
  },
  {
    id: "en-US-AvaNeural",
    language: "EN",
    label: "Ava",
    accent: "US English (женский)",
  },
  {
    id: "en-GB-SoniaNeural",
    language: "EN",
    label: "Sonia",
    accent: "UK English (женский)",
  },
  {
    id: "es-ES-AlvaroNeural",
    language: "ES",
    label: "Álvaro",
    accent: "Испания (мужской)",
  },
  {
    id: "es-MX-JorgeNeural",
    language: "ES",
    label: "Jorge",
    accent: "Мексика (мужской)",
  },
  {
    id: "es-ES-ElviraNeural",
    language: "ES",
    label: "Elvira",
    accent: "Испания (женский)",
  },
];

export const DEFAULT_VOICE_BY_LANG: Record<"EN" | "ES", string> = {
  EN: "en-US-AndrewNeural",
  ES: "es-ES-AlvaroNeural",
};

export function resolveVoiceForLanguage(
  language: "EN" | "ES",
  preferredVoice?: string | null
): string {
  if (!preferredVoice || preferredVoice === "auto") {
    return DEFAULT_VOICE_BY_LANG[language];
  }
  const match = VOICE_OPTIONS.find(
    (v) => v.id === preferredVoice && v.language === language
  );
  return match ? match.id : DEFAULT_VOICE_BY_LANG[language];
}
