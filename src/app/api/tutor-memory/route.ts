import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const memorySchema = z.object({
  key: z.string().min(2).max(60),
  category: z.string().max(40).default("goal"),
  content: z.string().min(3).max(600),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = memorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректная заметка" }, { status: 400 });
  }

  const memory = await prisma.tutorMemory.upsert({
    where: {
      profileId_key: {
        profileId: user.activeProfile.id,
        key: parsed.data.key.trim().toLowerCase().replace(/\s+/g, "_"),
      },
    },
    update: {
      content: parsed.data.content.trim(),
      category: parsed.data.category,
    },
    create: {
      profileId: user.activeProfile.id,
      key: parsed.data.key.trim().toLowerCase().replace(/\s+/g, "_"),
      category: parsed.data.category,
      content: parsed.data.content.trim(),
    },
  });

  return NextResponse.json({ memory });
}
