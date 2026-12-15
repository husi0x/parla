import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ensureLanguageProfile, getCurrentUser } from "@/lib/auth";

const updateProfileSchema = z.object({
  language: z.enum(["EN", "ES"]).optional(),
  dailyGoalMinutes: z.number().int().min(5).max(180).optional(),
  preferredVoiceRate: z.number().min(0.6).max(1.4).optional(),
  interests: z.string().max(500).optional(),
  learningGoals: z.string().max(500).optional(),
  name: z.string().min(2).max(60).optional(),
});

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры" }, { status: 400 });
  }

  const data = parsed.data;
  if (data.name) {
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
    activeProfile = await prisma.userLanguageProfile.update({
      where: { id: activeProfile.id },
      data: {
        ...(data.dailyGoalMinutes !== undefined ? { dailyGoalMinutes: data.dailyGoalMinutes } : {}),
        ...(data.preferredVoiceRate !== undefined ? { preferredVoiceRate: data.preferredVoiceRate } : {}),
        ...(data.interests !== undefined ? { interests: data.interests.trim() } : {}),
        ...(data.learningGoals !== undefined ? { learningGoals: data.learningGoals.trim() } : {}),
      },
    });
  }

  return NextResponse.json({ profile: activeProfile });
}
