import { prisma } from "@/lib/db";

/**
 * Scans user-produced text (speaking transcript, writing answer, dialogue turn)
 * and increments `activeUses` on any matching saved VocabItem in the profile.
 * This distinguishes passive recognition from active production.
 */
export async function recordActiveVocabUsage(
  profileId: string,
  userText: string
): Promise<string[]> {
  const normalized = userText.toLowerCase().trim();
  if (normalized.length < 3) return [];

  const items = await prisma.vocabItem.findMany({
    where: { profileId },
    select: { id: true, term: true },
  });

  const matchedIds: string[] = [];
  const matchedTerms: string[] = [];

  for (const item of items) {
    const term = item.term.toLowerCase().trim();
    if (term.length < 2) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu");
    if (regex.test(normalized)) {
      matchedIds.push(item.id);
      matchedTerms.push(item.term);
    }
  }

  if (matchedIds.length > 0) {
    await prisma.vocabItem.updateMany({
      where: { id: { in: matchedIds } },
      data: { activeUses: { increment: 1 } },
    });
  }

  return matchedTerms;
}
