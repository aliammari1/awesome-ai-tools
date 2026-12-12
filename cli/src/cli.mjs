import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CliError, loadCatalog } from './catalog.mjs';
import { COMMANDS } from './commands.mjs';
import { NOTE, useColor } from './format.mjs';

const PKG_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version;

const OPTIONS = {
  json: { type: 'boolean' },
  file: { type: 'string' },
  url: { type: 'string' },
  offline: { type: 'boolean' },
  refresh: { type: 'boolean' },
  category: { type: 'string' },
  'open-source': { type: 'boolean' },
  pricing: { type: 'string' },
  'exclude-legacy': { type: 'boolean' },
  limit: { type: 'string' },
  format: { type: 'string' },
  'no-color': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

export const HELP = `aitools - search the Awesome AI Tools catalog

Usage: aitools <command> [options]

Commands:
  find <need>         Describe what you need in plain words, e.g. find "free tool to
                      transcribe meetings". Says what it understood and what it could not check
  pick [query]        Interactive fuzzy picker (needs a terminal; otherwise acts like search)
  search <query>      Filter by words; --open-source --category <id> --pricing <p> --limit <n>
  show <id>           Every recorded field for one tool, with install actions if recorded
  install <id>        Recorded run / install / MCP-connect actions (nothing is guessed)
  categories          List categories with tool counts
  alternatives <id>   Other tools in the same category (recorded facts, no scoring)
  compare <id> <id>   Side-by-side recorded fields
  recent              Newest additions (--limit, default 10; --exclude-legacy drops README-import records)
  random              One random record (--category)
  export              Dump records: --format json|ndjson|csv [--category <id>]

Options:
  --json              Machine-readable output (includes a "note" field)
  --file <path>       Read a local catalog.json instead of the network
  --offline           Use the cached catalog only
  --refresh           Ignore cache age and refetch
  --url <url>         Alternate catalog URL (or AITOOLS_CATALOG_URL)
  --no-color          Disable colour (NO_COLOR is also respected)
  -h, --help  -v, --version

${NOTE}
Data: https://docs.aliammari.dev/data/latest/catalog.json (CC0-1.0)`;

export async function run(
  argv,
  { env = process.env, out = (s) => process.stdout.write(`${s}\n`), version = PKG_VERSION } = {},
) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (e) {
    throw new CliError(`${e.message}\nRun aitools --help.`);
  }
  const { values, positionals } = parsed;
  if (values.version) return out(version);
  const [command, ...rest] = positionals;
  if (values.help || !command || command === 'help') return out(HELP);
  const handler = COMMANDS[command];
  if (!handler) throw new CliError(`Unknown command "${command}". Run aitools --help.`);
  const catalog = await loadCatalog(values, env);
  const ctx = {
    json: Boolean(values.json),
    color: !values['no-color'] && !values.json && useColor(env),
  };
  const result = await handler(ctx, catalog, { positionals: rest, values });
  if (result !== null && result !== undefined) out(result);
}
