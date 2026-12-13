---
name: awesome-ai-tools-stack
description: Breaks a project goal into needs and gathers unranked candidate tools per need from the Awesome AI Tools catalog, showing which subcategory "slots" hold matches and saying "no catalog record found" where there are none. Use when the user asks "what stack for Z", "what tools do I need to build X", "tools for each part of my pipeline", or wants open-source or self-hosted options per component. Gathers options; does not choose a stack or claim the tools work together.
license: CC0-1.0
compatibility: Needs Node 18+ and the awesome-ai-tools hub skill installed beside this one (shared loader and references), or an MCP client with the awesome-ai-tools server (build_ai_stack). Network once for the published catalog; --file works offline.
metadata:
  homepage: https://docs.aliammari.dev
  source: https://github.com/aliammari1/awesome-ai-tools
  family: awesome-ai-tools
  role: focused
---

# Stack candidates, one need at a time

A stack is a set of choices. The catalog records tools, not choices, and does not record whether
two tools work together. So: split the goal into needs, show the candidates for each, say what is
missing, and leave the choosing to the user. Voice, record reading and the output contract are in
the hub skill `awesome-ai-tools`; this file adds the stack workflow.

## Decision rules

- Do not pick a stack. If the user gives criteria, show which candidates meet them on recorded fields and name the fields that are empty.
- Compatibility between tools is not recorded unless a `relationships` edge or `protocols` entry says so. Say "compatibility not recorded".
- A need whose words match nothing gets "no catalog record found". A need whose words match records that the filters then remove gets "no candidates meet the filters" with the word-match count; that is not a catalog gap. Do not name a tool from memory to fill either.
- Constraints (open source, free tier) are filters. Unknowns are left out, and you say how many.
- Needs are words, and matching is by words: if a need returns nothing, try one synonym before reporting a gap (for example "speech recognition" for "speech to text").
- Truncation by alphabet is not a ranking: say how many more exist.

## Workflow

```
Stack progress:
- [ ] 1. Write 2-8 needs in plain words; confirm with the user if the goal is vague
- [ ] 2. Run stack-slots for the needs (with the user's filters)
- [ ] 3. Retry empty needs once with a synonym
- [ ] 4. Report per need: slots, candidates, gaps, filtered-out counts
```

1. `node scripts/stack-slots.mjs --need "speech to text" --need "video editing" [--open-source true] [--per-need 5] [--any] [--format json]` (`--file catalog.json` offline). MCP route: `build_ai_stack { "needs": [...], "per_need": 5 }` returns candidates only (per need: match, total, candidates, ignored filters), with no slot counts; for the slot report, run the script.
2. "Slots" are the subcategories where a need's matches live, with counts. They show the shape of the shelf, not which tool suits.
3. For a deeper look at one need, run the hub's `scripts/catalog-query.mjs --q "<need>" --limit 0`.

## Worked example

User: "I want to build a podcast clip tool. What would I need?"

Needs agreed: speech to text, video editing, vector database.
Run: `node scripts/stack-slots.mjs --need "speech to text" --need "vector database" --need "video editing" --per-need 3`
(dataVersion 2026.11.08).

Real output, abridged: "speech to text": 4 matching records, slots `voice-and-speech: 3`,
`llm-tools-and-frameworks: 1`, first three alphabetically Assembly AI, Transcribe Video: To The Text,
UberLLM. "video editing": 45 records, 42 in `video-creation-and-editing`. "vector database": no catalog record found.

Good answer:

> Three needs, three different situations in the catalog.
> **Speech to text:** 4 records match the words (3 under Voice & Speech); Assembly AI (pricing not recorded), Transcribe Video: To The Text (freemium), UberLLM (paid) and one more. The word match misses Whisper, which is recorded as open source under Voice & Speech and describes "speech recognition"; a second search with "speech recognition" finds it (plus Karaoke Captions, freemium, under Video Creation & Editing).
> **Video editing:** 45 records, 42 of them under Video Creation & Editing. I am showing three alphabetically; 42 more exist and the order says nothing about quality. Tell me whether you need captions, clipping or generation and I will filter.
> **Vector database:** no catalog record found. That does not prove none exists; the catalog just does not list one.
> Whether these work together is not recorded. I have not chosen a stack. Source: stack-slots.mjs, dataVersion 2026.11.08. Catalog records, not endorsements; results are unranked.

## Anti-patterns

- Presenting one tool per need as "the stack".
- Filling a gap ("use Pinecone for vectors") from memory.
- Claiming integrations, or "works well with".
- Dropping unknown-pricing tools silently when the user asked for free.

End with: `Catalog records, not endorsements; results are unranked.`
