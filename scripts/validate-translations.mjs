// Validates catalog/translations/<locale>/<toolId>.json (docs/translations.md).
//
//   node scripts/validate-translations.mjs             errors fail; stale files are warnings
//   node scripts/validate-translations.mjs --strict    stale files fail too
//   node scripts/validate-translations.mjs --hash <toolId>   print the sourceHash for a tool
import { readdir, readFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { locales, defaultLocale } from '../src/lib/locales.ts';
import { hashDescription, isStale, translationSchema } from '../src/lib/translations-schema.ts';

const root = new URL('../catalog/translations/', import.meta.url);
const strict = process.argv.includes('--strict');
const { tools } = await readCatalog();
const byId = new Map(tools.map((tool) => [tool.id, tool]));

const hashIndex = process.argv.indexOf('--hash');
if (hashIndex !== -1) {
  const tool = byId.get(process.argv[hashIndex + 1] ?? '');
  if (!tool) {
    console.error('Unknown tool id.');
    process.exit(1);
  }
  console.log(hashDescription(tool.description));
  process.exit(0);
}

const errors = [];
const stale = [];
let checked = 0;
let illustrative = 0;
let current = 0;

const localeDirs = await readdir(root, { withFileTypes: true }).catch((error) => {
  if (error?.code === 'ENOENT') return [];
  throw error;
});
for (const dir of localeDirs) {
  if (!dir.isDirectory()) continue;
  const locale = dir.name;
  if (locale === defaultLocale || !locales.includes(locale)) {
    errors.push(
      `${locale}/: not a supported translation locale (${locales.filter((l) => l !== defaultLocale).join(', ')})`,
    );
    continue;
  }
  const names = (await readdir(new URL(`${locale}/`, root))).filter((n) => n.endsWith('.json'));
  for (const name of names.sort()) {
    const where = `${locale}/${name}`;
    const toolId = name.slice(0, -5);
    checked += 1;
    const tool = byId.get(toolId);
    if (!tool) {
      errors.push(`${where}: no listed tool with id "${toolId}"`);
      continue;
    }
    let data;
    try {
      data = translationSchema.parse(
        JSON.parse(await readFile(new URL(`${locale}/${name}`, root), 'utf8')),
      );
    } catch (error) {
      const detail = error.issues
        ? error.issues.map((i) => `${i.path.join('.') || '(file)'}: ${i.message}`).join('; ')
        : error.message;
      errors.push(`${where}: ${detail}`);
      continue;
    }
    if (data.illustrative) illustrative += 1;
    if (isStale(data, tool.description))
      stale.push(`${where}: stale, the English description changed since review`);
    else if (!data.illustrative) current += 1;
  }
}

console.log(
  `Translations: ${checked} file(s); ${current} current, ${illustrative} illustrative, ${stale.length} stale, ${errors.length} invalid.`,
);
for (const line of stale) console.log(`${strict ? 'error' : 'warning'}: ${line}`);
for (const line of errors) console.error(`error: ${line}`);
if (errors.length || (strict && stale.length)) process.exitCode = 1;
