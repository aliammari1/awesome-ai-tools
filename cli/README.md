# awesome-ai-tools-cli

Find AI tools from the terminal: say what you need in plain words. Searches the [Awesome AI Tools](https://github.com/aliammari1/awesome-ai-tools) catalog (500+ tools, CC0). No runtime dependencies, Node 20+.

> Catalog records, not endorsements. Results are unranked (alphabetical). Unknown stays unknown: missing facts print as `not recorded`.

```sh
npx awesome-ai-tools-cli find "free tool to transcribe meetings"   # after the package is published
node bin/aitools.mjs find "open source coding assistant"           # from a checkout (Node 22.18+)
```

```text
Understood: Open source · Type: AI Coding Assistants
Open-source status is recorded for 492 of 506 tools.
Every tool below meets the whole request.

ID            NAME          CATEGORY                      OPEN SOURCE  PRICING
aider         Aider         Code Generation & Developme…  yes          not recorded
continue-dev  Continue.dev  Code Generation & Developme…  yes          not recorded
```

`find` uses the same parser as the site's [Find my tool](https://docs.aliammari.dev/en/find/) page. It prints what it understood, and any words the catalog cannot check (a platform, a price amount, a tag no tool carries yet) with the reason. When no tool meets the whole request it relaxes price and open-source first and says so.

Commands: `find`, `pick`, `search`, `show`, `install`, `categories`, `alternatives`, `compare`, `recent`, `random`, `export`. Run `aitools --help`.

Data comes from the published static artifact `https://docs.aliammari.dev/data/latest/catalog.json` (CC0-1.0), cached for 24 hours under `$XDG_CACHE_HOME/awesome-ai-tools-cli`. Use `--offline` for cache only, `--refresh` to refetch, `--file <catalog.json>` for a local copy (accepts the catalog envelope, the `/api/tools.json` payload, or an array). `--json` emits a stable envelope with a `note` field; `export --format csv|ndjson|json` dumps records. `NO_COLOR` is respected.

`pick [query]` opens an optional interactive picker: type to filter (fuzzy, so `cdx` finds Codex), up/down or ctrl-p/ctrl-n to move, enter to show the record's details, ctrl-o to open the official site, ctrl-y to copy its URL (terminal clipboard escape, the URL is also printed), esc or ctrl-c to quit. A preview under the list shows the description, open-source status, pricing and last checked date; unknown values read `not recorded`. While you type, matches are ordered by how well they fit your query, not by quality; with an empty query the list is alphabetical. It uses only `node:readline`, honours `NO_COLOR` and `--no-color` (the selected row is marked with `>`, not colour alone), and works when stdin and stdout are terminals. In a pipe, in CI or with `--json` it prints the same output as `search <query>` and exits normally, so scripts are unaffected. Install actions are separate: see `install` below.

`alternatives <id>` lists other tools in the same category, nothing more: no similarity score, no ranking.

## Schema v2 data

`show` and `--json` output carry the v2 fields when a record has them: `entityType`, `openness`, `lifecycle`, `verification` (verified only when a verification record exists), `awesomePick`, `capabilities`, `relationships` and `provenance`. Missing fields read `not recorded` (`null` in JSON).

`install <id>` (also shown inside `show`) prints recorded run, install and MCP-connect actions: commands, client config snippets (Claude Code, Claude Desktop, VS Code), documentation links and the source repository. Actions come only from recorded `protocols` and `openness.sourceUrl`; install text must parse as a plain command from a short list of known runners (`npx`, `uvx`, `docker run`, ...) or it is dropped. No actions means nothing is recorded, not that the tool cannot be installed. The CLI bundles the same `src/lib/install.ts` parser as the website and MCP server.

## Legacy-import records

Most records come from the one-off README import, so their added date is the import day (2026-09-21), not a real addition date. `recent` includes them by default. Pass `--exclude-legacy` to list only records with a real addition date (`provenance.origin` is not `legacy-readme-import`).

Tests: `npm test` (uses a local fixture, no network). Build: `bun run build` bundles `bin/`, `src/` and the shared parser from the repository's `src/lib` into `dist/aitools.js`, which is what the package ships.

## Releasing

`.github/workflows/release-cli.yml` publishes to npm with trusted publishing (OIDC) on a `cli-v*` tag, or on a manual run with `dry_run=false`. npm adds a trusted publisher only to a package that exists, so the first version is published by hand from `cli/` with [Bun](https://bun.sh) installed, because `prepack` runs `bun run build` to make `dist/` (`npm login`, then `npm publish --access public`). Then, on npmjs.com, open the package's Settings > Trusted Publisher > GitHub Actions and enter repository `aliammari1/awesome-ai-tools`, workflow `release-cli.yml` and environment `npm-release`. After that, publish only through the workflow.
