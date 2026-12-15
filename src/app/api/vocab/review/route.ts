import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { reviewVocabItem } from "@/lib/fsrs";

const reviewSchema = z.object({
  vocabItemId: z.string(),
  rating: z.enum(["again", "hard", "good", "easy"]),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректная оценка повторения" }, { status: 400 });
  }

  const updated = await reviewVocabItem(
    user.activeProfile.id,
    parsed.data.vocabItemId,
    parsed.data.rating
  );

  if (!updated) {
    return NextResponse.json({ error: "Слово не найдено" }, { status: 404 });
  }

  return NextResponse.json({ item: updated });
}
