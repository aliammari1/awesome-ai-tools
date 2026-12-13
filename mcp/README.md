# Awesome AI Tools MCP server

A small, read-only [Model Context Protocol](https://modelcontextprotocol.io) server over the
[Awesome AI Tools](https://docs.aliammari.dev) catalog. It reads the canonical catalog records
and returns only what is recorded.

Promises it keeps: unknown metadata is reported as `not recorded` (never guessed), results are never
ranked or called "best", there are no sponsored slots or affiliate links, and every response carries
the notice that results are catalog records, not endorsements.

## Tools

Eight tools, all read-only. Start with `find_tools`.

| Tool                 | Purpose                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `find_tools`         | A need in plain words ("free open-source tool to transcribe meetings") → matching records, what was understood, and what could not be checked |
| `search_tools`       | Keyword search with category, subcategory, pricing and open-source filters                    |
| `get_tool`           | Every recorded field for one tool, with evidence and recorded install or connect actions      |
| `list_categories`    | Categories and subcategories with counts                                                      |
| `find_alternatives`  | Other records in the same subcategory (a grouping, not a similarity rank)                     |
| `compare_tools`      | Side-by-side recorded facts for 2-6 tools, no winner                                          |
| `get_recent_changes` | Newest additions, optionally since a date; `exclude_legacy` drops README-import records      |
| `build_ai_stack`     | Candidates for several needs at once; gathers options, does not choose                        |

`find_tools` uses the same deterministic parser as the site's [Find my tool](https://docs.aliammari.dev/en/find/)
page (`src/lib/find-intent.ts`): no model, no network. Words about something the catalog does not
record, such as a platform or a tag no tool carries yet, come back in `ignored` with the reason
instead of silently matching nothing. When no record meets every constraint, it keeps what the
tool is for (category, type, words) and relaxes the attributes (pricing, open source, tags, privacy),
then says so (`match: "partial"`).

Result lists carry a short summary per tool (id, name, link, description, category, pricing,
open source). `get_tool` returns the full record. Every tool returns text JSON plus
`structuredContent`.

Prompts: `find-tool`, `compare-tools`, `find-alternatives`, `verify-record`.

### Schema v2 fields

Records carry the v2 fields when the catalog has them: `entityType`, `openness`, `lifecycle`,
`verification` (`verified: true` only when a verification record exists), `awesomePick`,
`capabilities`, `relationships` and `provenance`. Missing fields read `not recorded`. Nothing is
inferred.

### Install and connect actions

`get_tool` returns actions derived only from recorded `protocols` and
`openness.sourceUrl`: run or install commands, MCP client config (Claude Code, Claude Desktop,
Cursor, VS Code), documentation links and the source repository. Commands must parse as a plain
command from a short list of known runners (`npx`, `uvx`, `docker run`, ...); anything else is
dropped. An empty list means nothing is recorded. The logic is the site's own `src/lib/install.ts`, bundled in.

### Legacy-import records

About four in five records come from the one-off README import, so their added date is the import
day (2026-09-21), not a real addition date. `get_recent_changes` includes them by default. Pass
`exclude_legacy: true` to list only records with a real addition date. Each record's
`provenance.legacyImport` tells which kind it is.

## Install and run (local)

From a repository checkout (reads `catalog/*.json` directly):

```sh
cd mcp && bun install
node --experimental-strip-types src/index.ts   # or: bun run build && node dist/index.js
```

MCP client config:

```json
{
  "mcpServers": {
    "awesome-ai-tools": {
      "command": "node",
      "args": ["--experimental-strip-types", "/path/to/awesome-ai-tools/mcp/src/index.ts"]
    }
  }
}
```

Install from npm: `npx -y aifind-mcp`, or in Claude Code
`claude mcp add aifind -- npx -y aifind-mcp`. It is listed in the
[MCP Registry](https://registry.modelcontextprotocol.io) as `io.github.aliammari1/aifind`. Outside a checkout it
reads the published dataset `https://docs.aliammari.dev/data/latest/catalog.json` (falling back to
`/api/tools.json`).

## Data source

Order of precedence: `AAT_CATALOG_DIR` (repo path), `AAT_CATALOG_URL` (static site base URL),
enclosing checkout, then the published site. The server holds no catalog logic of its own: no
scoring beyond text matching, no copies of the data.

## Remote hosting

Not built. The server is stdio-only. A Streamable HTTP wrapper around `createServer()` from
`src/server.ts` is the intended path; it would also need a `remotes` entry in `server.json`.

## Develop

```sh
bun run test       # node:test, includes a stdio end-to-end test
bun run typecheck  # tsc --noEmit
bun run build      # bundles src/ and the shared src/lib parser into dist/index.js
```

## Releasing

Bump the version in `package.json` and in both version fields of `server.json`, merge, then push an `mcp-v<version>` tag. `.github/workflows/release-mcp.yml` checks that the three versions match the tag, then typechecks, tests, builds and publishes to npm with trusted publishing (OIDC) and provenance. Then run `mcp-publisher publish` in `mcp/` to update the [MCP Registry](https://registry.modelcontextprotocol.io) entry `io.github.aliammari1/aifind`.
