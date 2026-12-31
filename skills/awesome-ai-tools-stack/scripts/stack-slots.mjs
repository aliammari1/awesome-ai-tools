#!/usr/bin/env node
// stack-slots.mjs - for each need in a project goal, list the catalog subcategories ("slots") where
// matching records live, with counts and a short unranked candidate list.
//
// Deterministic and read-only. Slots are ordered by how many records match the need, then by name;
// candidates are alphabetical. Neither order is a quality signal. A need with no match prints
// "no catalog record found" and names no tool.
//
// Usage: node stack-slots.mjs --need "speech to text" --need "video editing" [--open-source true]
//        [--per-need 5] [--any] [--file catalog.json] [--format table|json]

let hub;
try {
  hub = await import('../../awesome-ai-tools/scripts/catalog-query.mjs');
} catch {
  console.error(
    'error: this script needs the hub skill installed next to it (../awesome-ai-tools/scripts/catalog-query.mjs).',
  );
  process.exit(2);
}
const { loadCatalog, select, tokens, checkOptions, subId, subName, show, NOTE, NR } = hub;

const argv = process.argv.slice(2);
const needs = [];
const rest = {};
const flags = new Set(['offline', 'refresh', 'any', 'help']);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) {
    console.error(`error: unexpected argument "${a}"`);
    process.exit(1);
  }
  const k = a.slice(2);
  if (flags.has(k)) rest[k] = true;
  else {
    const v = argv[++i];
    if (v === undefined || v.startsWith('--')) {
      console.error(`error: --${k} needs a value.`);
      process.exit(1);
    }
    if (k === 'need') needs.push(v);
    else rest[k] = v;
  }
}
if (rest.help || !needs.length) {
  console.log(
    'Usage: node stack-slots.mjs --need <text> [--need <text> ...] [--open-source true|false] [--pricing <p>] [--tag <slug>] [--capability <slug>] [--entity-type <type>] [--per-need 5] [--any] [--file catalog.json] [--format table|json]\n' +
      NOTE,
  );
  process.exit(rest.help ? 0 : 1);
}
try {
  const { 'per-need': _perNeed, ...shared } = rest;
  checkOptions(shared, {
    only: [
      'open-source',
      'pricing',
      'tag',
      'capability',
      'entity-type',
      'any',
      'file',
      'url',
      'offline',
      'refresh',
      'cache-dir',
      'format',
    ],
    values: { format: ['table', 'json'] },
  });
} catch (err) {
  console.error(`error: ${err.message}`);
  process.exit(1);
}
const empty = needs.filter((n) => !tokens(n).length);
if (empty.length) {
  console.error(
    `error: --need ${empty.map((n) => `"${n}"`).join(', ')} has no searchable words (only stop words or punctuation). Describe the need in other words.`,
  );
  process.exit(1);
}
const perNeed = rest['per-need'] === undefined ? 5 : Number(rest['per-need']);
if (!Number.isFinite(perNeed) || !Number.isInteger(perNeed) || perNeed <= 0) {
  console.error(`error: invalid --per-need "${rest['per-need']}". Expected a positive integer.`);
  process.exit(1);
}

const { payload, tools, source, warnings } = await loadCatalog(rest);
for (const w of warnings) console.error(`warning: ${w}`);

const result = needs.map((need) => {
  const sel = select(tools, {
    q: need,
    any: rest.any,
    'open-source': rest['open-source'],
    pricing: rest.pricing,
    tag: rest.tag,
    capability: rest.capability,
    'entity-type': rest['entity-type'],
  });
  // Words alone, without the filters: tells "the catalog has nothing" apart from "the filters removed it".
  const wordMatches = select(tools, { q: need, any: rest.any }).rows.length;
  const slots = {};
  for (const t of sel.rows) {
    const key = subId(t) ?? '(subcategory not recorded)';
    (slots[key] ||= { id: key, name: subName(t) ?? NR, count: 0 }).count++;
  }
  const slotList = Object.values(slots).sort(
    (a, b) => b.count - a.count || a.id.localeCompare(b.id),
  );
  const alpha = [...sel.rows].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
  return {
    need,
    wordMatches,
    matched: sel.rows.length,
    dropped: sel.dropped,
    slots: slotList,
    candidates: alpha.slice(0, perNeed).map((t) => ({
      id: t.id,
      name: t.name,
      url: t.url,
      subcategory: subId(t),
      pricing: t.pricing ?? null,
      openSource: t.openSource ?? null,
      status: t.status ?? null,
    })),
  };
});

if (rest.format === 'json') {
  console.log(
    JSON.stringify(
      {
        note: NOTE,
        source,
        dataVersion: payload.dataVersion ?? payload.updatedAt ?? null,
        needs: result,
      },
      null,
      2,
    ),
  );
} else {
  for (const r of result) {
    console.log(`## ${r.need}`);
    if (!r.wordMatches) {
      console.log(
        'no catalog record found. The catalog does not list one for these words; that is not proof none exists. Try --any or other words.',
      );
    } else if (!r.matched) {
      console.log(
        `no candidates meet the filters. ${r.wordMatches} record(s) match the words, but none passes the filters given.`,
      );
    } else {
      console.log(
        `${r.matched} matching record(s). Slots (subcategory: matches; ordered by match count, not quality): ` +
          r.slots.map((s) => `${s.id}: ${s.count}`).join('; '),
      );
      console.log(
        `Candidates (first ${Math.min(perNeed, r.matched)} alphabetically; ${r.matched > perNeed ? `${r.matched - perNeed} more not shown, not worse or better` : 'all shown'}):`,
      );
      for (const c of r.candidates) {
        console.log(
          `- [${c.name}](${c.url}) | pricing ${show(c.pricing)} | open source ${show(c.openSource)} | status ${show(c.status)}`,
        );
      }
    }
    for (const [k, n] of Object.entries(r.dropped))
      console.log(
        `- ${n} record(s) with ${k} not recorded were left out of the filter (unknown, not "no").`,
      );
    console.log('');
  }
  console.log(
    `Source: ${source}${(payload.dataVersion ?? payload.updatedAt) ? ` (dataVersion ${payload.dataVersion ?? payload.updatedAt})` : ''}.`,
  );
  console.log(NOTE);
}
