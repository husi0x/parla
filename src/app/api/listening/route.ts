import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { generateStructuredJson } from "@/lib/ai/client";
import { upsertVocabItems } from "@/lib/fsrs";
import { prefetchSpeech } from "@/lib/tts-prefetch";

const ListeningDrillSchema = z.object({
  id: z.string(),
  title: z.string(),
  level: z.string(),
  contextRu: z.string(),
  transcript: z.string(),
  transcriptTranslationRu: z.string(),
  connectedSpeechNotesRu: z.array(z.string()),
  keyExpressions: z.array(
    z.object({
      term: z.string(),
      translationRu: z.string(),
    })
  ),
  questions: z.array(
    z.object({
      id: z.string(),
      prompt: z.string(),
      options: z.array(z.string()).min(3),
      correctAnswer: z.string(),
      explanationRu: z.string(),
    })
  ),
});

const BUILTIN_DRILLS = {
  EN: [
    {
      id: "en-list-podcast-1",
      title: "Отрывок из техно-подкаста о привычках",
      level: "B1–B2",
      contextRu: "Ведущий рассказывает, почему маленькие ежедневные сессии работают лучше редких марафонов.",
      transcript:
        "People always think they need two free hours to get anything meaningful done. Honestly, what actually moves the needle is showing up for fifteen minutes every single day. Once you lower the friction to starting, the momentum kind of takes care of itself.",
      transcriptTranslationRu:
        "Люди всегда думают, что им нужны два свободных часа, чтобы сделать что-то значимое. Честно говоря, на самом деле результат даёт выход на пятнадцать минут каждый день. Как только ты снижаешь порог входа, импульс как бы начинает работать сам.",
      connectedSpeechNotesRu: [
        "«get anything» часто сливается в быстрой речи с мягким flap-t",
        "«kind of» в разговорном английском звучит почти как «kinda»",
        "«moves the needle» — популярная идиома из подкастов: «реально сдвигает дело с мёртвой точки»",
      ],
      keyExpressions: [
        { term: "move the needle", translationRu: "дать ощутимый результат / сдвинуть дело с места" },
        { term: "lower the friction", translationRu: "снизить порог входа / упростить старт" },
        { term: "take care of itself", translationRu: "наладиться само собой" },
      ],
      questions: [
        {
          id: "q1",
          prompt: "What does the speaker say actually creates real progress?",
          options: [
            "Showing up consistently for 15 minutes every day",
            "Blocking off two uninterrupted hours once a week",
            "Waiting until you feel highly motivated",
            "Tracking every minute in a spreadsheet",
          ],
          correctAnswer: "Showing up consistently for 15 minutes every day",
          explanationRu: "Спикер подчёркивает: what actually moves the needle is showing up for fifteen minutes every single day.",
        },
        {
          id: "q2",
          prompt: "What happens once you lower the friction to starting?",
          options: [
            "Momentum naturally keeps you going",
            "You immediately finish the whole project",
            "You no longer need a daily routine",
            "Tasks become twice as long",
          ],
          correctAnswer: "Momentum naturally keeps you going",
          explanationRu: "Фраза «the momentum kind of takes care of itself» означает, что импульс подхватывает сам.",
        },
      ],
    },
    {
      id: "en-list-movie-2",
      title: "Диалог из фильма: смена планов",
      level: "B2",
      contextRu: "Два коллеги обсуждают, стоит ли рисковать с запуском проекта до пятницы.",
      transcript:
        "Look, I see where you're coming from, and I'd love to ship this before the weekend too. That being said, if we rush the final check and something breaks overnight, we're gonna end up spending Saturday putting out fires instead of actually relaxing.",
      transcriptTranslationRu:
        "Слушай, я понимаю твою точку зрения, и мне бы тоже хотелось выкатить это до выходных. При этом, если мы поторопимся с финальной проверкой и что-то сломается за ночь, мы в итоге проведём субботу, туша пожары, вместо того чтобы отдыхать.",
      connectedSpeechNotesRu: [
        "«going to» редуцируется в «gonna»",
        "«end up + V-ing» — «в итоге оказаться в ситуации»",
        "«put out fires» — разговорная метафора «срочно чинить аварии / тушить пожары»",
      ],
      keyExpressions: [
        { term: "put out fires", translationRu: "тушить пожары (срочно решать проблемы)" },
        { term: "end up spending", translationRu: "в итоге провести (время)" },
        { term: "that being said", translationRu: "при этом / тем не менее" },
      ],
      questions: [
        {
          id: "q1",
          prompt: "Why is the speaker hesitant to ship before the weekend?",
          options: [
            "Rushing the final check could cause weekend emergencies",
            "They don't want the project to launch at all",
            "The client asked to delay the release by a month",
            "Nobody knows how to run the tests",
          ],
          correctAnswer: "Rushing the final check could cause weekend emergencies",
          explanationRu: "Спикер опасается, что спешка приведёт к поломке и необходимости «тушить пожары» в субботу.",
        },
      ],
    },
  ],
  ES: [
    {
      id: "es-list-podcast-1",
      title: "Подкаст о жизни в новом городе",
      level: "A2–B1",
      contextRu: "Спикер делится опытом переезда и тем, как помогли ежедневные разговоры с соседями.",
      transcript:
        "Cuando me mudé a Valencia, al principio me daba un poco de vergüenza hablar en español con la gente del barrio. Pero en cuanto empecé a saludar en la panadería y preguntar cosas sencillas, me di cuenta de que todo el mundo era súper amable.",
      transcriptTranslationRu:
        "Когда я переехал в Валенсию, поначалу мне было немного неловко говорить по-испански с людьми из района. Но как только я начал здороваться в пекарне и спрашивать простые вещи, я понял, что все вокруг очень доброжелательные.",
      connectedSpeechNotesRu: [
        "«en cuanto» — «как только», очень частая разговорная связка",
        "«me di cuenta de que» — «я осознал, что» (в быстрой речи звучит слитно)",
      ],
      keyExpressions: [
        { term: "dar vergüenza", translationRu: "стесняться / чувствовать неловкость" },
        { term: "en cuanto", translationRu: "как только" },
        { term: "darse cuenta de", translationRu: "осознать / понять" },
      ],
      questions: [
        {
          id: "q1",
          prompt: "¿Qué le ayudó al hablante a perder la vergüenza?",
          options: [
            "Saludar en la panadería y hacer preguntas sencillas",
            "Estudiar gramática cuatro horas al día",
            "Mudarse a otra ciudad más pequeña",
            "Hablar solo por mensajes de texto",
          ],
          correctAnswer: "Saludar en la panadería y hacer preguntas sencillas",
          explanationRu: "В аудио: empecé a saludar en la panadería y preguntar cosas sencillas.",
        },
      ],
    },
  ],
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const drills = BUILTIN_DRILLS[user.activeProfile.language];
  prefetchSpeech(
    user.activeProfile.language,
    drills.map((d) => d.transcript)
  );

  return NextResponse.json({
    language: user.activeProfile.language,
    overallCefr: user.activeProfile.overallCefr,
    drills,
  });
}

