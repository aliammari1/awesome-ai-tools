---
name: awesome-ai-tools-alternatives
description: Lists alternatives to a named AI tool from the Awesome AI Tools catalog, meaning other records in the same subcategory, optionally filtered to open-source, pricing tier or tag, with unknowns reported as "not recorded" and no similarity ranking. Use when the user says "alternatives to X", "something like X", "open-source version of X", "free alternative to X", "self-hosted replacement for X", or is leaving a deprecated or discontinued tool. Same-group records are not verified equivalents.
license: CC0-1.0
compatibility: Needs Node 18+ and the awesome-ai-tools hub skill installed beside this one (it provides scripts/catalog-query.mjs and the references), or an MCP client with the awesome-ai-tools server. Network once for the published catalog; --file works offline.
metadata:
  homepage: https://docs.aliammari.dev
  source: https://github.com/aliammari1/awesome-ai-tools
  family: awesome-ai-tools
  role: focused
---

# Alternatives to a tool, from the record

The catalog does not know which tools substitute for which. It knows which records share a
subcategory. Say that, list them, and let the user's criteria do the narrowing. Voice, record
reading and the output contract are in the hub skill `awesome-ai-tools`; this file adds only the
alternatives workflow. The helper is the hub's `scripts/catalog-query.mjs`.

## Decision rules

- Subcategory is a grouping, not similarity. Never write "similar to", "closest", "drop-in" or "equivalent".
- Apply the user's constraints (open source, free tier, tag) as filters. A null never passes a filter; report how many were left out and offer `unknown` to list them.
- No ordering by fit. Alphabetical, with truncation stated.
- If the named tool has no record, say so, then search by the task in plain words instead.
- If the named tool has no subcategory, say so; fall back to `--category`.
- A tool the user is leaving because it is `deprecated` or `discontinued`: state the status first. A recorded `lifecycle.successorId` is the only named successor you may mention.

## Workflow

```
Alternatives progress:
- [ ] 1. Find the named record (id or exact name)
- [ ] 2. List its subcategory with the user's filters
- [ ] 3. Report filtered-out counts and truncation
- [ ] 4. Ask which criterion matters if none was given
```

1. `node <hub>/scripts/catalog-query.mjs --id <tool>` (or MCP `get_tool`).
2. `node <hub>/scripts/catalog-query.mjs --same-subcategory-as <id> [--open-source true] [--pricing free] [--tag self-hosted] --limit 0`. MCP: `get_tool { "id": "<id>" }` for its subcategory, then `search_tools { "subcategory": "<subcategory id>", "limit": 50 }` and leave the named tool out of the result. Add `"open_source": true` or `"pricing": "free"` only when the user asked for them. `find_alternatives { "id": "<id>" }` takes no filters, and MCP has no tag filter; for `--tag`, use the script.
3. Present up to about 8 rows (name, pricing, open source, link) and say how many more exist.

## Worked example

User: "Open-source alternatives to Aider?"

Run: `node <hub>/scripts/catalog-query.mjs --same-subcategory-as aider --open-source true --limit 0`
(dataVersion 2026.11.08: Aider's subcategory is AI Coding Assistants; 18 other records are listed there).

Good answer:

> The catalog lists 18 other records under AI Coding Assistants, the same subcategory as Aider. Six
> are recorded as open source (alphabetical, unranked): CodeT5, Continue.dev, md2, Orbi (freemium),
> YYLO, Zed. Pricing is not recorded for five of the six, and no record has been checked against a
> source (`lastChecked` empty), so confirm each licence on its own page. These are records in the
> same group, not verified equivalents: tell me whether you need a terminal tool, an editor, or a
> model, and I will check descriptions against that. Catalog records, not endorsements; results are unranked.

Where the honest answer is "not recorded": "Self-hosted alternatives to Aider?" runs
`--same-subcategory-as aider --tag self-hosted`, which returns 0 and reports 18 records with no tag. Say that no record carries the
`self-hosted` tag, that self-hosting is therefore not recorded for any of them, and show the open-source list as the nearest recorded fact.

## Anti-patterns

- "Best open-source alternative", "closest match", similarity scores.
- Treating `openSource: false` as proof a tool is closed; on README-import records it carries no evidence.
- Quietly dropping records with null fields.
- Recommending a tool that is not in the catalog.

End with: `Catalog records, not endorsements; results are unranked.`
