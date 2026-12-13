---
name: awesome-ai-tools-compare
description: Builds a side-by-side table of 2 to 6 named AI tools from the Awesome AI Tools catalog, with a "Differs" column and "not recorded" wherever the record is empty, and declares no winner. Use when the user asks "A vs B", "compare X and Y", "difference between", "which of these should I pick", or "which is cheaper or better" between tools they have named. Reports only recorded facts; for tools the user has not named, use awesome-ai-tools or awesome-ai-tools-alternatives.
license: CC0-1.0
compatibility: Needs Node 18+ and the awesome-ai-tools hub skill installed beside this one (shared loader and references), or an MCP client with the awesome-ai-tools server (compare_tools). Network once for the published catalog; --file works offline.
metadata:
  homepage: https://docs.aliammari.dev
  source: https://github.com/aliammari1/awesome-ai-tools
  family: awesome-ai-tools
  role: focused
---

# Compare named tools, from the record

A comparison is a table of what the catalog recorded, laid side by side. It is not a verdict.
Voice, record-reading rules and the output contract are in the hub skill `awesome-ai-tools`
(read its `SKILL.md`, and `references/field-guide.md` if a field is unclear). Only the compare
workflow lives here.

## Decision rules

- "Which is better / cheaper / faster?" Say the catalog does not rank and may not record the dimension. Show the table, point to the fields that speak to the user's priority, and name the fields that are empty.
- Never produce a score, a tick count or a "winner". A `Differs` of `differs` is a fact about the records, not a reason to prefer one.
- A name with no record gets "not in the catalog". Do not fill its column from memory.
- Columns follow the order the user listed the tools.
- Fewer than 2 or more than 6 tools: ask the user to narrow or split.

## Workflow

```
Compare progress:
- [ ] 1. Resolve each name to a record (id or exact name)
- [ ] 2. Run the script (or MCP compare_tools)
- [ ] 3. Read the Differs column and the not-recorded rows
- [ ] 4. Write the answer in the shape below
```

1. `node scripts/compare.mjs <id-or-name> <id-or-name> [...]` (add `--file catalog.json` offline, `--format json` for data). Exit code 3 means some names have no record; it still prints the rest.
2. MCP route: `compare_tools { "ids": [...] }`, then build the same table by hand.
3. `Differs` values: `differs` (recorded values disagree), `same` (all recorded and equal), `unknown` (recorded values agree but some tool has none), `not recorded` (none has it), `n/a` (free text).
4. If the user stated priorities, map each to a row and say which tools' recorded values meet it and which rows are empty. Do not pick a tool, even when they ask "which is best"; the choice stays theirs.

## Worked example

User: "Whisper vs Assembly AI vs ElevenLabs for transcription, which is cheapest?"

Run: `node scripts/compare.mjs whisper assembly-ai elevenlabs`. Real rows (dataVersion 2026.11.08):

| Field         | Whisper              | Assembly AI          | ElevenLabs           | Differs      |
| ------------- | -------------------- | -------------------- | -------------------- | ------------ |
| Subcategory   | Voice & Speech       | Voice & Speech       | Voice & Speech       | same         |
| Pricing       | not recorded         | not recorded         | not recorded         | not recorded |
| Open source   | yes                  | no                   | no                   | differs      |
| Last checked  | not recorded         | not recorded         | not recorded         | not recorded |
| Record origin | legacy-readme-import | legacy-readme-import | legacy-readme-import | same         |

Good answer:

> The catalog cannot say which is cheapest: pricing is not recorded for any of the three. The one
> recorded difference is open-source status: Whisper is recorded as open source, Assembly AI and
> ElevenLabs as not. All three records are README imports with no evidence attached and no
> `lastChecked`, and the descriptions suggest different jobs (Assembly AI: speech-to-text API;
> ElevenLabs: "voice synthesis platform"), so check fit as well as price. Pricing pages:
> https://www.assemblyai.com/ , https://elevenlabs.io/ . Whisper: https://openai.com/research/whisper .
> Source: compare.mjs, dataVersion 2026.11.08. Catalog records, not endorsements; results are unranked.

Second example, where the answer is a recorded difference: `node scripts/compare.mjs ideoy introvideo`
gives Pricing `paid` vs `freemium` (`differs`), both community submissions added 2026-10-23 and 2026-10-22.

## Anti-patterns

- Naming a winner, or "Whisper wins on cost" when pricing is empty.
- Writing `no` for an empty cell; it is `not recorded`.
- Adding rows the record does not hold (latency, accuracy, languages).
- Comparing a tool that has no record, from memory.

End every comparison with: `Catalog records, not endorsements; results are unranked.`
