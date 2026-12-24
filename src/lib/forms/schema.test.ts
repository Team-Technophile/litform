import { describe, expect, it } from "vitest";

import { QuestionType } from "@/generated/prisma/enums";

import {
  formDraftSchema,
  MAX_QUESTIONS,
  questionSchema,
  type QuestionDraft,
} from "./schema";

const choices = { choices: ["Red", "Green", "Blue"] };
const scale = { min: 1, max: 5, minLabel: "Poor", maxLabel: "Great" };
const stars = { maxStars: 5 };

// Keyed by the Prisma enum, so adding a type there fails typecheck here until
// the Zod union handles it.
const validConfigs: Record<QuestionType, QuestionDraft["config"]> = {
  SHORT_TEXT: {},
  LONG_TEXT: {},
  MULTIPLE_CHOICE: choices,
  CHECKBOXES: choices,
  DROPDOWN: choices,
  RATING: stars,
  SCALE: scale,
  YES_NO: {},
  DATE: {},
  EMAIL: {},
  NUMBER: {},
  RANKING: choices,
};

function question(type: string, config: unknown) {
  return { type, prompt: "A question?", description: null, required: true, config };
}

const accepts = (type: string, config: unknown) =>
  questionSchema.safeParse(question(type, config)).success;

describe("questionSchema", () => {
  describe.each(Object.values(QuestionType))("%s", (type) => {
    it("accepts its own config unchanged", () => {
      const input = question(type, validConfigs[type]);
      expect(questionSchema.parse(input)).toEqual(input);
    });

    it("rejects every other config shape", () => {
      const others = [{}, choices, scale, stars].filter(
        (config) =>
          Object.keys(config).join() !== Object.keys(validConfigs[type]).join(),
      );
      expect(others).toHaveLength(3);
      for (const config of others) expect(accepts(type, config)).toBe(false);
    });

    it("rejects unknown config keys", () => {
      expect(accepts(type, { ...validConfigs[type], extra: 1 })).toBe(false);
    });
  });

  it.each(["MULTIPLE_CHOICE", "CHECKBOXES", "DROPDOWN", "RANKING"])(
    "checks the choices of %s",
    (type) => {
      expect(accepts(type, { choices: ["Only one"] })).toBe(false);
      expect(accepts(type, { choices: ["Yes", " "] })).toBe(false);
      expect(accepts(type, { choices: ["Yes", " yes "] })).toBe(false);
      const many = Array.from({ length: 21 }, (_, i) => `Choice ${i}`);
      expect(accepts(type, { choices: many })).toBe(false);
      expect(accepts(type, { choices: many.slice(1) })).toBe(true);
    },
  );

  it("checks the range of SCALE", () => {
    expect(accepts("SCALE", { ...scale, min: 0, max: 10 })).toBe(true);
    expect(accepts("SCALE", { ...scale, minLabel: null, maxLabel: null })).toBe(true);
    expect(accepts("SCALE", { ...scale, min: 5, max: 5 })).toBe(false);
    expect(accepts("SCALE", { ...scale, min: 6, max: 5 })).toBe(false);
    expect(accepts("SCALE", { ...scale, max: 11 })).toBe(false);
    expect(accepts("SCALE", { ...scale, min: 1.5 })).toBe(false);
  });

  it("checks the star count of RATING", () => {
    expect(accepts("RATING", { maxStars: 3 })).toBe(true);
    expect(accepts("RATING", { maxStars: 10 })).toBe(true);
    expect(accepts("RATING", { maxStars: 2 })).toBe(false);
    expect(accepts("RATING", { maxStars: 11 })).toBe(false);
  });

  it("rejects an unknown type and a blank prompt", () => {
    expect(accepts("FILE_UPLOAD", {})).toBe(false);
    expect(
      questionSchema.safeParse({ ...question("DATE", {}), prompt: "  " }).success,
    ).toBe(false);
  });
});

describe("formDraftSchema", () => {
  const form = (count: number) => ({
    title: "  Team lunch  ",
    description: null,
    questions: Array.from({ length: count }, () => question("YES_NO", {})),
  });

  it("trims text", () => {
    expect(formDraftSchema.parse(form(1)).title).toBe("Team lunch");
  });

  it("limits the number of questions", () => {
    expect(formDraftSchema.safeParse(form(0)).success).toBe(false);
    expect(formDraftSchema.safeParse(form(MAX_QUESTIONS)).success).toBe(true);
    expect(formDraftSchema.safeParse(form(MAX_QUESTIONS + 1)).success).toBe(false);
  });
});
