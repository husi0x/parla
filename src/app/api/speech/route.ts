import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

const input = z.object({
  text: z.string().trim().min(1).max(3000),
  language: z.enum(["EN", "ES"]),
});
const busy = new Set<string>();

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.activeProfile) return new Response(null, { status: 401 });
  const url = process.env.PARLA_TTS_URL;
  if (!url) return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length")) > 24000) return new Response(null, { status: 413 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  if (busy.has(user.id) || busy.size >= 4) return new Response(null, { status: 429 });
  busy.add(user.id);
  try {
    const response = await fetch(url, {
      method: "POST",
      body: JSON.stringify(parsed.data),
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok || !(response.headers.get("content-type") || "").startsWith("audio/mpeg")) {
      return new Response(null, { status: 502 });
    }
    return new Response(await response.arrayBuffer(), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, no-store",
        "X-Voice-Rate": String(user.activeProfile.preferredVoiceRate ?? 1),
        "X-Voice-Cache": response.headers.get("x-voice-cache") ?? "UNKNOWN",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  } finally {
    busy.delete(user.id);
  }
}
