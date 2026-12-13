# Field guide: reading a catalog record

Authority: `docs/schema-v2.md` and `docs/data.md` in the repository, and `catalog.schema.json` at
`https://docs.aliammari.dev/data/schema/v1/catalog.schema.json`. This file is a reading guide, not the schema.

## Contents

- The rule that governs every field
- v1 fields (populated today)
- v2 and v2.1 fields (mostly absent today)
- Reading freshness
- Reading provenance
- Quirks worth knowing
- What not to say

## The rule that governs every field

`null`, a missing key and an empty array all mean **unknown**. They never mean "no", "none",
"free" or "closed". Write `not recorded`. The catalog is explicit about this: nothing is guessed,
inferred or auto-filled.

## v1 fields (populated today)

| Field               | Shape                                                                                             | Null or empty means                 | Notes                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `id`                | slug string                                                                                       | never null                          | Stable key. File is `catalog/tools/<id>.json`.                                                 |
| `name`, `url`       | strings                                                                                           | never null                          | `url` is the official site. Link it plain.                                                     |
| `description`       | one neutral sentence                                                                              | never null                          | Editorial text, not evidence of any capability beyond what it says.                            |
| `category`          | category id                                                                                       | never null                          | One of 19. `categoryName` is its label.                                                        |
| `subcategory`       | `{ id, name }` or null                                                                            | no subcategory assigned (5 records) | A grouping, not similarity. Its members are not equivalents.                                   |
| `pricing`           | `free`, `freemium`, `paid`, `contact-sales`, `null`                                               | pricing not verified                | A tier label only. No amounts, no plan limits. `paid` does not say how much.                   |
| `openSource`        | `true`, `false`, `null`                                                                           | not verified                        | `false` is a recorded value. See the legacy-import quirk below.                                |
| `tags`              | subset of `local, offline, self-hosted, no-login, api, browser-extension, cli, desktop-app, byok` | no tags recorded                    | An empty list is not "has none of these". Tag filters miss every untagged record.              |
| `lastChecked`       | `YYYY-MM-DD` or null                                                                              | never checked against a source      | The day someone looked at the official source. Absent today for every record.                  |
| `metadataSourceUrl` | URL or null                                                                                       | no evidence page recorded           | The one page supporting the values. Absent today for every record.                             |
| `status`            | `listed`, `deprecated`, `discontinued`                                                            | never null                          | Listing status. Say it first if not `listed`.                                                  |
| `order`             | integer                                                                                           | never null                          | Editorial sort position. Not a ranking, not a score. Never sort by it to answer "which first". |
| `source`            | `{ kind, addedAt or migratedAt }`                                                                 | never null                          | Legacy shape; `provenance` supersedes it.                                                      |

## v2 and v2.1 fields (mostly absent today)

Optional, additive, filled one record at a time from public sources. If absent, say not recorded.

| Field                      | Meaning when present                                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entityType`               | `product`, `provider`, `model`, `framework`, `library`, `agent`, `infrastructure`. Filters never match records without it.                                                  |
| `capabilities`, `useCases` | Slugs from the taxonomy vocabularies. Absent means unmapped, not "cannot do".                                                                                               |
| `openness`                 | `kind` (`open-source`, `source-available`, `open-weights`, `proprietary`, `unknown`), `license` (SPDX), `sourceUrl`, `selfHostable`. Open weights alone is not open source. |
| `protocols`                | Recorded `mcp-server`, `rest-api`, `openapi` and similar, with optional install text. Source of install actions.                                                            |
| `interfaces`, `platforms`  | Where it runs: `web`, `cli`, `desktop`, `ios`, `linux`, ...                                                                                                                 |
| `deployment`               | `cloud`, `local`, `selfHosted`, `onPrem`, `localFirst`, each true, false or null independently.                                                                             |
| `pricingDetail`            | Pricing models, free tier, starting price, pricing URL. Volatile: re-check within 90 days.                                                                                  |
| `lifecycle`                | `active`, `beta`, `deprecated`, `acquired`, `merged`, `rebranded`, `discontinued`, with source and successor.                                                               |
| `evidence`, `verification` | Per-field sources with dates. `verification` present means Verified; it is never implied by `lastChecked`.                                                                  |
| `awesomePick`              | An editorial decision with reviewer and reason. It is not a ranking. Independent of Verified.                                                                               |
| `relationships`            | Edges such as `alternative-to`, `built-on`, `successor-of`. Only declared edges exist.                                                                                      |
| `bestFor`                  | Editorial phrases with scope and reviewer. The only sanctioned place for fit language; quote it, do not extend it.                                                          |
| `privacy`                  | Vendor-documented claims with source and date. Missing claim is unknown, not "no". Not a security assurance.                                                                |
| `modelCompatibility`       | `byok`, `byom`, OpenAI-compatible endpoint, local models, each separate. Volatile.                                                                                          |

## Reading freshness

There is no stored freshness and no score. The catalog derives four states from the newest reviewed
`evidence` for a field: `fresh`, `needs-review`, `stale`, `unverified`. Volatile fields (`pricing`,
`pricingDetail`, `protocols`, `lifecycle`, `privacy`, `modelCompatibility`) go stale in 90 to 180 days; others in 180 to 365.
In practice:

- No `evidence` and no `lastChecked`: treat every value as `unverified` and say so once, not per field.
- `lastChecked` present: report the date and the age in days against today. Do not call it "up to date".
- Always tell the user to confirm pricing and licence on the official page before they act.

## Reading provenance

| `provenance.origin`                                  | Say                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `legacy-readme-import`                               | "Imported from the original README list; no per-field evidence attached." No real addition date. |
| `community-submission`                               | "Submitted by the community on `addedAt`." A submission is not verification.                     |
| `vendor-submission`                                  | "Submitted by the vendor on `addedAt`." Never implies verification.                              |
| `maintainer`, `automated-import`, `verified-refresh` | State the origin and `addedAt`. Check `verification` before saying verified.                     |

## Quirks worth knowing

- About four in five records are legacy imports. Their `openSource: false` and `subcategory` came from the old list. Report as "recorded as no; no evidence attached" and offer the repository license check, instead of asserting closed source.
- `/api/tools.json` and `/data/latest/catalog.json` carry the same v1 fields; the envelope adds `dataVersion`, `categories` and the v2 fields. `/api/tools.json` includes `addedDate`.
- `subcategory` is an object in both published files. Older code may expect a string.
- `get_recent_changes` and "newly added" are misleading for legacy records: their date is the import day (2026-09-21).
- Tag and capability filters return nothing today. That is the data, not a bug.

## What not to say

- "Free" for a null `pricing`. "Open source" for a null `openSource`. "Closed source" for `false` without the evidence caveat.
- "Up to date", "verified", "reviewed" or "trusted" unless `verification` or reviewed `evidence` says so.
- "Similar to" for two records in one subcategory. Say "listed in the same subcategory".
- Any price, plan limit, model name or feature that is not in the description or a v2 field.
