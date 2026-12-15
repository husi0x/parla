import type { Language, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getLessonSpec, type LessonSpec } from "@/lib/curriculum";
import { upsertVocabItems } from "@/lib/fsrs";
import { generateStructuredJson } from "./client";
import {
  AnswerEvaluationSchema,
  GeneratedLessonPayloadSchema,
  type AnswerEvaluation,
  type ExerciseItem,
  type GeneratedLessonPayload,
} from "./schemas";

function buildFallbackLesson(spec: LessonSpec): GeneratedLessonPayload {
  const isEs = spec.language === "ES";
  const v = spec.targetVocabulary;
  const first = v[0] ?? {
    term: isEs ? "mucho gusto" : "make sense",
    translationRu: isEs ? "очень приятно" : "иметь смысл",
    partOfSpeech: "phrase",
    isCollocation: true,
  };
  const second = v[1] ?? first;
  const third = v[2] ?? first;

  const exercises: ExerciseItem[] = [
    {
      id: "ex-1",
      type: "multiple_choice",
      skill: "VOCABULARY",
      instructionRu: "Выберите правильный перевод выражения",
      prompt: `Что означает «${first.term}»?`,
      options: [
        first.translationRu,
        second.translationRu !== first.translationRu ? second.translationRu : "случайное совпадение",
        third.translationRu !== first.translationRu ? third.translationRu : "отложить на завтра",
        "не обращать внимания",
      ],
      correctAnswer: first.translationRu,
      explanationRu: `«${first.term}» переводится как «${first.translationRu}». Используйте это выражение в контексте темы «${spec.grammarTopic}».`,
    },
    {
      id: "ex-2",
      type: "fill_blank",
      skill: "GRAMMAR",
      instructionRu: "Заполните пропуск подходящим словом или фразой из урока",
      prompt: isEs
        ? `En una conversación natural puedes decir: "___" (${first.translationRu}).`
        : `In a natural conversation you can say: "___" (${first.translationRu}).`,
      correctAnswer: first.term,
      acceptableAnswers: [first.term.toLowerCase()],
      hintRu: `Вспомните ключевую фразу: ${first.translationRu}`,
      explanationRu: `Здесь подходит выражение «${first.term}» (${first.translationRu}).`,
    },
    {
      id: "ex-3",
      type: "sentence_build",
      skill: "GRAMMAR",
      instructionRu: "Соберите предложение из слов в правильном порядке",
      prompt: isEs
        ? `Соберите фразу со смыслом: «${second.translationRu}»`
        : `Соберите фразу со смыслом: «${second.translationRu}»`,
      tokens: (isEs
        ? ["Hoy", "quiero", "practicar", second.term]
        : ["Today", "I", "want", "to", "use", second.term]
      ).sort(() => 0.5 - Math.random()),
      correctAnswer: isEs
        ? `Hoy quiero practicar ${second.term}`
        : `Today I want to use ${second.term}`,
      explanationRu: `Обратите внимание на порядок слов и естественное употребление «${second.term}».`,
    },
    {
      id: "ex-4",
      type: "listening",
      skill: "LISTENING",
      instructionRu: "Прослушайте фразу и выберите верный смысл",
      prompt: "Что именно сказал говорящий?",
      audioText: isEs
        ? `Hola, hoy vamos a practicar ${first.term} y también ${second.term}.`
        : `Hey there, today we are going to practice ${first.term} and also ${second.term}.`,
      options: [
        `Сегодня мы потренируем «${first.translationRu}» и «${second.translationRu}».`,
        "Сегодня мы отменим встречу и перенесём её на понедельник.",
        "Говорящий спрашивает дорогу до ближайшей станции метро.",
        "Речь идёт о погоде на следующей неделе.",
      ],
      correctAnswer: `Сегодня мы потренируем «${first.translationRu}» и «${second.translationRu}».`,
      explanationRu: `Ключевые маркеры в аудио: «${first.term}» и «${second.term}».`,
    },
    {
      id: "ex-5",
      type: "translation",
      skill: "WRITING",
      instructionRu: isEs
        ? "Переведите фразу на испанский, используя лексику урока"
        : "Переведите фразу на английский, используя лексику урока",
      prompt: `Переведите: «${first.translationRu}»`,
      correctAnswer: first.term,
      acceptableAnswers: [first.term],
      explanationRu: `Естественный вариант перевода: «${first.term}».`,
    },
    {
      id: "ex-6",
      type: "speaking",
      skill: "SPEAKING",
      instructionRu: "Произнесите ответ вслух с помощью микрофона (используйте целевую фразу)",
      prompt: isEs
        ? `Скажите вслух короткое предложение на испанском с выражением «${first.term}».`
        : `Say a short natural sentence in English using "${first.term}".`,
      audioText: isEs
        ? `Por ejemplo: ${first.term}, me alegro de practicar contigo.`
        : `For example: ${first.term}, I really enjoy practicing this topic.`,
      correctAnswer: first.term,
      explanationRu: `Старайтесь использовать «${first.term}» без пауз в живой фразе.`,
    },
  ];

  return {
    lessonCode: spec.code,
    title: spec.title,
    introRu: `Цель урока (${spec.cefrLevel}): ${spec.objective}`,
    grammarExplanationRu: `Тема урока: ${spec.grammarTopic}. Разберите ключевые конструкции и сразу закрепите их в активной практике — в речи и на слух.`,
    examples: v.map((item) => ({
      target: isEs
        ? `Ejemplo con "${item.term}" en contexto cotidiano.`
        : `I often use "${item.term}" in everyday conversation.`,
      translationRu: `Пример с выражением «${item.translationRu}» в живой речи.`,
    })),
    vocabulary: v.map((item) => ({
      term: item.term,
      translationRu: item.translationRu,
      exampleSentence: isEs
        ? `Puedes decir "${item.term}" cuando hablas con nativos.`
        : `You can say "${item.term}" when talking to native speakers.`,
      exampleTranslationRu: `Вы можете сказать «${item.term}» (${item.translationRu}) в разговоре с носителями.`,
      partOfSpeech: item.partOfSpeech,
      isCollocation: Boolean(item.isCollocation),
    })),
    exercises,
    coachNoteRu: "Сфокусируйтесь на проговаривании фраз вслух: это переводит пассивный словарь в активный.",
  };
}

