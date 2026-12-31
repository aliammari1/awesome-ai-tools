# Taxonomy: vocabularies, contributor process and category proposal

Vocabularies are JSON files in `catalog/taxonomy/`, validated by `taxonomyFileSchema`
(`src/lib/catalog-schema.ts`) and `checkTaxonomies` (`src/lib/catalog-rules.ts`), run by `bun run validate`.

| File                   | Used by                                | Terms |
| ---------------------- | -------------------------------------- | ----- |
| `capabilities.json`    | `capabilities` (features of a product) | 40    |
| `use-cases.json`       | `useCases` (what a person wants done)  | 20    |
| `model-providers.json` | `modelCompatibility.providers`         | 18    |
| `best-for.json`        | `bestFor[].phrase` (editorial)         | 12    |

## Design

- Categories stay broad (19 today). Capabilities and use cases do the detailed filtering.
- Each term: stable `id` (never reused or renamed), `label`, `definition`, optional single `broader`
  (SKOS-style, one parent, no cycles), `aliases` (synonyms for search, unique across the vocabulary),
  `status` (`active` or `deprecated` with `replacedBy`). The file has a semantic `version`.
- Capabilities describe what a tool does; use cases describe why someone uses it. Do not put a capability in
  `useCases` or the reverse. Privacy, openness, pricing and protocols are separate typed fields, not terms.
- Existing records are mapped gradually and only from a public source. Nothing is mapped by keyword guess.
  Zero records carry capabilities or use cases today; that is intentional.
- Search: `taxonomy.json` exposes aliases; readers expand a query to term ids through `aliasIndex()`.

## Contributor process for new terms

1. Open an issue "Taxonomy term" with: proposed id, label, one-sentence definition, broader term, 3 or more
   existing or listed tools that need it, and why no current term fits (or which alias would do).
2. Prefer an alias on an existing term over a new term. A term needs at least 3 tools to justify itself.
3. A maintainer edits the vocabulary file, bumps its `version` (minor for new terms and aliases, major only for
   removals, which are never done: deprecate instead), and runs `bun run validate` and `bun run generate:data`.
4. Retiring a term: set `status: deprecated` and `replacedBy`. Records using it fail validation until moved.

## Best For review rules

- Optional and editorial. A vendor or contributor may suggest a phrase in an issue; only a maintainer
  or reviewer who did not submit the record enters it. The validator blocks `reviewer == provenance.submittedBy`.
- Required per entry: controlled `phrase`, `scope` (for whom or in what situation), `reason` (the observed
  fit, 20+ chars), `reviewer`, `reviewedAt`. An `evidenceUrl` is encouraged when the reason cites a source.
- No superlatives or rankings ("best", "leading", "fastest", "most popular"). Do not repeat vendor slogans.
- At most 3 entries per record. Compare and curated pages may use the field; it never feeds a score.
- Re-review when the product changes materially. Entries older than a year are candidates for the stale queue.