const genSchema = z.object({
  topic: z.string().min(2).max(120).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = genSchema.safeParse(body);
  const topic = parsed.success && parsed.data.topic ? parsed.data.topic : "everyday podcast clip";
  const profile = user.activeProfile;
  const langName = profile.language === "ES" ? "Spanish" : "English";

  const drill = await generateStructuredJson({
    system: `Create an authentic listening comprehension clip in natural spoken ${langName} for CEFR ${profile.overallCefr} (Russian-speaking learner).
Include realistic spoken rhythm, contractions/discourse markers, 2 comprehension questions, connected speech notes in Russian, and 3 key expressions.
Return strict JSON matching:
{
  "id": "ai-drill-<random>",
  "title": string (in Russian),
  "level": "${profile.overallCefr}",
  "contextRu": string,
  "transcript": string (3-5 natural spoken sentences in ${langName}),
  "transcriptTranslationRu": string,
  "connectedSpeechNotesRu": string[] (2-3 tips in Russian on how natives pronounce/link phrases in this clip),
  "keyExpressions": [{ "term": string, "translationRu": string }],
  "questions": [{ "id": "q1", "prompt": string, "options": string[] (4 items), "correctAnswer": string, "explanationRu": string }]
}`,
    user: `Topic: ${topic}. Learner interests: ${profile.interests || "movies, podcasts, travel, tech"}.`,
    schema: ListeningDrillSchema,
    fast: true,
    temperature: 0.6,
  });

  if (!drill) {
    await prisma.userLanguageProfile
      .update({
        where: { id: profile.id },
        data: { listeningMinutes: { increment: 2 } },
      })
      .catch(() => {});

    return NextResponse.json({
      drill: BUILTIN_DRILLS[profile.language][0],
      fallback: true,
    });
  }

  await upsertVocabItems(
    profile.id,
    drill.keyExpressions.map((k) => ({
      term: k.term,
      translationRu: k.translationRu,
      exampleSentence: drill.transcript,
      isCollocation: k.term.includes(" "),
    }))
  );

  await prisma.userLanguageProfile
    .update({
      where: { id: profile.id },
      data: { listeningMinutes: { increment: 2 } },
    })
    .catch(() => {});

  prefetchSpeech(profile.language, [drill.transcript]);

  return NextResponse.json({ drill });
}

export async function PATCH() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  await prisma.userLanguageProfile
    .update({
      where: { id: user.activeProfile.id },
      data: { listeningMinutes: { increment: 2 } },
    })
    .catch(() => {});

  return NextResponse.json({ ok: true });
}
