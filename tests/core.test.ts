import { describe, expect, it } from "vitest";
import { getCurriculum, CEFR_ORDER } from "../src/lib/curriculum";
import {
  createInitialPlacementState,
  pickNextPlacementQuestion,
  recordPlacementAnswer,
} from "../src/lib/placement/engine";
import { createInitialFsrsCard, previewIntervals, serializeCard } from "../src/lib/fsrs";

describe("Curriculum Engine", () => {
  it("covers A0-C1 for both English and Spanish with valid prerequisites", () => {
    for (const lang of ["EN", "ES"] as const) {
      const list = getCurriculum(lang);
      expect(list.length).toBeGreaterThanOrEqual(10);

      const codes = new Set(list.map((l) => l.code));
      expect(codes.size).toBe(list.length);

      for (const level of CEFR_ORDER) {
        expect(list.some((l) => l.cefrLevel === level)).toBe(true);
      }

      for (const lesson of list) {
        expect(lesson.objective.length).toBeGreaterThan(10);
        expect(lesson.targetVocabulary.length).toBeGreaterThanOrEqual(3);
        expect(lesson.masteryThreshold).toBeGreaterThanOrEqual(0.7);
        for (const pre of lesson.prerequisites) {
          expect(codes.has(pre)).toBe(true);
        }
      }
    }
  });
});

describe("Adaptive Placement Engine", () => {
  it("steps difficulty up on correct grammar answer and down on wrong answer", async () => {
    const state = createInitialPlacementState("EN");
    const q1 = pickNextPlacementQuestion(state);
    expect(q1).not.toBeNull();
    expect(q1!.skill).toBe("GRAMMAR");
    expect(q1!.level).toBe("B1");

    const { nextState: afterRight } = await recordPlacementAnswer({
      state,
      questionId: q1!.id,
      answer: q1!.correctAnswer!,
    });
    expect(afterRight.currentDifficulty.GRAMMAR).toBe(4); // B2

    const { nextState: afterWrong } = await recordPlacementAnswer({
      state,
      questionId: q1!.id,
      answer: "wrong_answer",
    });
    expect(afterWrong.currentDifficulty.GRAMMAR).toBe(2); // A2
  });

  it("never evaluates speaking from typed text (marks skipped when usedVoice=false)", async () => {
    const state = createInitialPlacementState("EN");
    state.stageIndex = 11; // SPEAKING step
    const qSpeak = pickNextPlacementQuestion(state);
    expect(qSpeak?.skill).toBe("SPEAKING");

    const { record } = await recordPlacementAnswer({
      state,
      questionId: qSpeak!.id,
      answer: "I typed this text instead of speaking",
      usedVoice: false,
    });
    expect(record.skipped).toBe(true);
    expect(record.usedVoice).toBe(false);
  });
});

describe("FSRS Spaced Repetition", () => {
  it("produces interval previews for all 4 grades", () => {
    const card = createInitialFsrsCard(new Date("2026-12-15T10:00:00Z"));
    const previews = previewIntervals(serializeCard(card), new Date("2026-12-15T10:00:00Z"));
    expect(previews.again).toBeTruthy();
    expect(previews.hard).toBeTruthy();
    expect(previews.good).toBeTruthy();
    expect(previews.easy).toBeTruthy();
  });
});
