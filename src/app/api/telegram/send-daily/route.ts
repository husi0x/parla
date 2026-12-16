import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getNextRecommendedLesson } from "@/lib/curriculum";

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_TOKEN не настроен на сервере" },
      { status: 503 }
    );
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") || "";
  const isCronAuth = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  let targetProfiles: Array<{
    id: string;
    language: "EN" | "ES";
    overallCefr: string;
    telegramChatId: string | null;
    dailyReminderHour: number | null;
  }> = [];

  if (isCronAuth) {
    const url = new URL(req.url);
    const respectHour = url.searchParams.get("respectHour") === "1";
    const now = new Date();
    const mskHour = (now.getUTCHours() + 3) % 24;

    targetProfiles = await prisma.userLanguageProfile.findMany({
      where: {
        isActive: true,
        telegramChatId: { not: null },
        ...(respectHour ? { dailyReminderHour: mskHour } : {}),
      },
      select: {
        id: true,
        language: true,
        overallCefr: true,
        telegramChatId: true,
        dailyReminderHour: true,
      },
    });
  } else {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
    }
    if (!user.activeProfile) {
      return NextResponse.json({
        sent: 0,
        skipped: 1,
        errors: ["Активный языковой профиль не найден"],
      });
    }
    if (!user.activeProfile.telegramChatId?.trim()) {
      return NextResponse.json({
        sent: 0,
        skipped: 1,
        errors: ["Сначала укажите и сохраните Telegram Chat ID в настройках"],
      });
    }
    targetProfiles = [
      {
        id: user.activeProfile.id,
        language: user.activeProfile.language,
        overallCefr: user.activeProfile.overallCefr,
        telegramChatId: user.activeProfile.telegramChatId,
        dailyReminderHour: user.activeProfile.dailyReminderHour,
      },
    ];
  }

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://lingo.31-58-77-148.sslip.io"
  ).replace(/\/+$/, "");

  const now = new Date();
  let sent = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const profile of targetProfiles) {
    const chatId = profile.telegramChatId?.trim();
    if (!chatId) {
      skipped += 1;
      continue;
    }

    try {
      const [dueVocabCount, nextLesson] = await Promise.all([
        prisma.vocabItem.count({
          where: { profileId: profile.id, dueAt: { lte: now } },
        }),
        getNextRecommendedLesson(profile.id, profile.language),
      ]);

      const langLabel = profile.language === "ES" ? "Испанский" : "Английский";
      const lines = [
        `Parla · Ежедневная практика (${langLabel}, ${profile.overallCefr})`,
        "",
        `Карточек к повторению (FSRS): ${dueVocabCount}`,
        nextLesson
          ? `Следующий урок: ${nextLesson.title} (${nextLesson.code})`
          : "Программа готова к продолжению",
        "",
        "15 минут практики сегодня — и ритм сохранится.",
      ];

      const tgRes = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: lines.join("\n"),
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: "Открыть Parla",
                    web_app: { url: `${appUrl}/welcome` },
                  },
                ],
              ],
            },
          }),
        }
      );

      const tgData = (await tgRes.json().catch(() => null)) as {
        ok?: boolean;
        description?: string;
      } | null;

      if (tgRes.ok && tgData?.ok) {
        sent += 1;
      } else {
        skipped += 1;
        errors.push(
          `chat ${chatId}: ${tgData?.description || `HTTP ${tgRes.status}`}`
        );
      }
    } catch (err) {
      skipped += 1;
      errors.push(
        `chat ${chatId}: ${err instanceof Error ? err.message : "Ошибка отправки"}`
      );
    }
  }

  return NextResponse.json({ sent, skipped, errors });
}