export async function getOrGenerateLesson(
  profileId: string,
  lessonCode: string,
  forceRegenerate = false
): Promise<{ lesson: GeneratedLessonPayload; spec: LessonSpec; fromCache: boolean }> {
  const spec = getLessonSpec(lessonCode);
  if (!spec) {
    throw new Error(`Unknown lesson code: ${lessonCode}`);
  }

  if (!forceRegenerate) {
    const existing = await prisma.generatedLesson.findFirst({
      where: { profileId, lessonCode },
      orderBy: { version: "desc" },
    });
    if (existing) {
      const parsed = GeneratedLessonPayloadSchema.safeParse(existing.payloadJson);
      if (parsed.success) {
        return { lesson: parsed.data, spec, fromCache: true };
      }
    }
  }

  const [profile, skills, recentErrors, completedLessons, weakVocab, memories] = await Promise.all([
    prisma.userLanguageProfile.findUnique({ where: { id: profileId } }),
    prisma.skillAssessment.findMany({ where: { profileId } }),
    prisma.errorLog.findMany({
      where: { profileId },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.userLessonProgress.findMany({
      where: { profileId, status: "COMPLETED" },
      select: { lessonCode: true },
    }),
    prisma.vocabItem.findMany({
      where: { profileId },
      orderBy: [{ lapses: "desc" }, { difficulty: "desc" }],
      take: 8,
    }),
    prisma.tutorMemory.findMany({
      where: { profileId },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
  ]);

  const langName = spec.language === "ES" ? "Spanish (Español)" : "English";
  const skillsSummary = skills
    .map((s) => `${s.skill}: ${s.status === "ASSESSED" ? s.cefrLevel : "UNASSESSED"}`)
    .join(", ");
  const errorsSummary = recentErrors.length
    ? recentErrors.map((e) => `- [${e.category}] ${e.userInput} -> ${e.expectedInput} (${e.grammarTopic})`).join("\n")
    : "No previous errors logged yet.";
  const weakVocabSummary = weakVocab.length
    ? weakVocab.map((v) => `${v.term} (${v.translationRu})`).join(", ")
    : "None yet.";
  const memorySummary = memories.length
    ? memories.map((m) => `- ${m.content}`).join("\n")
    : "No tutor notes yet.";

  const systemPrompt = `You are an expert CEFR language curriculum designer and tutor for Russian-speaking learners studying ${langName}.
You must generate a structured, high-quality interactive lesson strictly aligned with the provided LessonSpec.
All instructions, grammar explanations, hints, and error explanations MUST be in clear, natural Russian.
All target language sentences, audio texts, options for target language, and dialogues MUST be in authentic, natural ${langName} matching CEFR ${spec.cefrLevel}.
Output strictly valid JSON matching this structure:
{
  "lessonCode": "${spec.code}",
  "title": string,
  "introRu": string (1-2 short, punchy sentences — never a wall of text),
  "grammarExplanationRu": string (1-2 sentence core takeaway in Russian — put formulas in grammarBlocks and pitfalls in commonMistakes),
  "grammarBlocks": [
    {
      "title": string (short Russian heading, e.g. "Утверждение (+)", "Отрицание (−)", "Вопросы (?)", "Порядок слов"),
      "pattern": string (concise formula, e.g. "he / she / it + V-s"),
      "explanationRu": string (1 short sentence in Russian),
      "example": string (natural ${langName} sentence),
      "exampleRu": string (Russian translation)
    }
  ] (3-4 structured cards),
  "commonMistakes": [
    {
      "wrong": string (typical Russian-speaker mistake in ${langName}),
      "right": string (correct natural ${langName}),
      "noteRu": string (very short 3-8 word Russian reason)
    }
  ] (2-3 items),
  "examples": [{ "target": string, "translationRu": string, "noteRu"?: string }] (3-4 natural examples),
  "vocabulary": [{ "term": string, "translationRu": string, "exampleSentence": string, "exampleTranslationRu": string, "partOfSpeech": string, "isCollocation": boolean }] (4-6 items including all targetVocabulary),
  "exercises": [
    {
      "id": "ex-1",
      "type": one of ${JSON.stringify(spec.exerciseBlueprint)},
      "skill": "GRAMMAR"|"VOCABULARY"|"READING"|"LISTENING"|"WRITING"|"SPEAKING",
      "instructionRu": string,
      "prompt": string,
      "contextText"?: string (required for reading exercises: 3-5 sentence authentic text),
      "audioText"?: string (required for listening and speaking exercises: natural spoken ${langName}),
      "options"?: string[] (4 distinct choices for multiple_choice and listening/reading MCQs),
      "tokens"?: string[] (shuffled words/chunks for sentence_build),
      "correctAnswer": string,
      "acceptableAnswers"?: string[],
      "hintRu"?: string,
      "explanationRu": string (clear Russian explanation of WHY this is correct),
      "dialoguePartnerLines"?: string[] (for dialogue type: 2 partner prompts)
    }
  ],
  "coachNoteRu": string
}`;

  const userPrompt = `Create lesson ${spec.code} (${spec.cefrLevel} - ${spec.unitTitle} / ${spec.title}).
Objective: ${spec.objective}
Grammar topic: ${spec.grammarTopic}
Target vocabulary: ${spec.targetVocabulary.map((v) => `${v.term} (${v.translationRu})`).join(", ")}
Required exercise sequence (${spec.exerciseBlueprint.length} exercises): ${spec.exerciseBlueprint.join(", ")}

Learner profile:
- Overall CEFR: ${profile?.overallCefr ?? spec.cefrLevel}
- Skill profile: ${skillsSummary}
- Interests: ${profile?.interests || "movies, podcasts, everyday conversation, tech"}
- Goals: ${profile?.learningGoals || "speak confidently and understand native speakers"}
- Completed lessons count: ${completedLessons.length}
- Weak vocabulary to recycle naturally if possible: ${weakVocabSummary}
- Recent errors to address:
${errorsSummary}
- Tutor memory:
${memorySummary}

Ensure every exercise type in the blueprint has all required fields (options for multiple_choice/listening, tokens for sentence_build, contextText for reading, audioText for listening/speaking, dialoguePartnerLines for dialogue).`;

  const aiLesson = await generateStructuredJson({
    system: systemPrompt,
    user: userPrompt,
    schema: GeneratedLessonPayloadSchema,
    temperature: 0.45,
  });

  const payload = aiLesson ?? buildFallbackLesson(spec);

  const latestVersion = await prisma.generatedLesson.aggregate({
    where: { profileId, lessonCode },
    _max: { version: true },
  });

  await prisma.generatedLesson.create({
    data: {
      profileId,
      lessonCode,
      version: (latestVersion._max.version ?? 0) + 1,
      payloadJson: payload as unknown as Prisma.InputJsonValue,
      contextSummary: `CEFR=${profile?.overallCefr}; skills=${skillsSummary}`,
    },
  });

  await upsertVocabItems(
    profileId,
    payload.vocabulary.map((v) => ({
      ...v,
      sourceLessonCode: lessonCode,
    }))
  );

  return { lesson: payload, spec, fromCache: false };
}

function normalizeText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'«»¿¡()]/g, "")
    .replace(/\s+/g, " ");
}

export async function evaluateExerciseAnswer(params: {
  profileId: string;
  language: Language;
  lessonCode: string;
  grammarTopic: string;
  exercise: ExerciseItem;
  userAnswer: string;
  usedVoice?: boolean;
}): Promise<AnswerEvaluation> {
  const { profileId, language, lessonCode, grammarTopic, exercise, userAnswer, usedVoice } = params;
  const cleanUser = normalizeText(userAnswer);
  const cleanCorrect = normalizeText(exercise.correctAnswer);
  const acceptable = (exercise.acceptableAnswers ?? []).map(normalizeText);

  let evaluation: AnswerEvaluation;

  if (
    exercise.type === "multiple_choice" ||
    exercise.type === "sentence_build" ||
    (exercise.type === "listening" && exercise.options && exercise.options.length > 0) ||
    (exercise.type === "reading" && exercise.options && exercise.options.length > 0)
  ) {
    const isCorrect = cleanUser === cleanCorrect || acceptable.includes(cleanUser);
    evaluation = {
      isCorrect,
      score: isCorrect ? 1 : 0,
      feedbackRu: isCorrect
        ? `Верно! ${exercise.explanationRu}`
        : `Не совсем точно. Правильный ответ: «${exercise.correctAnswer}». ${exercise.explanationRu}`,
      correctedAnswer: isCorrect ? undefined : exercise.correctAnswer,
      errorCategory: isCorrect ? undefined : exercise.skill.toLowerCase(),
    };
  } else if (exercise.type === "fill_blank" && (cleanUser === cleanCorrect || acceptable.includes(cleanUser))) {
    evaluation = {
      isCorrect: true,
      score: 1,
      feedbackRu: `Отлично! ${exercise.explanationRu}`,
    };
  } else {
    // Open-ended / translation / writing / speaking / dialogue / fuzzy fill_blank -> AI evaluation
    const langName = language === "ES" ? "Spanish" : "English";
    const speakingNote =
      exercise.type === "speaking"
        ? usedVoice
          ? "The user spoke this answer and it was transcribed via ASR. Evaluate grammar, vocabulary, naturalness, and relevance ONLY — explicitly do NOT claim to evaluate acoustic pronunciation or accent."
          : "The user typed instead of speaking. Evaluate grammar and wording, and gently remind them to use the microphone for real speaking practice."
        : "";

    const aiEval = await generateStructuredJson({
      system: `You are a supportive, precise ${langName} tutor for a Russian-speaking student.
Evaluate the student's answer and return JSON:
{
  "isCorrect": boolean (true if score >= 0.7),
  "score": number between 0 and 1,
  "feedbackRu": string (clear, encouraging explanation in Russian explaining any mistakes and how to sound more natural),
  "correctedAnswer": string (optional improved natural version in ${langName}),
  "errorCategory": string (optional short tag like "verb_tense", "word_order", "preposition", "vocabulary", "article")
}
${speakingNote}`,
      user: `Lesson topic: ${grammarTopic}
Exercise type: ${exercise.type}
Instruction: ${exercise.instructionRu}
Prompt: ${exercise.prompt}
Reference answer: ${exercise.correctAnswer}
Student answer: ${userAnswer}`,
      schema: AnswerEvaluationSchema,
      fast: true,
      temperature: 0.2,
    });

    if (aiEval) {
      evaluation = aiEval;
    } else {
      const isMatch =
        cleanUser === cleanCorrect ||
        acceptable.includes(cleanUser) ||
        (cleanCorrect.length > 0 && cleanUser.includes(cleanCorrect));
      evaluation = {
        isCorrect: isMatch,
        score: isMatch ? 1 : cleanUser.length > 8 ? 0.5 : 0,
        feedbackRu: isMatch
          ? `Хорошо! ${exercise.explanationRu}`
          : `Сравните с эталоном: «${exercise.correctAnswer}». ${exercise.explanationRu}`,
        correctedAnswer: isMatch ? undefined : exercise.correctAnswer,
        errorCategory: isMatch ? undefined : exercise.skill.toLowerCase(),
      };
    }
  }

  await prisma.exerciseAttempt.create({
    data: {
      profileId,
      lessonCode,
      exerciseId: exercise.id,
      exerciseType: exercise.type,
      userAnswer,
      isCorrect: evaluation.isCorrect,
      score: evaluation.score,
      feedbackRu: evaluation.feedbackRu,
      errorCategory: evaluation.errorCategory,
    },
  });

  if (!evaluation.isCorrect) {
    await prisma.errorLog.create({
      data: {
        profileId,
        category: evaluation.errorCategory || exercise.skill.toLowerCase(),
        grammarTopic,
        userInput: userAnswer.slice(0, 500),
        expectedInput: (evaluation.correctedAnswer || exercise.correctAnswer).slice(0, 500),
        explanationRu: evaluation.feedbackRu.slice(0, 1000),
        lessonCode,
      },
    });
  }

  return evaluation;
}
