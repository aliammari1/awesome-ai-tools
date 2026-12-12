---
name: awesome-ai-tools-verify
description: Helps a person verify one Awesome AI Tools catalog record against official sources and prepare the Help Verify report, listing for the record what is recorded, what is empty, which primary source settles each field, and what to write when something cannot be determined. Use when the user says "verify this record", "check the pricing or license of X in the catalog", "help verify", "fix a stale record", "a catalog entry looks wrong", "claim my tool", or asks what to contribute. Prepares text; a person files it.
license: CC0-1.0
compatibility: Needs Node 18+ and the awesome-ai-tools hub skill installed beside this one, plus the ability to open the vendor's official pages. The queue script (scripts/good-first-issues.mjs) exists only in a repository checkout. Nothing here creates issues or edits records.
metadata:
  homepage: https://docs.aliammari.dev
  source: https://github.com/aliammari1/awesome-ai-tools
  family: awesome-ai-tools
  role: focused
---

# Help verify a catalog record

Most records say "not recorded" because nobody has checked yet. Verifying one is the most useful
contribution. The rule of this skill is the rule of the catalog: write down what a primary source
shows, on the day you looked, and write "could not determine" for the rest. Voice and record
reading are in the hub skill `awesome-ai-tools`. The standards are `docs/help-verify.md` in the repository.

## Decision rules

- You may state a field as verified only if you opened the official page this session. Reading the catalog is not verifying.
- Primary sources only: the vendor's site, pricing page, the repository licence file, docs, changelog. Never review sites, affiliate pages, "listicles" or an AI summary.
- No tracking or affiliate parameters on any URL you report. HTTPS only.
- `lastChecked` is the day you looked, never a later date, never a guess.
- Open weights, source-available or a README badge alone is not "open source". Look for the licence file.
- If the person is the tool's owner or paid by the vendor, they say so in the report. Owners use the claim form instead (see below).
- Do not file issues, push, or edit `catalog/` yourself unless the person asks. Prepare the text; they submit.
- If the destination looks hijacked or malicious, do not post it publicly; point to `SECURITY.md`.

## Workflow

```
Verify progress:
- [ ] 1. Pick the record (or run the queue)
- [ ] 2. Print the checklist for it
- [ ] 3. Open the official pages and read each field's source
- [ ] 4. Fill the report from assets/verification-report.md
- [ ] 5. Hand it to the person to file
```

1. Choose a record. From the repository root of a checkout, `node scripts/good-first-issues.mjs --limit 5 [--focus pricing|license]` prints ready-to-paste task bodies from the stale queue (output only; it creates nothing). Otherwise the person names one.
2. `node scripts/verify-checklist.mjs <id-or-name> [--file catalog.json]` prints, for that record, each field as recorded, its origin and freshness, and the acceptable source for each field.
3. Open the official `url` and each page the checklist names. For each field write what the page shows and the page URL, or `could not determine`.
4. Fill `assets/verification-report.md`. Keep catalog value and finding in separate columns, so a reviewer can see the change.
5. The person files the "Help verify a record" issue form or opens a pull request editing `catalog/tools/<id>.json`. The tool owner uses the "Claim or correct my tool" form: it needs a public proof (DNS TXT, a `/.well-known/awesome-ai-tools-claim.txt` file, or an official-org commit), and a claim never grants Verified or Awesome Pick.

## Worked example

User: "Can you verify the Whisper record?"

Run `node scripts/verify-checklist.mjs whisper`. It reports: origin `legacy-readme-import` (no
per-field evidence), no `lastChecked`, pricing not recorded, `openSource` recorded `true`,
`metadataSourceUrl` not recorded, and the sources to use for each field.

Good result (after the agent actually opened the pages, shown here only as a shape; the
findings are placeholders, not a claim about the real page):

> | Field       | Catalog says | Finding                                                           | Source (retrieved YYYY-MM-DD) |
> | ----------- | ------------ | ----------------------------------------------------------------- | ----------------------------- |
> | Open source | true         | `<licence name> in the official repository's LICENSE file`        | `<repository file URL>`       |
> | Pricing     | not recorded | could not determine: no public pricing page for the model weights | `<URL checked>`               |
>
> I did not edit the record. Checked on YYYY-MM-DD by `<handle>`; no affiliation.

If the agent cannot open the pages (no browsing), the honest output is the checklist plus: "I could not check
these sources, so nothing here is verified."

## Anti-patterns

- Filling `pricing` from memory or a review site, then calling the record verified.
- Setting `lastChecked` without having opened the source.
- Reporting "open source" from a README badge or open weights.
- Posting a claim proof you were not given, or editing a competitor's record.
- Bulk-filing reports to earn credit; credit is by kind of work, not by count.
