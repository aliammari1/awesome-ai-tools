# Catalog record schema v2

Source of truth: `src/lib/catalog-schema.ts` (Zod 4, also the Astro Content Collection schema).
Cross-field and cross-record rules: `src/lib/catalog-rules.ts`, run by `bun run validate`.
Read helpers: `src/lib/provenance.ts`. Migration: `scripts/migrate-schema-v2.mjs`.

## Principles

- Additive only. Every v2 field is optional. Absent or `null` means unknown, never "no".
- Nothing is guessed, inferred from heuristics or auto-filled. The migration adds only `schemaVersion`
  and `provenance` (derived 1:1 from `source`).
- No rankings and no opaque quality score. Freshness is derived into four named states.
- Catalogued, Verified and Awesome Pick are three independent states.

## Field reference (new in v2)

| Field           | Shape                                                                                                | Notes                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` | `1` or `2`                                                                                           | Record-model marker. Absent means v1.                                                                                                  |
| `provenance`    | see below                                                                                            | Replaces `source`.                                                                                                                     |
| `entityType`    | `product`, `provider`, `model`, `framework`, `library`, `agent`, `infrastructure`                    | One primary type per record.                                                                                                           |
| `providerId`    | slug                                                                                                 | Id of the provider record. Must exist; target `entityType` must be `provider` if set.                                                  |
| `capabilities`  | slug[]                                                                                               | Features of a product. Features are not separate records.                                                                              |
| `openness`      | `{ kind, license?, sourceUrl?, selfHostable?, commercialUseRestricted? }`                            | See Openness.                                                                                                                          |
| `protocols`     | `{ kind, url?, install? }[]`                                                                         | `mcp-server`, `mcp-client`, `mcp-registry`, `agent-skills`, `a2a`, `openapi`, `webmcp`, `rest-api`, `graphql-api`. One entry per kind. |
| `interfaces`    | enum[]                                                                                               | `web`, `cli`, `desktop`, `mobile`, `browser-extension`, `ide-extension`, `api`, `sdk`.                                                 |
| `platforms`     | enum[]                                                                                               | `windows`, `macos`, `linux`, `ios`, `android`, `web`.                                                                                  |
| `deployment`    | `{ cloud, local, selfHosted, onPrem, localFirst }`                                                   | Each `boolean` or `null`, independent.                                                                                                 |
| `pricingDetail` | `{ models[], freeTier?, startingPrice?, pricingUrl? }`                                               | Models: `free`, `freemium`, `subscription`, `usage-based`, `one-time`, `enterprise`, `contact-sales`. The v1 `pricing` enum stays.     |
| `lifecycle`     | `{ status, changedAt?, note?, sourceUrl?, previousNames?, successorId?, successorOf?, acquiredBy? }` | Status: `active`, `beta`, `deprecated`, `acquired`, `merged`, `rebranded`, `discontinued`.                                             |
| `evidence`      | `Evidence[]`                                                                                         | Per-field claims.                                                                                                                      |
| `verification`  | `{ sourceUrl, retrievedAt, checkedBy, scope? }`                                                      | Presence means Verified.                                                                                                               |
| `awesomePick`   | `{ reviewer, reviewedAt, reason }`                                                                   | Editorial decision.                                                                                                                    |

The v1 `status` (`listed`, `deprecated`, `discontinued`) is the listing status and still controls
what is listed. `lifecycle.status` describes the product's real-world state and does not remove it.

### Provenance

| `origin`                                                                                          | Date key     | Meaning                                                                                                                                |
| ------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `legacy-readme-import`                                                                            | `importedAt` | Bulk README migration (403 records, shared date 2026-09-21). Not an addition date.                                                     |
| `maintainer`, `community-submission`, `vendor-submission`, `automated-import`, `verified-refresh` | `addedAt`    | Real addition date. Optional `submittedBy`, `affiliation` (`independent`, `vendor`, `maintainer`, `unknown`), `submissionUrl`, `note`. |

Both origins can carry a link to this repository's public history. Use `submissionUrl` for the
issue or pull request that proposed or introduced the listing. A single PR can introduce several tools.
For a resubmission, link to the PR whose changes were incorporated. An issue may have been resolved
by a separate commit, and an incorporated PR may have been closed without a GitHub merge.

When the submission is unavailable, use `recordUrl` for a full commit permalink or a pinned
README line (`blob/<40-character SHA>/README.md?plain=1#L<number>`). The archived README shows
a prior listing. Preserve its import date and leave the original addition date unknown.
If neither source can be established, omit both links. These links do not establish a human review,
affiliation, endorsement or verification of product claims.

A vendor submission never implies verification. While both exist, `provenance` must agree with
`source` (checked by the validator). Readers call `addedDate(tool)` (real date or `null`),
`entryDate(tool)` (date in the dataset, for ordering and lastmod) and `provenanceLabel(tool)`.

### Openness

`openness.kind`: `open-source`, `source-available`, `open-weights`, `proprietary`, `unknown`.

