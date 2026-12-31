# Contributing a community stack

A stack is a small, reusable combination of catalog tools (for example, an open-source local coding setup). Stacks live in the repository as one JSON file each, are reviewed in a pull request, and are rendered at `/<locale>/stacks/`.

A stack stores catalog tool IDs only. It never copies tool names, descriptions or URLs, so the catalog stays the single source of truth.

## File

Create `catalog/stacks/<slug>.json`. The file name must equal the slug.

```json
{
  "schemaVersion": 1,
  "slug": "open-source-local-coding",
  "title": "Open-source local coding setup",
  "summary": "Catalog entries people combine to run open-source language models on their own machine and use them from the terminal, an editor, or an autonomous coding agent.",
  "author": { "name": "Your name", "github": "your-github-username" },
  "toolIds": ["ollama", "qwen", "aider"],
  "createdAt": "2026-11-22"
}
```

| Field           | Rules                                                              |
| --------------- | ------------------------------------------------------------------ |
| `schemaVersion` | Must be `1`.                                                       |
| `slug`          | Lowercase kebab-case, unique, equal to the file name.              |
| `title`         | 3-80 characters, plain text.                                       |
| `summary`       | 30-320 characters, factual and neutral, plain text on one line.    |
| `author`        | `name` is required. `github` is optional and is shown as a link.   |
| `toolIds`       | 3-30 unique IDs, each the file name of a tool in `catalog/tools/`. |
| `createdAt`     | Real date, `YYYY-MM-DD`.                                           |

Unknown fields are rejected. The schema is `src/lib/stacks-schema.ts`.

## Editorial rules

- Describe what the tools are and how they fit together. Do not rank them.
- No wording such as "best", "top", "leading", "ultimate", "recommended" or "sponsored". Validation rejects these in titles and summaries.
- No affiliate or sponsored placement. Listing is not an endorsement.
- Only use tools that exist in the catalog. If one is missing, add it through the normal tool submission first.
- Do not state facts about a tool that the catalog does not record.

## Validate

```bash
bun scripts/validate-stacks.mjs
```

It fails on invalid JSON, schema errors, unknown tool IDs, duplicate slugs, a file name that does not match the slug, fewer than three tools, and promotional wording. The tests in `tests/stacks-validation.test.mjs` cover these cases.

## Review

Maintainers check the summary for neutrality, confirm the tools genuinely work together, and check the attribution. Readers can copy any stack into their own browser-local lists with "Copy to my lists", which opens the saved page with a share link (`#v=1&t=<title>&i=<ids>`). Nothing is sent to a server.
