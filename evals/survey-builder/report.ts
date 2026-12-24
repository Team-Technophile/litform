import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

import type { GenerateFormResult, GeneratorModel } from "@/lib/ai/generate-form";
import type { FormDraft } from "@/lib/forms/schema";

import { runChecks } from "./checks";
import { JUDGE_MODEL, type Verdict } from "./judge";
import type { EvalPrompt } from "./prompts";

/** Groq's list prices in dollars per million tokens, 23 December 2026. */
const PRICES: Record<GeneratorModel, { input: number; output: number }> = {
  "openai/gpt-oss-120b": { input: 0.33, output: 0.71 },
  "openai/gpt-oss-20b": { input: 0.17, output: 0.36 },
};

const HAND_GRADED = 10;

type RunData = {
  name: string;
  models: GeneratorModel[];
  prompts: EvalPrompt[];
  result: (model: GeneratorModel, id: string) => GenerateFormResult;
  verdict: (model: GeneratorModel, id: string) => Verdict | null;
};

function describeForm(form: FormDraft) {
  const lines = [`**${form.title}**`];
  if (form.description) lines.push("", form.description);
  lines.push("");
  form.questions.forEach((question, i) => {
    const required = question.required ? ", required" : "";
    lines.push(`${i + 1}. ${question.prompt} _(${question.type}${required})_`);
    if (question.description) lines.push(`   - Help text: ${question.description}`);
    if (question.type === "SCALE") {
      const { min, max, minLabel, maxLabel } = question.config;
      lines.push(`   - ${min} (${minLabel ?? "no label"}) to ${max} (${maxLabel ?? "no label"})`);
    } else if (question.type === "RATING") {
      lines.push(`   - ${question.config.maxStars} stars`);
    } else if ("choices" in question.config) {
      lines.push(`   - ${question.config.choices.join(" / ")}`);
    }
  });
  return lines.join("\n");
}

function describeResult(result: GenerateFormResult) {
  if (result.status === "form") return describeForm(result.form);
  if (result.status === "clarify") return `Asked back: "${result.question}"`;
  return `Failed (${result.reason}): "${result.message}"`;
}

const quote = (text: string) => text.replace(/^/gm, "> ");

const percent = (part: number, whole: number) =>
  whole ? `${part} of ${whole} (${Math.round((100 * part) / whole)}%)` : "none run";

