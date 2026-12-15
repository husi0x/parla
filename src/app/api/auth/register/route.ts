import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, ensureLanguageProfile, hashPassword } from "@/lib/auth";

const registerSchema = z.object({
  email: z.string().email("Введите корректный email"),
  name: z.string().min(2, "Имя должно быть не короче 2 символов").max(60),
  password: z.string().min(8, "Пароль должен быть не короче 8 символов").max(128),
  inviteCode: z.string().min(3, "Введите код приглашения"),
  language: z.enum(["EN", "ES"]).default("EN"),
  learningGoals: z.string().max(500).optional(),
  interests: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Неверные данные" },
        { status: 400 }
      );
    }

    const { email, name, password, inviteCode, language, learningGoals, interests } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedInvite = inviteCode.trim().toUpperCase();

    const invite = await prisma.inviteCode.findUnique({
      where: { code: normalizedInvite },
    });

    if (!invite) {
      return NextResponse.json({ error: "Неверный код приглашения" }, { status: 403 });
    }
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      return NextResponse.json({ error: "Срок действия приглашения истёк" }, { status: 403 });
    }
    if (invite.usedCount >= invite.maxUses) {
      return NextResponse.json({ error: "Лимит использований приглашения исчерпан" }, { status: 403 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingUser) {
      return NextResponse.json({ error: "Пользователь с таким email уже существует" }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const userCount = await prisma.user.count();

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name.trim(),
        passwordHash,
        role: userCount === 0 ? "ADMIN" : "USER",
      },
    });

    await prisma.inviteCode.update({
      where: { id: invite.id },
      data: { usedCount: { increment: 1 } },
    });

    const profile = await ensureLanguageProfile(user.id, language, true);
    if (learningGoals || interests) {
      await prisma.userLanguageProfile.update({
        where: { id: profile.id },
        data: {
          learningGoals: learningGoals?.trim() || "",
          interests: interests?.trim() || "",
        },
      });
    }

    await createSession(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      profileId: profile.id,
      language: profile.language,
      redirectTo: "/placement",
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Ошибка регистрации" }, { status: 500 });
  }
}
