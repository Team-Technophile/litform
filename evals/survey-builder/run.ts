/**
 * Runs the eval against Groq and saves the evidence:
 *
 *   pnpm eval:survey <run name> [prompt id,prompt id,...]
 *
 * Everything goes in results/<run name>/. Each reply is saved as it arrives, so
 * running the same command again continues where it stopped.
 */
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import Groq from "groq-sdk";

import {
  generateForm,
  type GenerateFormResult,
  type GeneratorModel,
} from "@/lib/ai/generate-form";

import { runChecks } from "./checks";
import { judge, JUDGE_EFFORT, JUDGE_MODEL, type Verdict } from "./judge";
import { evalPrompts, type EvalPrompt } from "./prompts";
import { writeReports } from "./report";

const MODELS: GeneratorModel[] = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];

// Groq's free plan refills 8,000 tokens a minute for each model.
const TOKENS_PER_MS = 8000 / 60_000;
const TOKENS_NEEDED = 4500;
// The judge model also has a separate limit on output, seen in its 429s.
const JUDGE_OUTPUT_PER_MS = 1000 / 60_000;
const LONGEST_WAIT_MS = 5 * 60_000;
const MAX_ATTEMPTS = 8;

type Exchange = {
  at: string;
  status: number | null;
  headers: Record<string, string>;
  /** The system prompt and response schema are in setup.json, under these hashes. */
  request: Record<string, unknown>;
  response: unknown;
};

type Entry = {
  stage: "generate" | "judge";
  model: string;
  /** For the judge, the model whose reply was graded. */
  gradedModel?: string;
  promptId: string;
  prompt: string;
  /** Null for an attempt that was sent again, such as after a rate limit. */
  result: GenerateFormResult | { verdict: Verdict | null } | null;
  exchange: Exchange;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Error bodies can name the Groq organization, which doesn't belong in the repo. */
const redact = (text: string) => text.replace(/\borg_\w+/g, "org_[removed]");

function openRun(name: string) {
  const dir = path.join(__dirname, "results", name);
  mkdirSync(dir, { recursive: true });
  const logFile = path.join(dir, "responses.jsonl");
  const setupFile = path.join(dir, "setup.json");

  const entries: Entry[] = existsSync(logFile)
    ? readFileSync(logFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];
  const setup: Record<string, unknown> = existsSync(setupFile)
    ? JSON.parse(readFileSync(setupFile, "utf8"))
    : {};

  return {
    dir,
    entries,
    /** Stores a long repeated part once and returns its hash. */
    share(value: unknown) {
      const text = JSON.stringify(value);
      const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
      if (!(hash in setup)) {
        setup[hash] = value;
        writeFileSync(setupFile, JSON.stringify(setup, null, 2) + "\n");
      }
      return hash;
    },
    save(entry: Entry) {
      entries.push(entry);
      appendFileSync(logFile, JSON.stringify(entry) + "\n");
    },
  };
}

type Run = ReturnType<typeof openRun>;

/** A client for one model that records traffic and stays within its rate limit. */
function openLane(run: Run, outputPerMs = Infinity) {
  let exchange: Exchange | null = null;
  let nextAt = 0;
  let tokens = 8000;
  let tokensAt = Date.now();

  const client = new Groq({
    fetch: async (url, init) => {
      const { messages, response_format, ...rest } = JSON.parse(String(init?.body));
      exchange = {
        at: new Date().toISOString(),
        status: null,
        headers: {},
        request: {
          ...rest,
          system: run.share(messages[0].content),
          response_format: run.share(response_format),
          user: messages[1].content,
        },
        response: null,
      };
      const response = await fetch(url, init);
      const text = redact(await response.clone().text());
      exchange.status = response.status;
      exchange.headers = Object.fromEntries(
        [...response.headers].filter(
          ([key]) =>
            key.startsWith("x-ratelimit") || key === "retry-after" || key === "x-request-id",
        ),
      );
      try {
        exchange.response = JSON.parse(text);
      } catch {
        exchange.response = text;
      }
      const remaining = Number(response.headers.get("x-ratelimit-remaining-tokens"));
      tokens = Number.isFinite(remaining) ? remaining : 0;
      tokensAt = Date.now();
      const { usage } = (exchange.response ?? {}) as { usage?: Groq.CompletionUsage };
      nextAt = tokensAt + (usage?.completion_tokens ?? 0) / outputPerMs;
      return response;
    },
  });

  return {
    async send<T extends Entry["result"]>(
      about: Omit<Entry, "result" | "exchange">,
      call: (client: Groq) => Promise<T>,
    ): Promise<T> {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const available = tokens + (Date.now() - tokensAt) * TOKENS_PER_MS;
        if (available < TOKENS_NEEDED) {
          await sleep((TOKENS_NEEDED - available) / TOKENS_PER_MS);
        }

        await sleep(Math.max(0, nextAt - Date.now()));

        exchange = null;
        let result: T | null = null;
        let error: unknown = null;
        try {
          result = await call(client);
        } catch (e) {
          error = e;
        }
        const sent = exchange as Exchange | null;
        if (!sent) throw error ?? new Error("Nothing was sent");

        const { status } = sent;
        const transient = status === null || status === 429 || status >= 500;
        run.save({ ...about, result: transient ? null : result, exchange: sent });
        if (!transient) {
          if (error) throw error;
          return result as T;
        }

        const wait = (Number(sent.headers["retry-after"]) || 5 * attempt) * 1000 + 1000;
        console.log(`  ${about.promptId}: status ${status}, waiting ${wait / 1000}s`);
        if (wait > LONGEST_WAIT_MS) {
          throw new Error("Daily limit reached. Run the same command later to continue.");
        }
        await sleep(wait);
      }
      throw new Error(`${about.promptId}: gave up after ${MAX_ATTEMPTS} attempts`);
    },
  };
}

