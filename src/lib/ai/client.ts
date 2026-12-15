import OpenAI from "openai";
import type { z } from "zod";

const baseURL = process.env.AI_BASE_URL || "https://api.deepseek.com/v1";
const apiKey = process.env.AI_API_KEY || "";
export const AI_MODEL = process.env.AI_MODEL || "deepseek-chat";
export const AI_FAST_MODEL = process.env.AI_FAST_MODEL || "deepseek-chat";

let cachedClient: OpenAI | null = null;

export function getAiClient(): OpenAI | null {
  if (!apiKey) return null;
  if (!cachedClient) {
    cachedClient = new OpenAI({
      baseURL,
      apiKey,
      timeout: 45_000,
      maxRetries: 1,
    });
  }
  return cachedClient;
}

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function generateStructuredJson<T>(options: {
  system: string;
  user: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  fast?: boolean;
  temperature?: number;
}): Promise<T | null> {
  const client = getAiClient();
  if (!client) return null;

  const model = options.fast ? AI_FAST_MODEL : AI_MODEL;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.chat.completions.create({
        model,
        temperature: options.temperature ?? 0.4,
        messages: [
          {
            role: "system",
            content:
              options.system +
              "\n\nCRITICAL: Return ONLY valid JSON matching the requested schema. No markdown fences, no commentary.",
          },
          { role: "user", content: options.user },
        ],
      });

      const content = response.choices[0]?.message?.content;
      if (!content) continue;

      const jsonStr = extractJsonString(content);
      const parsedJson = JSON.parse(jsonStr);
      const validated = options.schema.safeParse(parsedJson);
      if (validated.success) {
        return validated.data;
      }
      console.warn("AI JSON schema validation failed (attempt", attempt + 1, "):", validated.error.issues.slice(0, 3));
    } catch (err) {
      console.warn("AI call failed (attempt", attempt + 1, "):", err instanceof Error ? err.message : err);
    }
  }

  return null;
}
