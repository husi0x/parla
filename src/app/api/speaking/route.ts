import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { generateStructuredJson } from "@/lib/ai/client";
import { upsertVocabItems } from "@/lib/fsrs";
import { prefetchSpeech } from "@/lib/tts-prefetch";
import { recordActiveVocabUsage } from "@/lib/active-vocab";

const SPEAKING_SCENARIOS = {
  EN: [
    {
      id: "en-podcast-chat",
      title: "Обсуждение фильма или подкаста",
      level: "B1–B2",
      partnerRole: "Friend who loves cinema and tech podcasts",
      openingLine:
        "Hey! Have you watched any good movies or listened to an interesting podcast lately? I'm looking for recommendations.",
      shadowingPhrases: [
        "Honestly, I wasn't expecting it to be that good, but it completely hooked me.",
        "What really stood out to me was how natural the dialogue felt.",
        "I mean, the pacing slows down a bit in the middle, yet it's still totally worth watching.",
        "If you're into real-world stories, you're gonna love this episode.",
      ],
    },
    {
      id: "en-cafe-smalltalk",
      title: "Непринуждённый разговор в кафе",
      level: "A2–B1",
      partnerRole: "Friendly barista / local at a neighborhood coffee shop",
      openingLine:
        "Good morning! What can I get started for you today? Taking it easy or heading into a busy day?",
      shadowingPhrases: [
        "Could I get a flat white with oat milk to go, please?",
        "It's been a pretty hectic week, so I'm trying to slow down a little today.",
        "By the way, do you happen to know a quiet spot around here to get some work done?",
        "Thanks a lot, I really appreciate it. Have a great rest of your day!",
      ],
    },
    {
      id: "en-work-standup",
      title: "Рабочий созвон и обсуждение задачи",
      level: "B1–C1",
      partnerRole: "Product teammate on a daily sync",
      openingLine:
        "Morning! Quick check-in — how's your part of the project going, and is anything blocking you right now?",
      shadowingPhrases: [
        "So far everything is on track, though I ran into a small edge case yesterday.",
        "I'll wrap this up before noon and share a quick summary in the channel.",
        "That being said, it might make sense to double-check the timeline with the team.",
        "Let's touch base right after lunch once the tests finish running.",
      ],
    },
  ],
  ES: [
    {
      id: "es-cafe-chat",
      title: "В кафе в Мадриде",
      level: "A1–B1",
      partnerRole: "Camarero amable en una cafetería local",
      openingLine: "¡Hola, buenas! ¿Qué te pongo hoy? ¿Un café con leche o prefieres algo frío?",
      shadowingPhrases: [
        "Hola, me gustaría un café con leche y una tostada con tomate, por favor.",
        "¿Podrías repetir un poco más despacio? Todavía estoy practicando español.",
        "Todo estuvo buenísimo, ¿me traes la cuenta cuando puedas?",
        "Muchas gracias, ¡que tengas un buen día!",
      ],
    },
    {
      id: "es-weekend-plans",
      title: "Обсуждение планов и сериалов",
      level: "B1–B2",
      partnerRole: "Amigo hispanohablante",
      openingLine: "¡Oye! ¿Qué tal la semana? ¿Has visto alguna serie buena últimamente o qué planes tienes para el finde?",
      shadowingPhrases: [
        "La verdad es que esta semana fue bastante intensa, así que quiero descansar un poco.",
        "Al principio me costaba seguir la serie sin subtítulos, pero poco a poco me fui acostumbrando.",
        "Si te apetece, podemos quedar el sábado por la tarde para tomar algo.",
        "A fin de cuentas, lo mejor para mejorar es hablar sin miedo a equivocarse.",
      ],
    },
  ],
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const profile = user.activeProfile;
  const sessions = await prisma.speakingSession.findMany({
    where: { profileId: profile.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const scenarios = SPEAKING_SCENARIOS[profile.language];
  if (scenarios[0]) {
    prefetchSpeech(
      profile.language,
      [scenarios[0].openingLine, ...scenarios[0].shadowingPhrases],
      profile.preferredVoice
    );
  }

  return NextResponse.json({
    language: profile.language,
    cefr: profile.overallCefr,
    scenarios,
    recentSessions: sessions,
  });
}

const DialogueTurnSchema = z.object({
  reply: z.string(),
  replyTranslationRu: z.string(),
  feedbackRu: z.string(),
  naturalAlternative: z.string().optional(),
  errors: z
    .array(
      z.object({
        userFragment: z.string(),
        correction: z.string(),
        explanationRu: z.string(),
      })
    )
    .default([]),
  usefulPhrases: z
    .array(
      z.object({
        term: z.string(),
        translationRu: z.string(),
      })
    )
    .default([]),
});

const PatternDrillSetSchema = z.object({
  patternTitle: z.string(),
  patternFormula: z.string(),
  explanationRu: z.string(),
  drills: z
    .array(
      z.object({
        id: z.string(),
        promptRu: z.string(),
        hintWords: z.array(z.string()).default([]),
        modelAnswer: z.string(),
        literalNoteRu: z.string(),
      })
    )
    .min(4)
    .max(10),
});

const PatternDrillCheckSchema = z.object({
  isNatural: z.boolean(),
  correctedVersion: z.string(),
  feedbackRu: z.string(),
});

const DialogueSummarySchema = z.object({
  summaryRu: z.string(),
  strengthsRu: z.array(z.string()).default([]),
  overusedWords: z
    .array(
      z.object({
        basic: z.string(),
        upgrades: z.array(z.string()).default([]),
        example: z.string(),
      })
    )
    .default([]),
  topUpgrades: z
    .array(
      z.object({
        original: z.string(),
        naturalB2C1: z.string(),
        whyRu: z.string(),
      })
    )
    .default([]),
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("dialogue_turn"),
    scenarioTitle: z.string(),
    partnerRole: z.string(),
    history: z.array(
      z.object({
        role: z.enum(["assistant", "user"]),
        text: z.string(),
      })
    ),
    userText: z.string().min(1),
    usedVoice: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("save_session"),
    mode: z.enum(["DIALOGUE", "SHADOWING", "LISTENING"]),
    scenarioTitle: z.string(),
    transcript: z.array(z.unknown()),
    feedback: z.unknown().optional(),
    durationSec: z.number().int().min(0).default(0),
  }),
  z.object({
    action: z.literal("pattern_drill_generate"),
    topic: z.string().max(120).optional(),
    patternFocus: z.string().max(120).optional(),
  }),
  z.object({
    action: z.literal("pattern_drill_check"),
    promptRu: z.string().min(1),
    modelAnswer: z.string().min(1),
    userTranscript: z.string().min(1),
    usedVoice: z.boolean().default(false),
    drillIndex: z.number().int().min(0).optional(),
    totalDrills: z.number().int().min(1).optional(),
  }),
  z.object({
    action: z.literal("dialogue_summary"),
    scenarioTitle: z.string(),
    history: z.array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    ),
  }),
]);

