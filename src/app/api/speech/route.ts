import { getCurrentUser } from "@/lib/auth";
import { resolveVoiceForLanguage } from "@/lib/voices";
import { z } from "zod";

const input = z.object({
  text: z.string().trim().min(1).max(3000),
  language: z.enum(["EN", "ES"]),
  voice: z.string().trim().max(64).optional(),
});

let activeRequests = 0;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.activeProfile) return new Response(null, { status: 401 });
  const url = process.env.PARLA_TTS_URL;
  if (!url) return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length")) > 24000) {
    return new Response(null, { status: 413 });
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  if (activeRequests >= 8) return new Response(null, { status: 429 });

  activeRequests++;
  try {
    const signal = AbortSignal.any([
      request.signal,
      AbortSignal.timeout(20000),
    ]);
    const resolvedVoice = resolveVoiceForLanguage(
      parsed.data.language,
      parsed.data.voice ?? user.activeProfile.preferredVoice
    );
    const response = await fetch(url, {
      method: "POST",
      body: JSON.stringify({
        text: parsed.data.text,
        language: parsed.data.language,
        voice: resolvedVoice,
      }),
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
    });
    if (
      !response.ok ||
      !(response.headers.get("content-type") || "").startsWith("audio/mpeg")
    ) {
      return new Response(null, { status: 502 });
    }
    return new Response(await response.arrayBuffer(), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=86400",
        "X-Voice-Rate": String(user.activeProfile.preferredVoiceRate ?? 1),
        "X-Voice-Cache": response.headers.get("x-voice-cache") ?? "UNKNOWN",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    return new Response(null, { status: 503 });
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
  }
}
