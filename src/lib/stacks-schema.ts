import { z } from 'astro/zod';
import { slugSchema } from './catalog-schema.ts';

/** Words that turn a factual description into a ranking or endorsement. */
export const PROMOTIONAL_PATTERN =
  /#1\b|\b(best|top|no\.?\s?1|number one|ultimate|greatest|leading|must[- ]have|unbeatable|superior|recommended|sponsored|affiliate)\b/i;

const plain = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    // eslint-disable-next-line no-control-regex -- reject control characters in stack text
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Use plain text on one line');

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Use a real date in YYYY-MM-DD format');

export const MIN_STACK_TOOLS = 3;
export const MAX_STACK_TOOLS = 30;

export const stackSchema = z
  .object({
    schemaVersion: z.literal(1),
    slug: slugSchema,
    title: plain(3, 80).refine(
      (v) => !PROMOTIONAL_PATTERN.test(v),
      'Titles must not rank or promote',
    ),
    summary: plain(30, 320).refine(
      (v) => !PROMOTIONAL_PATTERN.test(v),
      'Summaries must be factual: no rankings, "best", sponsorship or endorsement wording',
    ),
    author: z
      .object({
        name: plain(1, 80),
        github: z
          .string()
          .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, 'Use a GitHub username')
          .optional(),
      })
      .strict(),
    toolIds: z.array(slugSchema).min(MIN_STACK_TOOLS).max(MAX_STACK_TOOLS),
    createdAt: date,
  })
  .strict()
  .refine((stack) => new Set(stack.toolIds).size === stack.toolIds.length, {
    message: 'toolIds must not contain duplicates',
    path: ['toolIds'],
  });

export type Stack = z.infer<typeof stackSchema>;
