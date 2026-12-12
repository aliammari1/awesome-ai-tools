# Reviewed translations

The site shows catalog descriptions in the visitor's language only when a human has reviewed a translation. Everything else is shown in English with a clear notice. We do not machine-translate descriptions, and we never publish a page in another locale that only pretends to be translated.

## What is translated

Only the `description` of a tool. Names, URLs, categories, flags and every other catalog field are shared and are not copied into translation files. The interface text is translated separately in `src/i18n/`.

## File format

One file per tool and locale: `catalog/translations/<locale>/<toolId>.json`, for example `catalog/translations/fr/aider.json`.

```json
{
  "description": "Assistant de programmation IA open source pour le terminal, intégré à Git.",
  "reviewedBy": "reviewer-handle",
  "reviewedAt": "2026-11-22",
  "sourceHash": "<sha256 of the English description>"
}
```

- `<locale>` is one of `fr ar es de zh ja` (every supported locale except English).
- `reviewedBy` is a human reviewer other than a machine. It is required.
- `sourceHash` ties the translation to the English text it was written from. Get it with `node scripts/validate-translations.mjs --hash <toolId>`.
- `illustrative: true` marks documentation examples. Such a file never counts as translated. The repository contains one (`fr/aider.json`) to show the format; delete it when the first real translation lands.

## Contributor workflow

1. Pick a tool and a locale. Check no file exists for that pair.
2. Translate the English description in `catalog/tools/<toolId>.json` yourself or with help, but read and correct the result: meaning, product names kept as they are, same level of claims (do not add marketing words or facts).
3. Create the file above with your `reviewedBy` handle, today's date and the hash.
4. Run `bun run validate:translations`.
5. Open a pull request. A second person who reads the locale reviews it; the merge is the review. Put their handle in `reviewedBy` if they changed the text.

## Review rules

- Faithful to the English: no extra claims, no dropped caveats.
- Product names, code identifiers and proper nouns are not translated.
- One sentence, plain text, no control characters, at most 600 characters.
- Machine output is not accepted unless a fluent human reviewed and corrected it; `reviewedBy` names that person.
- A translation is stale when the English description changes (the hash no longer matches). Stale files are not shown; the page falls back to English until someone re-reviews and updates `sourceHash`. `bun run validate:translations` lists stale files; add `--strict` to make them fail CI.

## How the site behaves

`translatedDescription(tool, locale)` in `src/lib/translations.ts` returns `{ text, translated }`. When there is no valid, current, non-illustrative translation it returns the English description with `translated: false`, and `TranslationNote` shows "Shown in English: no reviewed translation yet." Wrap English text in `lang="en"` when it appears on a non-English page.

Indexing follows the same flag: a localized page for a tool is listed in hreflang clusters and the sitemap only when `hasReviewedTranslation(tool, locale)` is true. Fallback pages stay `noindex` and their canonical points to English, and they are never advertised as alternates.

### Where the rule is implemented

- `src/layouts/BaseLayout.astro`: for `/<locale>/tools/<id>/` it computes the reviewed locales with `hasReviewedTranslation`. Only those locales (plus English and `x-default`) appear as hreflang alternates, each page lists itself, and a non-English tool page without a reviewed translation is `noindex` with its canonical pointing to the English page.
- `src/lib/sitemap-options.mjs`: applies the same rule from `catalog/translations` (valid, current, non-illustrative), so fallback tool pages are not in the sitemap and the sitemap `xhtml:link` alternates for a tool list only reviewed locales. With no reviewed translations today, only the 499 English tool pages are in the sitemap.
- Other pages (home, categories, hubs, ...) keep the site-wide behaviour.
