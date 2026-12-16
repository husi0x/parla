export function prefetchSpeech(
  language: "EN" | "ES",
  texts: Array<string | undefined | null>,
  voice?: string | null
) {
  const speakUrl = process.env.PARLA_TTS_URL;
  if (!speakUrl) return;

  const clean = Array.from(
    new Set(
      texts
        .map((t) => (t ?? "").trim())
        .filter((t) => t.length > 0 && t.length <= 2500)
    )
  ).slice(0, 14);

  if (clean.length === 0) return;

  const prefetchUrl = speakUrl.replace(/\/speak\/?$/, "/prefetch");
  void fetch(prefetchUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language,
      texts: clean,
      ...(voice && voice !== "auto" ? { voice } : {}),
    }),
    signal: AbortSignal.timeout(2000),
  }).catch(() => {});
}