async function main() {
  const [name, only] = process.argv.slice(2);
  if (!name) throw new Error("Usage: pnpm eval:survey <run name> [prompt ids]");
  const ids = only?.split(",");
  const prompts = evalPrompts.filter((prompt) => !ids || ids.includes(prompt.id));

  const run = openRun(name);
  const done = (stage: Entry["stage"], model: string, id: string) =>
    run.entries.find(
      (entry) =>
        entry.stage === stage &&
        (entry.gradedModel ?? entry.model) === model &&
        entry.promptId === id &&
        // Verdicts from other judge settings stay in the log but don't count.
        (stage !== "judge" || entry.exchange.request.reasoning_effort === JUDGE_EFFORT) &&
        entry.result !== null,
    )?.result;

  const judgeLane = openLane(run, JUDGE_OUTPUT_PER_MS);
  let judging = Promise.resolve();
  const grade = async (prompt: EvalPrompt, model: string, result: GenerateFormResult) => {
    if (done("judge", model, prompt.id)) return;
    const about = {
      stage: "judge" as const,
      model: JUDGE_MODEL,
      gradedModel: model,
      promptId: prompt.id,
      prompt: prompt.prompt,
    };
    await judgeLane.send(about, async (client) => ({
      verdict: await judge(client, prompt, result),
    }));
    console.log(`judged ${prompt.id} ${model}`);
  };

  // The models have separate limits, so they run side by side.
  await Promise.all(
    MODELS.map(async (model) => {
      const lane = openLane(run);
      for (const prompt of prompts) {
        let result = done("generate", model, prompt.id) as GenerateFormResult | undefined;
        if (!result) {
          const about = {
            stage: "generate" as const,
            model,
            promptId: prompt.id,
            prompt: prompt.prompt,
          };
          result = await lane.send(about, (client) =>
            generateForm(client, prompt.prompt, model),
          );
          console.log(`generated ${prompt.id} ${model}: ${result.status}`);
        }
        // The wrong kind of reply has already failed, so there is nothing to judge.
        if (runChecks(prompt.expect, result)[0].pass) {
          const reply = result;
          judging = judging.then(() => grade(prompt, model, reply));
          judging.catch(() => {});
        }
      }
    }),
  );
  await judging;

  const summary = writeReports(run.dir, {
    name,
    models: MODELS,
    prompts,
    result: (model, id) => done("generate", model, id) as GenerateFormResult,
    verdict: (model, id) =>
      (done("judge", model, id) as { verdict: Verdict | null } | undefined)?.verdict ?? null,
  });
  console.log(summary);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? redact(error.message) : error);
  process.exitCode = 1;
});
