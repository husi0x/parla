import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Не указан идентификатор" }, { status: 400 });
  }

  const deleted = await prisma.customMediaItem.deleteMany({
    where: {
      id,
      profileId: user.activeProfile.id,
    },
  });

  if (deleted.count === 0) {
    return NextResponse.json({ error: "Материал не найден" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
