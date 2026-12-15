import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const invites = await prisma.inviteCode.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ invites });
}

const createInviteSchema = z.object({
  label: z.string().max(100).optional(),
  maxUses: z.number().int().min(1).max(50).default(1),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  const code = `LINGO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const invite = await prisma.inviteCode.create({
    data: {
      code,
      label: parsed.data.label || `Приглашение от ${user.name}`,
      maxUses: parsed.data.maxUses,
      createdById: user.id,
    },
  });

  return NextResponse.json({ invite });
}
