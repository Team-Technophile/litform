import { z } from "zod";

export const MAX_QUESTIONS = 30;

const text = (max: number) => z.string().trim().min(1).max(max);

// Fields are nullable rather than optional: it matches the Prisma columns, and
// a model filling this schema has to say "no value" instead of skipping a key.
const prompt = text(300);
const description = text(500).nullable();
const required = z.boolean();

const choicesConfig = z.strictObject({
  choices: z
    .array(text(120))
    .min(2)
    .max(20)
    .refine(
      (choices) =>
        new Set(choices.map((choice) => choice.toLowerCase())).size ===
        choices.length,
      "Choices must be unique",
    )
    .describe("Distinct options, in display order"),
});

const scaleConfig = z
  .strictObject({
    min: z.int().min(0).max(9),
    max: z.int().min(1).max(10),
    minLabel: text(60).nullable().describe("Meaning of the lowest value"),
    maxLabel: text(60).nullable().describe("Meaning of the highest value"),
  })
  .refine(({ min, max }) => min < max, {
    error: "min must be less than max",
    path: ["max"],
  });

const ratingConfig = z.strictObject({ maxStars: z.int().min(3).max(10) });

/**
 * One question. `type` decides the shape of `config`, which is what
 * `Question.config` holds in the database. Position in `Form.questions` becomes
 * `Question.order`.
 *
 * Types sharing a config shape share a variant. This schema is also sent to the
 * AI model, where every extra variant makes it slower to compile. `required`
 * stays last because models can end a list early when items end in long text.
 */
export const questionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum(["MULTIPLE_CHOICE", "CHECKBOXES", "DROPDOWN", "RANKING"]),
    prompt,
    description,
    config: choicesConfig,
    required,
  }),
  z.strictObject({
    type: z.literal("SCALE"),
    prompt,
    description,
    config: scaleConfig,
    required,
  }),
  z.strictObject({
    type: z.literal("RATING"),
    prompt,
    description,
    config: ratingConfig,
    required,
  }),
  z.strictObject({
    type: z.enum([
      "SHORT_TEXT",
      "LONG_TEXT",
      "YES_NO",
      "DATE",
      "EMAIL",
      "NUMBER",
    ]),
    prompt,
    description,
    config: z.strictObject({}),
    required,
  }),
]);

/** The user-editable content of a form, before it has an owner or a slug. */
export const formDraftSchema = z.strictObject({
  title: text(120),
  description,
  questions: z.array(questionSchema).min(1).max(MAX_QUESTIONS),
});

export type QuestionDraft = z.infer<typeof questionSchema>;
export type FormDraft = z.infer<typeof formDraftSchema>;
