import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

function sanitizeTsvCell(value: string | null | undefined): string {
  if (!value) return "";
  return value.replace(/[\t\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

function sanitizeTag(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_:\-]/g, "");
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;
  const items = await prisma.vocabItem.findMany({
    where: { profileId: profile.id },
    orderBy: { createdAt: "desc" },
  });

  const langTag = profile.language.toLowerCase();
  const lines: string[] = [
    "#separator:tab",
    "#html:false",
    "Term\tTranslation\tExample\tTags",
  ];

  for (const item of items) {
    const term = sanitizeTsvCell(item.term);
    const translation = sanitizeTsvCell(item.translationRu);

    const ex = sanitizeTsvCell(item.exampleSentence);
    const exRu = sanitizeTsvCell(item.exampleTranslationRu);
    const example = ex && exRu ? `${ex} — ${exRu}` : ex || exRu;

    const tags: string[] = ["parla", `lang:${langTag}`];
    if (item.isCollocation) tags.push("collocation");
    if (item.partOfSpeech) {
      const pos = sanitizeTag(item.partOfSpeech);
      if (pos) tags.push(`pos:${pos}`);
    }
    if (item.sourceLessonCode) {
      const lesson = sanitizeTag(item.sourceLessonCode);
      if (lesson) tags.push(`lesson:${lesson}`);
    }
    if (item.activeUses > 0) tags.push("active");

    lines.push([term, translation, example, tags.join(" ")].join("\t"));
  }

  const body = lines.join("\n") + "\n";

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Content-Disposition": `attachment; filename="parla-anki-${langTag}.tsv"`,
      "Cache-Control": "no-store",
    },
  });
}
