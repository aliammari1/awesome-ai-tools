import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { SCHEMA_MAJOR, buildArtifacts } from './data-export.mjs';

const dataRoot = new URL('../public/data/', import.meta.url);
const check = process.argv.includes('--check');

const asBytes = (content) => (typeof content === 'string' ? Buffer.from(content) : content);

async function readOptionalJson(url) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function releaseVersions() {
  try {
    const entries = await readdir(new URL('releases/', dataRoot), { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && /^\d{4}\.\d{2}\.\d{2}$/.test(e.name))
      .map((e) => e.name)
      .sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

const source = await readCatalog();
const listed = await releaseVersions();
const draft = buildArtifacts(source, null);
const version = draft.catalog.dataVersion;
if (listed.at(-1) > version) {
  throw new Error(
    'Refusing to overwrite a historical release. Check the dates of changed records.',
  );
}
// Diff against the newest snapshot strictly older than this release.
const previousVersion = listed.filter((v) => v < version).at(-1);
const previous = previousVersion
  ? await readOptionalJson(new URL(`releases/${previousVersion}/catalog.json`, dataRoot))
  : null;
const { files } = buildArtifacts(source, previous);

const targets = [
  ...Object.entries(files).map(([name, content]) => [`latest/${name}`, content]),
  ...Object.entries(files).map(([name, content]) => [`releases/${version}/${name}`, content]),
  ...['catalog', 'tool', 'category', 'taxonomy'].map((name) => [
    `schema/v${SCHEMA_MAJOR}/${name}.schema.json`,
    files[`${name}.schema.json`],
  ]),
];
const releases = [...new Set([...listed, version])].sort().reverse();
targets.push([
  'releases.json',
  JSON.stringify(
    {
      schemaVersion: draft.catalog.schemaVersion,
      latest: version,
      license: draft.catalog.license,
      releases: releases.map((v) => ({
        dataVersion: v,
        manifest: `/data/releases/${v}/manifest.json`,
      })),
    },
    null,
    2,
  ) + '\n',
]);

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
