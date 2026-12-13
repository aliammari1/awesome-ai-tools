# Query recipes

Copy, paste, adapt. Use the first route that is available: MCP, then the script, then raw JSON.

## Contents

- MCP tool calls
- The script: catalog-query.mjs
- The repository CLI
- curl and jq on the static files
- Choosing a source and stating it

## MCP tool calls

Server name `awesome-ai-tools`. All tools are read-only. Setup is in the repository's `mcp/README.md`
(local checkout today; the npm package is not published yet, so do not tell users to `npx` it).

| Need                     | Call                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| A need in plain words    | `find_tools { "request": "free open-source tool to transcribe meetings" }` (start here)   |
| Keywords with filters    | `search_tools { "query": "video", "open_source": true, "pricing": "free" }`               |
| One record, with install | `get_tool { "id": "whisper" }` (id or exact name; `installActions` empty = none recorded) |
| Same-subcategory records | `find_alternatives { "id": "aider", "limit": 20 }`                                        |
| Compare 2-6              | `compare_tools { "ids": ["whisper", "assembly-ai", "elevenlabs"] }`                       |
| Categories and counts    | `list_categories {}`                                                                      |
| Candidates per need      | `build_ai_stack { "needs": ["speech to text", "video editing"], "per_need": 3 }`          |
| Newest records           | `get_recent_changes { "since": "2026-10-01", "exclude_legacy": true }`                    |

`find_tools` returns `understood` (the constraints it applied), `ignored` (words it could not check,
with the reason: repeat these to the user) and `match` (`all`, `partial` when it relaxed price or
open source, `none`). `search_tools` filters: `category`, `subcategory`, `pricing`
(`free|freemium|paid|contact-sales`), `open_source`. Records with a null field never match a filter on it.

## The script: catalog-query.mjs

Zero dependencies, Node 18+. Loads `--file`, else the published catalog (cached 24 hours in
`$XDG_CACHE_HOME/awesome-ai-tools-skills`, stale cache used if the fetch fails; `--offline` uses the cache only).
Orders by relevance to `--q`, otherwise alphabetically. Never by a quality signal.

```sh
S=skills/awesome-ai-tools/scripts/catalog-query.mjs     # path relative to the skill install
node $S --q "transcription" --limit 5
node $S --q "video" --open-source true --pricing free --format json
node $S --same-subcategory-as aider --open-source true
node $S --id whisper --format json
node $S --pricing unknown --category ai-agents --limit 0     # what a filter could not judge
node $S --list-categories
node $S --file public/data/latest/catalog.json --tag self-hosted   # offline, from a checkout
```

Flags: `--q`, `--any`, `--id`, `--same-subcategory-as`, `--category`, `--subcategory`, `--open-source true|false|unknown`,
`--pricing <tier>|unknown`, `--tag`, `--capability`, `--entity-type`, `--status`, `--limit`, `--format table|json|ids`,
`--file`, `--url`, `--offline`, `--refresh`, `--cache-dir`. JSON output carries `note`, `dataVersion`, `matched`,
`shown`, `order` and `notes` (records dropped for null fields, truncation).

## The repository CLI

From a checkout of the repository (also zero dependencies):

```sh
node cli/bin/aitools.mjs search "video" --open-source --limit 10
node cli/bin/aitools.mjs show whisper
node cli/bin/aitools.mjs install whisper          # recorded actions only
node cli/bin/aitools.mjs alternatives aider
node cli/bin/aitools.mjs compare whisper rev
node cli/bin/aitools.mjs search video --json      # envelope with a "note" field
```

`npx awesome-ai-tools-cli` works only after that package is published; check before telling a user to run it.

## curl and jq on the static files

`/data/latest/catalog.json` is the envelope (`dataVersion`, `categories`, `tools`). `/api/tools.json` is
`{ version, updatedAt, count, tools }` with `addedDate` per tool. Both give `subcategory` as `{ id, name }` or null.
If `/data/latest/` returns 404 (it may not be deployed), use `/api/tools.json`.

```sh
B=https://docs.aliammari.dev
curl -s $B/data/latest/catalog.json | jq '{dataVersion, count: (.tools | length)}'

# one record
curl -s $B/api/tools.json | jq '.tools[] | select(.id == "whisper")'

# open-source records in a subcategory, alphabetical, nulls shown honestly
curl -s $B/api/tools.json | jq -r '
  .tools | map(select(.subcategory.id == "ai-coding-assistants" and .openSource == true))
  | sort_by(.name | ascii_downcase)[] | [.name, (.pricing // "not recorded"), .url] | @tsv'

# how many records a pricing filter cannot judge
curl -s $B/api/tools.json | jq '[.tools[] | select(.pricing == null)] | length'

# deprecated or discontinued
curl -s $B/api/tools.json | jq '.tools[] | select(.status != "listed") | {id, status}'
```

In `jq`, `null != "free"` is true and `null == false` is false: write `== true`, `== false` and `== null` explicitly
and never rely on truthiness (`select(.openSource)` silently drops both `false` and `null`).

CSV list delimiters differ by file: `/api/tools.csv` joins tags (and other list fields) with `;`, while
`/data/latest/catalog.csv` joins them with `|`. Parquet and ndjson are in `/data/latest/`.
Only the latest catalog is published. For reproducible answers, save a copy, pass it with `--file`, and quote its `dataVersion`.

## Choosing a source and stating it

Say which you used, in one line: "From the catalog MCP server", "From `catalog-query.mjs` on dataVersion 2026.11.08",
or "From `/api/tools.json` (updatedAt 2026-11-08)". If you fell back from MCP to JSON, say why.
