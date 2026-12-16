import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { previewIntervals, upsertVocabItems } from "@/lib/fsrs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profileId = user.activeProfile.id;
  const now = new Date();

  const [items, errors, memories] = await Promise.all([
    prisma.vocabItem.findMany({
      where: { profileId },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
    }),
    prisma.errorLog.findMany({
      where: { profileId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.tutorMemory.findMany({
      where: { profileId },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const enriched = items.map((item) => ({
    ...item,
    isDue: item.dueAt <= now,
    intervals: previewIntervals(item.fsrsStateJson, now),
  }));

  return NextResponse.json({
    language: user.activeProfile.language,
    dueItems: enriched.filter((i) => i.isDue),
    allItems: enriched,
    collocations: enriched.filter((i) => i.isCollocation),
    errors,
    memories,
  });
}

const addVocabSchema = z.object({
  term: z.string().min(1).max(150),
  translationRu: z.string().min(1).max(200),
  exampleSentence: z.string().max(400).optional(),
  exampleTranslationRu: z.string().max(400).optional(),
  partOfSpeech: z.string().max(40).optional(),
  isCollocation: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = addVocabSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Заполните слово и перевод" }, { status: 400 });
  }

  await upsertVocabItems(user.activeProfile.id, [parsed.data]);

  return NextResponse.json({ ok: true });
}
