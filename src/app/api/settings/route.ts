import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ensureLanguageProfile, getCurrentUser } from "@/lib/auth";
import { VOICE_OPTIONS } from "@/lib/voices";

const validVoiceIds = new Set(VOICE_OPTIONS.map((v) => v.id));

const updateSettingsSchema = z.object({
  name: z.string().min(2).max(60).optional(),
  language: z.enum(["EN", "ES"]).optional(),
  dailyGoalMinutes: z.number().int().min(5).max(180).optional(),
  preferredVoiceRate: z.number().min(0.6).max(1.4).optional(),
  preferredVoice: z
    .string()
    .refine((v) => v === "auto" || validVoiceIds.has(v), {
      message: "Недопустимый голос",
    })
    .optional(),
  telegramChatId: z.string().max(64).nullable().optional(),
  dailyReminderHour: z.number().int().min(0).max(23).nullable().optional(),
  interests: z.string().max(500).optional(),
  learningGoals: z.string().max(500).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    profile: user.activeProfile,
  });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры" }, { status: 400 });
  }

  const data = parsed.data;
  if (data.name !== undefined) {
    await prisma.user.update({
      where: { id: user.id },
      data: { name: data.name.trim() },
    });
  }

  let activeProfile = user.activeProfile;
  if (data.language) {
    activeProfile = await ensureLanguageProfile(user.id, data.language, true);
  }

  if (activeProfile) {
    let nextPreferredVoice = data.preferredVoice;
    if (nextPreferredVoice && nextPreferredVoice !== "auto") {
      const voiceOption = VOICE_OPTIONS.find((v) => v.id === nextPreferredVoice);
      if (!voiceOption || voiceOption.language !== activeProfile.language) {
        nextPreferredVoice = "auto";
      }
    }

    const nextTelegramChatId =
      data.telegramChatId === undefined
        ? undefined
        : data.telegramChatId === null
          ? null
          : data.telegramChatId.trim() || null;

    activeProfile = await prisma.userLanguageProfile.update({
      where: { id: activeProfile.id },
      data: {
        ...(data.dailyGoalMinutes !== undefined
          ? { dailyGoalMinutes: data.dailyGoalMinutes }
          : {}),
        ...(data.preferredVoiceRate !== undefined
          ? { preferredVoiceRate: data.preferredVoiceRate }
          : {}),
        ...(nextPreferredVoice !== undefined
          ? { preferredVoice: nextPreferredVoice }
          : {}),
        ...(nextTelegramChatId !== undefined
          ? { telegramChatId: nextTelegramChatId }
          : {}),
        ...(data.dailyReminderHour !== undefined
          ? { dailyReminderHour: data.dailyReminderHour }
          : {}),
        ...(data.interests !== undefined
          ? { interests: data.interests.trim() }
          : {}),
        ...(data.learningGoals !== undefined
          ? { learningGoals: data.learningGoals.trim() }
          : {}),
      },
    });
  }

  return NextResponse.json({ profile: activeProfile });
}
