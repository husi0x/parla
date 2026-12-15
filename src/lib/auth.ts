import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./db";
import type { Language, User, UserLanguageProfile } from "@prisma/client";

export const SESSION_COOKIE_NAME = "lingo_session";
const SESSION_TTL_DAYS = 30;

function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET || "dev-fallback-session-secret";
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  const isHttps = (process.env.NEXT_PUBLIC_APP_URL || "").startsWith("https://");
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export type SessionUser = User & {
  profiles: UserLanguageProfile[];
  activeProfile: UserLanguageProfile | null;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          profiles: {
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  const activeProfile =
    session.user.profiles.find((p) => p.isActive) ??
    session.user.profiles[0] ??
    null;

  return {
    ...session.user,
    activeProfile,
  };
}

export async function ensureLanguageProfile(
  userId: string,
  language: Language,
  makeActive = true
): Promise<UserLanguageProfile> {
  if (makeActive) {
    await prisma.userLanguageProfile.updateMany({
      where: { userId },
      data: { isActive: false },
    });
  }

  const existing = await prisma.userLanguageProfile.findUnique({
    where: { userId_language: { userId, language } },
  });

  if (existing) {
    if (makeActive && !existing.isActive) {
      return prisma.userLanguageProfile.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
    }
    return existing;
  }

  const profile = await prisma.userLanguageProfile.create({
    data: {
      userId,
      language,
      isActive: makeActive,
      overallCefr: "A1",
      placementCompleted: false,
    },
  });

  const skills = [
    "GRAMMAR",
    "VOCABULARY",
    "READING",
    "LISTENING",
    "WRITING",
    "SPEAKING",
  ] as const;

  await prisma.skillAssessment.createMany({
    data: skills.map((skill) => ({
      profileId: profile.id,
      skill,
      cefrLevel: "A1",
      score: 0,
      status: "UNASSESSED",
    })),
    skipDuplicates: true,
  });

  return profile;
}
