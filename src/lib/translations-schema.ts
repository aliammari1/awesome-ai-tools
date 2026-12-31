/**
 * Reviewed translations of catalog descriptions: one file per tool and locale at
 * catalog/translations/<locale>/<toolId>.json. Shared catalog data (name, URL, category, flags) is
 * never copied; only the human-readable description is translated. See docs/translations.md.
 */
import { createHash } from 'node:crypto';
import { z } from 'astro/zod';
import { locales, defaultLocale } from './locales.ts';

/** Locales that can carry translations: every supported locale except the source language. */
export const translatableLocales = locales.filter((locale) => locale !== defaultLocale);

/** SHA-256 (hex) of the English description a translation was written from. */
export function hashDescription(description: string): string {
  return createHash('sha256').update(description.normalize('NFC').trim()).digest('hex');
}

export const translationSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(1)
      .max(600)
      // eslint-disable-next-line no-control-regex -- reject control characters, as the catalog does
      .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Use plain text on one line'),
    /** Human reviewer (GitHub handle or name). Required: unreviewed text is not accepted. */
    reviewedBy: z.string().trim().min(1),
    reviewedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (value) =>
          !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value,
        'Use a real date in YYYY-MM-DD format',
      ),
    /** hashDescription() of the English description this text translates. */
    sourceHash: z.string().regex(/^[a-f0-9]{64}$/, 'Expected a SHA-256 hex digest'),
    /**
     * Marks a documentation example. Illustrative files never count as translated: the site keeps
     * showing English and they are left out of sitemap and hreflang logic.
     */
    illustrative: z.boolean().optional(),
  })
  .strict();

export type Translation = z.infer<typeof translationSchema>;

/** True when the English description changed after the translation was reviewed. */
export function isStale(translation: Pick<Translation, 'sourceHash'>, english: string): boolean {
  return translation.sourceHash !== hashDescription(english);
}
