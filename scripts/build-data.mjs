import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { SCHEMA_MAJOR, buildArtifacts } from './data-export.mjs';

const dataRoot = new URL('../public/data/', import.meta.url);
const check = process.argv.includes('--check');

const asBytes = (content) => (typeof content === 'string' ? Buffer.from(content) : content);

const source = await readCatalog();
const { files, catalog } = buildArtifacts(source);
const version = catalog.dataVersion;

const targets = [
  ...Object.entries(files).map(([name, content]) => [`latest/${name}`, content]),
  ...['catalog', 'tool', 'category', 'taxonomy'].map((name) => [
    `schema/v${SCHEMA_MAJOR}/${name}.schema.json`,
    files[`${name}.schema.json`],
  ]),
];
const stale = [];
for (const [path, content] of targets) {
  const url = new URL(path, dataRoot);
  if (check) {
    let current = null;
    try {
      current = await readFile(url);
    } catch {
      // missing file counts as stale
    }
    if (!current || !current.equals(asBytes(content))) stale.push(path);
  } else {
    await mkdir(new URL('./', url), { recursive: true });
    await writeFile(url, content);
  }
}

if (check) {
  if (stale.length) {
    console.error(`Data artifacts are stale (${stale.length}). Run: bun run generate:data`);
    for (const path of stale) console.error(`  public/data/${path}`);
    process.exit(1);
  }
  console.log(`Data artifacts are up to date (release ${version}).`);
} else {
  console.log(
    `Wrote ${targets.length} files for release ${version} (${source.tools.length} tools).`,
  );
}
