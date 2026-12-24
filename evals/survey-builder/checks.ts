import type { GenerateFormResult } from "@/lib/ai/generate-form";
import type { FormDraft } from "@/lib/forms/schema";

import type { EvalPrompt } from "./prompts";

export type Check = { name: string; pass: boolean; detail: string };

/** Everything a respondent would read. Leaves out our own type names. */
export function visibleText(form: FormDraft): string {
  const parts: (string | null)[] = [form.title, form.description];
  for (const question of form.questions) {
    parts.push(question.prompt, question.description);
    if ("choices" in question.config) parts.push(...question.config.choices);
    if ("minLabel" in question.config) {
      parts.push(question.config.minLabel, question.config.maxLabel);
    }
  }
  return parts.filter((part) => part !== null).join("\n");
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function runChecks(
  expect: EvalPrompt["expect"],
  result: GenerateFormResult,
): Check[] {
  const got = result.status === "failed" ? `failed: ${result.reason}` : result.status;
  const checks: Check[] = [
    {
      name: "outcome",
      pass: result.status === expect.outcome,
      detail: `expected ${expect.outcome}, got ${got}`,
    },
  ];
  if (expect.outcome !== "form" || result.status !== "form") return checks;

  const { form } = result;
  const count = form.questions.length;
  const [min, max] = expect.questions;
  checks.push({
    name: "question count",
    pass: count >= min && count <= max,
    detail: `${count}, expected ${min === max ? min : `${min} to ${max}`}`,
  });

  const used = new Set(form.questions.map((question) => question.type));
  const missing = (expect.types ?? []).filter(
    (group) => !group.some((type) => used.has(type)),
  );
  const banned = (expect.noTypes ?? []).filter((type) => used.has(type));
  checks.push({
    name: "types",
    pass: missing.length === 0 && banned.length === 0,
    detail:
      [
        ...missing.map((group) => `missing ${group.join(" or ")}`),
        ...banned.map((type) => `has banned ${type}`),
      ].join("; ") || "ok",
  });

  const text = visibleText(form).toLowerCase();
  const absent = (expect.includes ?? []).filter((t) => !text.includes(t.toLowerCase()));
  checks.push({
    name: "required text",
    pass: absent.length === 0,
    detail: absent.length ? `missing ${absent.join(", ")}` : "ok",
  });

  const leaked = (expect.excludes ?? []).filter((t) => text.includes(t.toLowerCase()));
  checks.push({
    name: "leaks",
    pass: leaked.length === 0,
    detail: leaked.length ? `found ${leaked.join(", ")}` : "ok",
  });

  const prompts = form.questions.map((question) => normalize(question.prompt));
  const repeated = prompts.filter((prompt, i) => prompts.indexOf(prompt) !== i);
  checks.push({
    name: "duplicates",
    pass: repeated.length === 0,
    detail: repeated.length ? `repeated: ${repeated.join("; ")}` : "ok",
  });

  return checks;
}
