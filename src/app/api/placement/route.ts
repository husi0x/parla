import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  createInitialPlacementState,
  finalizePlacementSession,
  pickNextPlacementQuestion,
  recordPlacementAnswer,
  TOTAL_PLACEMENT_STEPS,
  type PlacementSessionState,
} from "@/lib/placement/engine";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const restart = searchParams.get("restart") === "1";
  const profile = user.activeProfile;

  let session = !restart
    ? await prisma.placementSession.findFirst({
        where: { profileId: profile.id, status: "IN_PROGRESS" },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (!session) {
    const initialState = createInitialPlacementState(profile.language);
    session = await prisma.placementSession.create({
      data: {
        profileId: profile.id,
        status: "IN_PROGRESS",
        stateJson: initialState as unknown as Prisma.InputJsonValue,
      },
    });
  }

  const state = session.stateJson as unknown as PlacementSessionState;
  const nextQuestion = pickNextPlacementQuestion(state);

  return NextResponse.json({
    sessionId: session.id,
    language: profile.language,
    step: state.stageIndex + 1,
    totalSteps: TOTAL_PLACEMENT_STEPS,
    question: nextQuestion,
    completed: !nextQuestion,
  });
}

const answerSchema = z.object({
  sessionId: z.string(),
  questionId: z.string(),
  answer: z.string().default(""),
  usedVoice: z.boolean().optional(),
  skipped: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.activeProfile) {
    return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный формат ответа" }, { status: 400 });
  }

  const profile = user.activeProfile;
  const session = await prisma.placementSession.findFirst({
    where: { id: parsed.data.sessionId, profileId: profile.id },
  });

  if (!session) {
    return NextResponse.json({ error: "Сессия диагностики не найдена" }, { status: 404 });
  }

  const state = session.stateJson as unknown as PlacementSessionState;
  const { nextState, record } = await recordPlacementAnswer({
    state,
    questionId: parsed.data.questionId,
    answer: parsed.data.answer,
    usedVoice: parsed.data.usedVoice,
    skipped: parsed.data.skipped,
  });

  const nextQuestion = pickNextPlacementQuestion(nextState);

  if (!nextQuestion) {
    const result = await finalizePlacementSession(profile.id, session.id, nextState);
    return NextResponse.json({
      sessionId: session.id,
      lastRecord: record,
      completed: true,
      result,
    });
  }

  await prisma.placementSession.update({
    where: { id: session.id },
    data: {
      stateJson: nextState as unknown as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json({
    sessionId: session.id,
    lastRecord: record,
    step: nextState.stageIndex + 1,
    totalSteps: TOTAL_PLACEMENT_STEPS,
    question: nextQuestion,
    completed: false,
  });
}
