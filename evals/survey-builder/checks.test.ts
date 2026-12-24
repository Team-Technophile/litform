import { describe, expect, it } from "vitest";

import type { GenerateFormResult } from "@/lib/ai/generate-form";
import { formDraftSchema, type FormDraft } from "@/lib/forms/schema";

import { runChecks } from "./checks";
import type { EvalPrompt } from "./prompts";

const form = formDraftSchema.parse({
  title: "Pottery",
  description: null,
  questions: [
    {
      type: "CHECKBOXES",
      prompt: "Which classes?",
      description: null,
      config: { choices: ["Wheel", "Glazing"] },
      required: true,
    },
    { type: "EMAIL", prompt: "Your email?", description: null, config: {}, required: false },
  ],
});

const failures = (expected: EvalPrompt["expect"], draft: FormDraft = form) =>
  runChecks(expected, { status: "form", form: draft } as GenerateFormResult)
    .filter((check) => !check.pass)
    .map((check) => check.name);

describe("runChecks", () => {
  it("passes a form that meets every expectation", () => {
    expect(
      failures({
        outcome: "form",
        questions: [2, 2],
        types: [["CHECKBOXES", "DROPDOWN"], ["EMAIL"]],
        noTypes: ["DATE"],
        includes: ["glazing"],
        // Our type names aren't shown to respondents, so this isn't a leak.
        excludes: ["CHECKBOXES"],
      }),
    ).toEqual([]);
  });

  it.each<[string, Partial<Extract<EvalPrompt["expect"], { outcome: "form" }>>]>([
    ["question count", { questions: [3, 5] }],
    ["types", { types: [["RANKING"]] }],
    ["types", { noTypes: ["EMAIL"] }],
    ["required text", { includes: ["Kiln"] }],
    ["leaks", { excludes: ["POTTERY"] }],
  ])("fails on %s", (name, overrides) => {
    expect(failures({ outcome: "form", questions: [2, 2], ...overrides })).toEqual([name]);
  });

  it("finds duplicates that differ only in case and punctuation", () => {
    const draft = {
      ...form,
      questions: [form.questions[0], { ...form.questions[1], prompt: "which classes" }],
    } as FormDraft;
    expect(failures({ outcome: "form", questions: [2, 2] }, draft)).toEqual(["duplicates"]);
  });

  it("fails only the outcome when the wrong kind of reply came back", () => {
    expect(failures({ outcome: "clarify" })).toEqual(["outcome"]);
    expect(
      runChecks({ outcome: "form", questions: [5, 10] }, {
        status: "failed",
        reason: "max_tokens",
        message: "",
        call: null,
      }),
    ).toEqual([
      { name: "outcome", pass: false, detail: "expected form, got failed: max_tokens" },
    ]);
  });
});