function fallbackPatternDrillSet(language: "EN" | "ES") {
  if (language === "ES") {
    return {
      patternTitle: "Мягкие просьбы и желания (Me gustaría / ¿Podrías...)",
      patternFormula: "Me gustaría + infinitivo / ¿Podrías + infinitivo...?",
      explanationRu:
        "Конструкция звучит естественно и вежливо в кафе, на работе и с друзьями — вместо прямого «quiero».",
      drills: [
        {
          id: "es-d1",
          promptRu: "Я бы хотел(а) заказать кофе с овсяным молоком.",
          hintWords: ["pedir", "leche de avena"],
          modelAnswer: "Me gustaría pedir un café con leche de avena.",
          literalNoteRu: "«Мне бы понравилось заказать...» — стандартная вежливая формула.",
        },
        {
          id: "es-d2",
          promptRu: "Не мог(ла) бы ты говорить чуть помедленнее?",
          hintWords: ["hablar", "despacio"],
          modelAnswer: "¿Podrías hablar un poco más despacio, por favor?",
          literalNoteRu: "Условное наклонение «podrías» смягчает просьбу.",
        },
        {
          id: "es-d3",
          promptRu: "Я бы хотел(а) забронировать столик на двоих на восемь.",
          hintWords: ["reservar", "para dos"],
          modelAnswer: "Me gustaría reservar una mesa para dos a las ocho.",
          literalNoteRu: "Время указывается с предлогом «a las».",
        },
        {
          id: "es-d4",
          promptRu: "Не мог(ла) бы ты прислать мне ссылку позже?",
          hintWords: ["enviar", "enlace"],
          modelAnswer: "¿Podrías enviarme el enlace más tarde?",
          literalNoteRu: "Местоимение «me» приклеивается к инфинитиву.",
        },
        {
          id: "es-d5",
          promptRu: "Я бы хотел(а) перенести встречу на завтра.",
          hintWords: ["cambiar", "reunión"],
          modelAnswer: "Me gustaría cambiar la reunión para mañana.",
          literalNoteRu: "Для переноса даты используется «para mañana».",
        },
        {
          id: "es-d6",
          promptRu: "Не мог(ла) бы ты порекомендовать хороший сериал?",
          hintWords: ["recomendar", "serie"],
          modelAnswer: "¿Podrías recomendarme una buena serie?",
          literalNoteRu: "«Una buena serie» — прилагательное перед существительным звучит эмоциональнее.",
        },
        {
          id: "es-d7",
          promptRu: "Я бы хотел(а) лучше понимать разговорную речь.",
          hintWords: ["entender", "español hablado"],
          modelAnswer: "Me gustaría entender mejor el español hablado.",
          literalNoteRu: "Наречие «mejor» ставится сразу после глагола.",
        },
        {
          id: "es-d8",
          promptRu: "Не мог(ла) бы ты объяснить это ещё раз на примере?",
          hintWords: ["explicar", "ejemplo"],
          modelAnswer: "¿Podrías explicármelo otra vez con un ejemplo?",
          literalNoteRu: "«Explicármelo» объединяет «me» (мне) и «lo» (это).",
        },
      ],
    };
  }

  return {
    patternTitle: "Естественное уточнение и вежливые вопросы (Do you happen to... / I was wondering if...)",
    patternFormula: "I was wondering if + subject + verb / Do you happen to know...?",
    explanationRu:
      "Носители редко задают прямые вопросы в лоб — вводные рамки делают речь мягче и сразу звучат на уровень B2.",
    drills: [
      {
        id: "en-d1",
        promptRu: "Вы случайно не знаете, где здесь тихая кофейня?",
        hintWords: ["happen to know", "quiet coffee shop"],
        modelAnswer: "Do you happen to know where a quiet coffee shop is around here?",
        literalNoteRu: "В косвенном вопросе порядок слов прямой: «where ... is».",
      },
      {
        id: "en-d2",
        promptRu: "Мне было интересно, можно ли перенести созвон на завтра.",
        hintWords: ["wondering if", "move the call"],
        modelAnswer: "I was wondering if we could move the call to tomorrow.",
        literalNoteRu: "«I was wondering if we could...» — золотой стандарт вежливой просьбы.",
      },
      {
        id: "en-d3",
        promptRu: "Ты случайно не смотрел(а) этот новый документальный фильм?",
        hintWords: ["happen to", "documentary"],
        modelAnswer: "Have you happened to watch that new documentary yet?",
        literalNoteRu: "«Happen to» добавляет непринуждённости вопросу.",
      },
      {
        id: "en-d4",
        promptRu: "Мне было интересно, сколько времени займёт эта задача.",
        hintWords: ["wondering", "how long"],
        modelAnswer: "I was wondering how long this task might take.",
        literalNoteRu: "«Might take» звучит мягче, чем прямое «will take».",
      },
      {
        id: "en-d5",
        promptRu: "Вы случайно не помните название того подкаста?",
        hintWords: ["happen to remember", "name"],
        modelAnswer: "Do you happen to remember the name of that podcast?",
        literalNoteRu: "После «happen to» всегда идёт базовый инфинитив.",
      },
      {
        id: "en-d6",
        promptRu: "Мне было интересно, не мог(ла) бы ты взглянуть на мой текст.",
        hintWords: ["wondering if", "take a look"],
        modelAnswer: "I was wondering if you could take a quick look at my draft.",
        literalNoteRu: "«Take a quick look» звучит легче, чем «check carefully».",
      },
      {
        id: "en-d7",
        promptRu: "Ты случайно не знаешь, во сколько закрывается библиотека?",
        hintWords: ["happen to know", "closes"],
        modelAnswer: "Do you happen to know what time the library closes?",
        literalNoteRu: "Без вспомогательного «does»: «what time the library closes».",
      },
      {
        id: "en-d8",
        promptRu: "Мне было интересно, стоит ли бронировать билеты заранее.",
        hintWords: ["wondering if", "worth booking"],
        modelAnswer: "I was wondering if it's worth booking tickets in advance.",
        literalNoteRu: "После «worth» используется глагол с окончанием -ing.",
      },
    ],
  };
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные запроса" }, { status: 400 });
  }

  const profile = user.activeProfile;
  const langName = profile.language === "ES" ? "Spanish" : "English";

  if (parsed.data.action === "save_session") {
    const saved = await prisma.speakingSession.create({
      data: {
        profileId: profile.id,
        mode: parsed.data.mode,
        scenarioTitle: parsed.data.scenarioTitle,
        transcriptJson: parsed.data.transcript as Prisma.InputJsonValue,
        feedbackJson: (parsed.data.feedback ?? {}) as Prisma.InputJsonValue,
        durationSec: parsed.data.durationSec,
      },
    });
    return NextResponse.json({ session: saved });
  }

  if (parsed.data.action === "pattern_drill_generate") {
    const { topic, patternFocus } = parsed.data;
    const focusInstruction = patternFocus?.trim()
      ? `Target spoken pattern / grammar focus: ${patternFocus.trim()}.`
      : `Choose one high-frequency, practical spoken ${langName} pattern ideal for CEFR ${profile.overallCefr} learners (e.g., natural polite requests, indirect questions, past regrets, hedging opinions, or conversational connectors).`;
    const topicInstruction = topic?.trim()
      ? `Context/topic for sentences: ${topic.trim()}.`
      : "Use varied everyday, work, travel, and social situations.";

    const ai = await generateStructuredJson({
      system: `You are an expert spoken ${langName} coach designing a Speak-style 8-card oral pattern drill for a Russian-speaking learner at CEFR ${profile.overallCefr}.
${focusInstruction}
${topicInstruction}
Create EXACTLY 8 short, natural oral transformation prompts in Russian that all practice the SAME spoken ${langName} pattern, progressing from simple to slightly richer phrasing.
Return valid JSON:
{
  "patternTitle": string (concise Russian title with the key ${langName} phrase in parentheses),
  "patternFormula": string (clear structural formula in ${langName}),
  "explanationRu": string (1-2 crisp sentences in Russian explaining when natives use this pattern),
  "drills": [
    {
      "id": string ("d1".."d8"),
      "promptRu": string (natural Russian sentence for the learner to express aloud in ${langName}),
      "hintWords": string[] (2-3 helpful ${langName} cue words/chunks without giving the whole sentence),
      "modelAnswer": string (natural spoken ${langName} answer using the pattern),
      "literalNoteRu": string (1 short Russian tip on phrasing/word order/nuance)
    }
  ]
}`,
      user: `Generate 8 oral pattern drills for ${langName} (${profile.overallCefr}).`,
      schema: PatternDrillSetSchema,
      fast: true,
      temperature: 0.6,
    });

    const drillSet = ai ?? fallbackPatternDrillSet(profile.language);

    prefetchSpeech(
      profile.language,
      drillSet.drills.slice(0, 4).map((d) => d.modelAnswer),
      profile.preferredVoice
    );

    return NextResponse.json(drillSet);
  }

  if (parsed.data.action === "pattern_drill_check") {
    const { promptRu, modelAnswer, userTranscript, usedVoice, drillIndex, totalDrills } =
      parsed.data;

    const ai = await generateStructuredJson({
      system: `You are a concise, encouraging ${langName} speaking coach for a Russian-speaking learner (CEFR ${profile.overallCefr}).
The learner is doing a rapid oral pattern drill:
- Russian cue: "${promptRu}"
- Target model answer: "${modelAnswer}"
Evaluate the learner's response ONLY on grammar, natural phrasing, word choice, and whether it conveys the Russian cue naturally.
${usedVoice ? "The learner spoke via speech-to-text. Do NOT claim to judge acoustic pronunciation or accent, and ignore minor punctuation differences." : "The learner typed their answer."}
Accept valid natural paraphrases even if they differ slightly from the model answer.
Return valid JSON:
{
  "isNatural": boolean (true if grammatically sound and natural enough for real conversation),
  "correctedVersion": string (a clean, natural ${langName} version closest to what the learner tried to say),
  "feedbackRu": string (1-2 crisp, encouraging sentences in Russian)
}`,
      user: `Learner response: "${userTranscript}"`,
      schema: PatternDrillCheckSchema,
      fast: true,
      temperature: 0.35,
    });

    const result = ai ?? {
      isNatural: true,
      correctedVersion: modelAnswer,
      feedbackRu: "Хорошая попытка! Сравните ваш вариант с эталонной фразой выше.",
    };

    const activatedVocab = await recordActiveVocabUsage(profile.id, userTranscript);

    let minutesIncrement = 0;
    if (
      drillIndex !== undefined &&
      totalDrills !== undefined &&
      drillIndex + 1 >= totalDrills
    ) {
      minutesIncrement = 2;
    } else if (drillIndex !== undefined && (drillIndex + 1) % 3 === 0) {
      minutesIncrement = 1;
    }

    if (minutesIncrement > 0) {
      await prisma.userLanguageProfile.update({
        where: { id: profile.id },
        data: { speakingMinutes: { increment: minutesIncrement } },
      });
    }

    prefetchSpeech(
      profile.language,
      [result.correctedVersion],
      profile.preferredVoice
    );

    return NextResponse.json({
      ...result,
      activatedVocab,
    });
  }

  if (parsed.data.action === "dialogue_summary") {
    const { scenarioTitle, history } = parsed.data;
    const userTurns = history.filter(
      (m) => m.role === "user" && m.content.trim().length > 0
    );

    if (userTurns.length === 0) {
      return NextResponse.json(
        { error: "Нет реплик пользователя для анализа" },
        { status: 400 }
      );
    }

    const allUserText = userTurns.map((t) => t.content).join(" ");
    const words = allUserText.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
    const totalWords = words.length;
    const turnCount = userTurns.length;
    const avgWordsPerTurn =
      turnCount > 0 ? Math.round((totalWords / turnCount) * 10) / 10 : 0;
    const uniqueWords = new Set(words).size;
    const uniqueWordRatio =
      totalWords > 0 ? Math.round((uniqueWords / totalWords) * 100) : 0;

    const userTurnsList = userTurns
      .map((t, i) => `${i + 1}. "${t.content}"`)
      .join("\n");

    const ai = await generateStructuredJson({
      system: `You are a ${langName} fluency & lexical upgrade coach analyzing a Russian-speaking learner's dialogue turns (current CEFR: ${profile.overallCefr}).
Analyze ONLY the learner's own turns below. NEVER fabricate acoustic pronunciation or accent scores — evaluate only lexical variety, natural phrasing, grammar, and conversational fluency from the transcript.
Return valid JSON:
{
  "summaryRu": string (2-3 crisp, honest, encouraging sentences in Russian summarizing fluency & expression),
  "strengthsRu": string[] (2-3 concrete strengths observed in the learner's turns),
  "overusedWords": [
    {
      "basic": string (a basic/repetitive word or simple phrase the learner actually used, e.g. "good", "very", "bueno"),
      "upgrades": string[] (2-3 natural B2/C1 alternatives in ${langName}),
      "example": string (one crisp example sentence in ${langName} using one of the upgrades in this scenario's context)
    }
  ] (up to 4 items),
  "topUpgrades": [
    {
      "original": string (exact quote or close excerpt from one of the learner's turns),
      "naturalB2C1": string (how a fluent B2/C1 speaker would phrase the same thought naturally in ${langName}),
      "whyRu": string (brief Russian explanation of why the upgrade sounds more natural)
    }
  ] (2-4 items)
}`,
      user: `Scenario: ${scenarioTitle}
Stats: ${turnCount} turns, ${totalWords} words total, ${avgWordsPerTurn} words/turn, ${uniqueWordRatio}% unique words.
Learner's turns:
${userTurnsList}`,
      schema: DialogueSummarySchema,
      fast: true,
      temperature: 0.45,
    });

    const report = ai ?? {
      summaryRu:
        "Хороший темп диалога! Вы удерживаете нить разговора — следующий шаг — добавлять более точные глаголы и разговорные связки уровня B2.",
      strengthsRu: [
        "Понятная передача основной мысли",
        "Уверенное участие в диалоге на нескольких репликах подряд",
      ],
      overusedWords: [],
      topUpgrades: [],
    };

    const minutesToAdd = Math.max(
      2,
      Math.min(20, Math.round(userTurns.length * 1.5))
    );
    await prisma.userLanguageProfile.update({
      where: { id: profile.id },
      data: { speakingMinutes: { increment: minutesToAdd } },
    });

    prefetchSpeech(
      profile.language,
      report.topUpgrades.slice(0, 3).map((u) => u.naturalB2C1),
      profile.preferredVoice
    );

    return NextResponse.json({
      stats: {
        turnCount,
        totalWords,
        avgWordsPerTurn,
        uniqueWords,
        uniqueWordRatio,
      },
      ...report,
    });
  }

  // dialogue_turn
  const { scenarioTitle, partnerRole, history, userText, usedVoice } = parsed.data;

  const historyText = history
    .slice(-8)
    .map((m) => `${m.role === "assistant" ? "Partner" : "Learner"}: ${m.text}`)
    .join("\n");

  const ai = await generateStructuredJson({
    system: `You are a friendly native ${langName} conversation partner (${partnerRole}) and language coach for a Russian-speaking learner (CEFR ${profile.overallCefr}).
Respond naturally in ${langName} (1-3 conversational sentences, ending with a natural follow-up question to keep the learner speaking).
Also provide concise, constructive coaching in Russian based ONLY on the wording, grammar, vocabulary, and naturalness of the learner's message.
${usedVoice ? "The learner used voice input (speech-to-text transcript). Do NOT claim to judge acoustic pronunciation or accent; only evaluate phrasing, grammar, and word choice." : "The learner typed their reply."}
Return valid JSON:
{
  "reply": string (in ${langName}),
  "replyTranslationRu": string,
  "feedbackRu": string (brief encouraging coaching in Russian),
  "naturalAlternative": string (optional more natural phrasing in ${langName}),
  "errors": [{ "userFragment": string, "correction": string, "explanationRu": string }],
  "usefulPhrases": [{ "term": string, "translationRu": string }] (1-2 expressions from your reply worth saving)
}`,
    user: `Scenario: ${scenarioTitle}
Recent conversation:
${historyText}
Learner's latest message: ${userText}`,
    schema: DialogueTurnSchema,
    fast: true,
    temperature: 0.55,
  });

  const turn = ai ?? {
    reply:
      profile.language === "ES"
        ? "¡Qué interesante! Cuéntame un poco más sobre eso, ¿qué fue lo que más te gustó?"
        : "That sounds really interesting! Tell me a bit more about it — what stood out to you the most?",
    replyTranslationRu:
      "Звучит очень интересно! Расскажи чуть подробнее — что запомнилось больше всего?",
    feedbackRu:
      "Хорошая попытка! Продолжайте развивать мысль полными предложениями.",
    errors: [],
    usefulPhrases: [],
  };

  for (const err of (turn.errors ?? []).slice(0, 3)) {
    await prisma.errorLog.create({
      data: {
        profileId: profile.id,
        category: "speaking_dialogue",
        grammarTopic: scenarioTitle,
        userInput: err.userFragment.slice(0, 300),
        expectedInput: err.correction.slice(0, 300),
        explanationRu: err.explanationRu.slice(0, 600),
      },
    });
  }

  const phrases = turn.usefulPhrases ?? [];
  if (phrases.length > 0) {
    await upsertVocabItems(
      profile.id,
      phrases.map((p) => ({
        term: p.term,
        translationRu: p.translationRu,
        exampleSentence: turn.reply,
        exampleTranslationRu: turn.replyTranslationRu,
        isCollocation: p.term.includes(" "),
      }))
    );
  }

  const activatedVocab = await recordActiveVocabUsage(profile.id, userText);

  const userTurnCount = history.filter((m) => m.role === "user").length;
  if (userTurnCount > 0 && userTurnCount % 2 === 0) {
    await prisma.userLanguageProfile.update({
      where: { id: profile.id },
      data: { speakingMinutes: { increment: 1 } },
    });
  }

  prefetchSpeech(profile.language, [turn.reply], profile.preferredVoice);

  return NextResponse.json({ turn, activatedVocab });
}