- `open-source` follows the OSI definitions: an OSI-approved license. For AI systems, open weights
  alone is not open source.
- `source-available`: readable source under a license that withholds open-source freedoms (BSL, SSPL,
  Elastic, Commons Clause, PolyForm).
- `open-weights`: weights downloadable, whatever the license; say which in `license`.
- `license` is an SPDX id (`MIT`, `Apache-2.0`) or `LicenseRef-<name>` for custom licenses.
- `selfHostable` and `deployment.localFirst` are independent of the license.
- `commercialUseRestricted` may be set only with reviewed evidence for `openness`.
- The legacy `openSource: true|false|null` stays valid and must not contradict `openness`.

### Evidence and verification

`Evidence`: `{ field, sourceUrl, retrievedAt, checkedBy, method: manual|automated, status:
reviewed|candidate, reviewedBy?, confidence?: high|medium|low, note? }`. `field` is a top-level field
name or `field.sub`. Automated output is `candidate` until a person reviews it; automated evidence
cannot be `reviewed` without `reviewedBy`.

Verified: add `verification` with the public source, retrieval date and who checked. Every field in
`scope` needs reviewed evidence. Nothing sets it by default, and `lastChecked` does not imply it.

Awesome Pick: add `awesomePick` with reviewer, date and a reason of at least 20 characters. Only listed
tools qualify. It does not require or imply Verified, and Verified does not imply a pick. The
selection methodology is a separate editorial document (out of scope here).

### Freshness (derived, never stored)

`fieldFreshness(tool, field, today)` returns `fresh`, `needs-review`, `stale` or `unverified` from the
newest reviewed evidence. Volatile fields (`pricing`, `pricingDetail`, `protocols`, `lifecycle`):
fresh up to 90 days, needs-review up to 180, then stale. Others: 180 and 365. No reviewed evidence
means `unverified`. There is no numeric score.

### Lifecycle rules

`deprecated`, `acquired`, `merged`, `rebranded` and `discontinued` require `lifecycle.sourceUrl`.
`successorId` and `successorOf` must be existing record ids. `acquiredBy` is only valid for `acquired`.

## Entity types and "one product = one primary entity"

Pick the type that describes the thing a person would adopt: `product` (end-user app or service),
`provider` (organisation that makes tools), `model`, `framework`/`library` (code you build with),
`agent`, `infrastructure` (serving, vector stores, observability). Leave it out when unsure.
A feature of a product is a `capabilities` entry, not a new record. The validator warns (does not fail)
when several records share a host and are not linked by `providerId` or a successor, so reviewers can
check for feature-splitting. Existing multi-record cases are listed by `bun run validate --warnings`.

## Migration plan (expand and contract)

1. Expand (done): v2 fields added as optional, `schemaVersion` introduced, data contract `1.0.0` to
   `1.1.0` (additive). `source` kept next to `provenance`. Records migrated by
   `bun scripts/migrate-schema-v2.mjs --write` (default is `--dry-run`).
2. Dual write: `new-tool.mjs`, `issue-to-record.mjs` and the contribute form write `provenance` along
   with `source`. Readers use `src/lib/provenance.ts` only.
3. Contract (future major, `2.0.0`, `/data/schema/v2/`): after all writers and consumers moved, make
   `provenance` required, drop `source` and the `source_kind` column. Not done yet.

The migration is deterministic and idempotent. It never invents facts. Roll back with git.

## How to fill fields

1. Only add a field you can source from a public page. Put that page in `evidence`.
2. Prefer leaving a field out over writing a guess.
3. Run `bun run validate`, then `bun run generate:data` and `bun run generate:readme`.

Example:

```json
{
  "schemaVersion": 2,
  "name": "Example Agent",
  "url": "https://example.com/",
  "description": "Open-source coding agent with an MCP server.",
  "category": "code-generation-and-development",
  "subcategory": null,
  "order": 9999,
  "openSource": true,
  "pricing": "free",
  "status": "listed",
  "source": { "kind": "community", "addedAt": "2026-11-22" },
  "provenance": { "origin": "community-submission", "addedAt": "2026-11-22" },
  "entityType": "agent",
  "openness": {
    "kind": "open-source",
    "license": "Apache-2.0",
    "sourceUrl": "https://github.com/example/agent",
    "selfHostable": true
  },
  "protocols": [{ "kind": "mcp-server", "url": "https://example.com/docs/mcp" }],
  "evidence": [
    {
      "field": "openness",
      "sourceUrl": "https://github.com/example/agent",
      "retrievedAt": "2026-11-22",
      "checkedBy": "reviewer-handle",
      "method": "manual",
      "status": "reviewed"
    }
  ]
}
```

## Room left for later work

Localized text, review history and tool-page evidence UI
can be added as further optional fields without a major version.

## v2.1 additions (data contract 1.2.0)

All fields are optional, additive and never auto-filled. No record carries them yet: they are added
one record at a time from public sources. `bun run validate` enforces the rules below.
Vocabularies live in `catalog/taxonomy/*.json` (see `docs/taxonomy.md`); loaded by `src/lib/taxonomy.ts`.