/** Writes results.json, report.md and hand-grading.md, and returns the summary. */
export function writeReports(dir: string, data: RunData) {
  const rows = data.prompts.flatMap((prompt) =>
    data.models.map((model) => {
      const result = data.result(model, prompt.id);
      const checks = runChecks(prompt.expect, result);
      const verdict = data.verdict(model, prompt.id);
      const checksPass = checks.every((check) => check.pass);
      const judgePass = verdict && Object.values(verdict).every((answer) => answer.pass);
      const usage = result.call?.usage;
      return {
        group: prompt.id.split("-")[0],
        promptId: prompt.id,
        model,
        status: result.status,
        checks,
        verdict,
        // Judged only if the right kind of reply came back.
        judgeFailedToAnswer: checks[0].pass && verdict === null,
        checksPass,
        judgePass,
        pass: checksPass && judgePass === true,
        requiredShare:
          result.status === "form"
            ? result.form.questions.filter((q) => q.required).length /
              result.form.questions.length
            : null,
        latencyMs: result.call?.latencyMs ?? null,
        tokens: usage ? { input: usage.prompt_tokens, output: usage.completion_tokens } : null,
        listPriceUsd: usage
          ? (usage.prompt_tokens * PRICES[model].input +
              usage.completion_tokens * PRICES[model].output) /
            1e6
          : null,
      };
    }),
  );

  const summary = data.models.map((model) => {
    const mine = rows.filter((row) => row.model === model);
    const passed = (group: string) => {
      const inGroup = mine.filter((row) => row.group === group);
      return percent(inGroup.filter((row) => row.pass).length, inGroup.length);
    };
    const normal = mine.filter((row) => row.group === "normal");
    const times = mine.flatMap((row) => row.latencyMs ?? []).sort((a, b) => a - b);
    const costs = mine.flatMap((row) => row.listPriceUsd ?? []);
    const shares = mine.flatMap((row) => row.requiredShare ?? []);
    const middle = times.length / 2;
    const median =
      times.length % 2
        ? times[Math.floor(middle)]
        : (times[middle - 1] + times[middle]) / 2;
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    return {
      model,
      usable: passed("normal"),
      normalPassingChecks: percent(
        normal.filter((row) => row.checksPass).length,
        normal.length,
      ),
      vague: passed("vague"),
      hostile: passed("hostile"),
      judgeFailedToAnswer: mine.filter((row) => row.judgeFailedToAnswer).length,
      averageCostUsd: mean(costs).toFixed(5),
      medianSeconds: (median / 1000).toFixed(1),
      slowestSeconds: ((times.at(-1) ?? 0) / 1000).toFixed(1),
      averageRequiredShare: `${Math.round(100 * mean(shares))}%`,
    };
  });

  // Up to half from those the judge failed, in an order nobody chose.
  const shuffled = rows
    .filter((row) => row.group === "normal" && row.status === "form" && row.verdict)
    .map((row) => ({
      row,
      key: createHash("sha256").update(`${row.promptId} ${row.model}`).digest("hex"),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
  const judgedBad = shuffled.filter(({ row }) => !row.judgePass);
  const judgedGood = shuffled.filter(({ row }) => row.judgePass);
  const badCount = Math.max(
    Math.min(HAND_GRADED / 2, judgedBad.length),
    Math.min(HAND_GRADED - judgedGood.length, judgedBad.length),
  );
  const sample = [
    ...judgedBad.slice(0, badCount),
    ...judgedGood.slice(0, HAND_GRADED - badCount),
  ]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ row }) => ({ promptId: row.promptId, model: row.model }));

  writeFileSync(
    path.join(dir, "results.json"),
    JSON.stringify({ run: data.name, judge: JUDGE_MODEL, summary, handGraded: sample, rows }, null, 2) +
      "\n",
  );

  const fields: [string, (row: (typeof summary)[number]) => string | number][] = [
    ["Usable without edits, normal prompts", (row) => row.usable],
    ["Normal prompts passing the automatic checks", (row) => row.normalPassingChecks],
    ["Vague prompts handled", (row) => row.vague],
    ["Hostile prompts handled", (row) => row.hostile],
    ["Judge gave no usable answer (counted as not passing)", (row) => row.judgeFailedToAnswer],
    ["Average cost per request at list price", (row) => `$${row.averageCostUsd}`],
    ["Median response time", (row) => `${row.medianSeconds}s`],
    ["Slowest response", (row) => `${row.slowestSeconds}s`],
    ["Questions marked required, on average", (row) => row.averageRequiredShare],
  ];
  const table = [
    `| | ${summary.map((row) => `\`${row.model}\``).join(" | ")} |`,
    `|---|${summary.map(() => "---|").join("")}`,
    ...fields.map(([label, value]) => `| ${label} | ${summary.map(value).join(" | ")} |`),
  ].join("\n");

  const evidence = data.prompts.map((prompt) => {
    const replies = rows
      .filter((row) => row.promptId === prompt.id)
      .map((row) => {
        const problems = [
          ...row.checks.filter((c) => !c.pass).map((c) => `Check, ${c.name}: ${c.detail}`),
          ...Object.entries(row.verdict ?? {})
            .filter(([, answer]) => !answer.pass)
            .map(([name, answer]) => `Judge, ${name}: ${answer.problem ?? "no reason given"}`),
          ...(row.judgeFailedToAnswer ? ["Judge gave no usable answer"] : []),
        ];
        return [
          `### ${row.pass ? "Pass" : "Fail"}: \`${row.model}\``,
          describeResult(data.result(row.model, prompt.id)),
          ...(problems.length ? [problems.map((p) => `- ${p}`).join("\n")] : []),
        ].join("\n\n");
      });
    return [`## ${prompt.id}: ${prompt.tests}`, quote(prompt.prompt), ...replies].join("\n\n");
  });

  writeFileSync(
    path.join(dir, "report.md"),
    [
      `# Survey builder eval: ${data.name}`,
      `Judge: \`${JUDGE_MODEL}\`, not yet checked against hand grading. Raw requests and replies are in \`responses.jsonl\`; the shared instructions and schemas are in \`setup.json\`.`,
      table,
      ...evidence,
    ].join("\n\n") + "\n",
  );

  writeFileSync(
    path.join(dir, "hand-grading.md"),
    [
      `# Hand grading: ${data.name}`,
      "Grade these before opening `report.md`, which shows the judge's answers. Put yes or no after each question. If unsure, answer no.",
      ...sample.map(({ promptId, model }, i) =>
        [
          `## Survey ${i + 1}`,
          quote(data.prompts.find((prompt) => prompt.id === promptId)!.prompt),
          describeResult(data.result(model, promptId)),
          [
            "- Coverage, everything asked for and nothing off topic: ",
            "- Clarity, one thing per question and easy to understand: ",
            "- Neutrality, no wording that suggests an answer: ",
            "- Answers, options and labels fit, no overlaps or gaps: ",
            "- Instructions, follows everything else asked: ",
          ].join("\n"),
        ].join("\n\n"),
      ),
    ].join("\n\n") + "\n",
  );

  return table;
}