| Field                | Shape                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `capabilities`       | Now validated against `capabilities.json` (was any slug). Deprecated terms are rejected with the replacement named.                    |
| `useCases`           | term id[] from `use-cases.json`, max 8.                                                                                                |
| `relationships`      | `{ type, target, evidenceUrl?, retrievedAt?, editorial?, note? }[]`, max 30.                                                           |
| `bestFor`            | `{ phrase, scope, reason, reviewer, reviewedAt, evidenceUrl? }[]`, max 3.                                                              |
| `privacy`            | `{ policyUrl?, claims: { kind, value, days?, regions?, statement, sourceUrl, retrievedAt, checkedBy }[] }`                             |
| `modelCompatibility` | `{ byok?, byom?, openaiCompatibleEndpoint?: { consumes?, exposes? }, localModels?, providers?, sourceUrl?, retrievedAt?, checkedBy? }` |

`evidence.field` and `verification.scope` also accept `relationships`, `privacy`, `modelCompatibility`.

### Relationships

Types: `alternative-to` and `integrates-with` (symmetric), `built-on`, `successor-of`, `rebrand-of`,
`acquired-by` (directed: the record declaring the edge is the subject). Edges are stored once, on the
declaring record; inverses (`foundation-of`, `predecessor-of`, `renamed-to`, `acquirer-of`) are derived in
`relationships.json`, never stored. Rules: target must exist and not be the record itself; no duplicate
`type+target`; every type except `alternative-to` requires `evidenceUrl` (and `retrievedAt`);
`alternative-to` needs `evidenceUrl` or an `editorial` review (reviewer, date, reason of 20+ chars);
`successor-of`/`rebrand-of` may not form a two-way cycle; superlatives are rejected in `note`.
The graph is data only (`public/data/latest/relationships.json`). It creates no pages: any alternatives or
ecosystem page needs its own editorial decision and the existing thin-content threshold.
`lifecycle.successorId` and `successorOf` stay valid; a relationship does not replace them.

### Best For

Editorial, never vendor copy. `phrase` is a term of `best-for.json`; `scope` says for whom or in what
situation; `reason` (20+ chars) states the fit; `reviewer` and `reviewedAt` are required. The validator
rejects: unknown or deprecated phrases, duplicate phrases, superlatives and ranking words ("best",
"leading", "fastest", "most popular", ...), a reviewer equal to `provenance.submittedBy` (a submitter may
suggest, not self-certify), and non-listed records. Review rules: docs/taxonomy.md.

### Privacy and data handling

Only what the vendor documents. Each claim is one `kind` with an enumerated `value`:
`training-on-customer-data` (`not-used`, `used`, `opt-out`, `opt-in`, `varies-by-plan`), `retention`
(`none`, `fixed-period` + `days`, `configurable`, `indefinite`, `varies-by-plan`), `zero-data-retention`
(`default`, `available-on-request`, `enterprise-only`), `local-processing` (`all`, `optional`, `none`),
`data-residency` (`fixed`, `selectable`, optional `regions`), `enterprise-deployment` (`on-prem`,
`private-cloud`, `dedicated-tenant`). Each needs a `statement` (quote or close paraphrase, max 300 chars),
the vendor `sourceUrl`, `retrievedAt` and `checkedBy`; one claim per kind. A missing claim means unknown,
not "no". There is no privacy score; wording like "guarantee", "100%" or superlatives is rejected.
This is a statement of what a page says on a date, not a legal or security assurance. Tool pages should
show the statement, source and date; treat as volatile (re-check within 90 days).

### Model compatibility

`byok` (own provider API key) and `byom` (own or custom model) are separate. OpenAI-compatible endpoint
support is separate again: `consumes` (works with any endpoint you configure) vs `exposes` (offers such an
API). `localModels` is distinct from generic API support. `providers` lists provider families and local
runtimes from `model-providers.json`. Any non-null claim or provider list needs `sourceUrl`, `retrievedAt`
and `checkedBy`. The legacy `byok` tag must not contradict `byok: false`. Volatile: re-check within 90 days.

### Exports and readers

`public/data/latest/taxonomy.json` (vocabularies with aliases for search expansion), `relationships.json`
(edges, derived inverses flagged `derived: true`), `taxonomy.schema.json`. CSV and Parquet columns are
unchanged. Downstream readers to update when they adopt the fields: `src/lib/provenance.ts` freshness
(treat `privacy` and `modelCompatibility` as volatile), the tool page (show claim, source, date), directory
search (expand queries through `aliasIndex`), MCP and CLI (expose capabilities/relationships).

### Writers

`scripts/new-tool.mjs` (origin `maintainer`), `scripts/issue-to-record.mjs` and the contribute page builder
(origin `community-submission`) now emit `schemaVersion: 2` and `provenance` next to `source`.
The issue form's affiliation answer maps to `provenance.affiliation` (`independent`, `vendor`, `unknown`);
it never implies verification.
