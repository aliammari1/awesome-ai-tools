#!/usr/bin/env node
// validate.mjs - offline validator for this skill pack. Zero dependencies.
//
// Enforces the Agent Skills specification (https://agentskills.io/specification) and the authoring
// guidance in Anthropic's best-practices doc. It is a stand-in for / complement to the reference
// validator (`skills-ref validate <dir>`), which is also run in CI-style checks when available.
//
// Spec rules: name 1-64 chars, [a-z0-9-], no leading/trailing/double hyphen, equals directory name;
//   description 1-1024 chars, non-empty; compatibility 1-500 chars; only known frontmatter keys;
//   metadata is a string-to-string map; allowed-tools is a string.
// Guidance rules: no XML tags in name/description, no reserved words (anthropic, claude) in name,
//   description is third person ("I"/"you" not used) and says when to use it, body < 500 lines,
//   relative links resolve, references are one level deep, references over 100 lines have a Contents list.
//
// Usage: node skills/validate.mjs [dir ...]   (default: every skill directory beside this file)

import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
]);
const here = dirname(fileURLToPath(import.meta.url));

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return null;
  const data = {};
  let current = null;
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const block = line.match(/^([A-Za-z0-9_-]+):\s*([|>])[-+]?\s*$/);
    if (block) {
      // YAML block scalar: indented lines that follow; ">" folds them into one line.
      const parts = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || !lines[i + 1].trim()))
        parts.push(lines[++i].trim());
      while (parts.length && !parts[parts.length - 1]) parts.pop();
      current = block[1];
      data[current] =
        block[2] === '>' ? parts.join(' ').replace(/\s+/g, ' ').trim() : parts.join('\n');
      continue;
    }
    const nested = line.match(/^\s+([A-Za-z0-9_-]+):\s*(.*)$/);
    if (nested && current && typeof data[current] === 'object') {
      data[current][nested[1]] = unquote(nested[2]);
      continue;
    }
    const top = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!top) throw new Error(`unparseable frontmatter line: ${line}`);
    current = top[1];
    data[current] = top[2] === '' ? {} : unquote(top[2]);
  }
  return { data, body: text.slice(m[0].length) };
}
const unquote = (v) => v.replace(/^(['"])(.*)\1$/, '$2');

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

export async function validateSkill(dir) {
  const errors = [];
  const warnings = [];
  const skillName = basename(dir);
  const file = join(dir, 'SKILL.md');
  if (!(await exists(file))) return { errors: ['SKILL.md is missing'], warnings };
  const text = await readFile(file, 'utf8');
  let fm;
  try {
    fm = parseFrontmatter(text);
  } catch (e) {
    return { errors: [e.message], warnings };
  }
  if (!fm) return { errors: ['frontmatter (--- block) is missing'], warnings };
  const { data, body } = fm;

  for (const k of Object.keys(data))
    if (!ALLOWED.has(k)) errors.push(`unknown frontmatter field "${k}"`);

  const name = data.name;
  if (typeof name !== 'string' || !name) errors.push('name is required');
  else {
    if (name.length > 64) errors.push(`name is ${name.length} chars (max 64)`);
    if (!/^[a-z0-9-]+$/.test(name))
      errors.push('name may contain only lowercase letters, digits and hyphens');
    if (/^-|-$/.test(name)) errors.push('name must not start or end with a hyphen');
    if (/--/.test(name)) errors.push('name must not contain consecutive hyphens');
    if (name !== skillName)
      errors.push(`name "${name}" must equal the directory name "${skillName}"`);
    if (/anthropic|claude/.test(name))
      errors.push('name contains a reserved word (anthropic, claude)');
    if (/<[^>]+>/.test(name)) errors.push('name contains XML tags');
  }

  const d = data.description;
  if (typeof d !== 'string' || !d.trim())
    errors.push('description is required and must be non-empty');
  else {
    if (d.length > 1024) errors.push(`description is ${d.length} chars (max 1024)`);
    if (/<[^>]+>/.test(d)) errors.push('description contains XML tags');
    if (/\b(I can|I will|you can use|you should)\b/i.test(d))
      warnings.push('description should be third person');
    if (!/\b(use when|use it when|when the user|use for)\b/i.test(d))
      warnings.push('description should say when to use the skill ("Use when ...")');
  }

  if (data.compatibility !== undefined) {
    if (typeof data.compatibility !== 'string' || !data.compatibility)
      errors.push('compatibility must be a non-empty string');
    else if (data.compatibility.length > 500)
      errors.push(`compatibility is ${data.compatibility.length} chars (max 500)`);
  }
  if (data.license !== undefined && (typeof data.license !== 'string' || !data.license))
    errors.push('license must be a non-empty string');
  if (data.metadata !== undefined) {
    if (typeof data.metadata !== 'object') errors.push('metadata must be a map');
    else
      for (const [k, v] of Object.entries(data.metadata))
        if (typeof v !== 'string') errors.push(`metadata.${k} must be a string`);
  }
  if (data['allowed-tools'] !== undefined && typeof data['allowed-tools'] !== 'string')
    errors.push('allowed-tools must be a space-separated string');

  const lineCount = (s) => s.replace(/\r?\n$/, '').split(/\r?\n/).length;
  const lines = lineCount(text);
  if (lines > 500) errors.push(`SKILL.md is ${lines} lines (max 500)`);
  else if (lines > 200) warnings.push(`SKILL.md is ${lines} lines (ideal under 200)`);

  // links and one-level-deep references
  const files = (await walk(dir)).filter((f) => f.endsWith('.md'));
  for (const f of files) {
    const src = await readFile(f, 'utf8');
    const rel = relative(dir, f).split(sep).join('/');
    const isRef = rel.startsWith('references/');
    for (const m of src.matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g)) {
      const target = resolve(dirname(f), m[1].split('#')[0]);
      // A link that leaves the skill pack (e.g. ../../README.md) points into a repository
      // checkout, which an installed skill does not have; everything inside the pack must resolve.
      if (relative(dirname(dir), target).startsWith('..')) continue;
      if (!(await exists(target))) errors.push(`${rel}: broken relative link ${m[1]}`);
      else if (
        isRef &&
        /\.md$/.test(target) &&
        relative(dir, target).split(sep).includes('references')
      )
        errors.push(`${rel}: reference links to another reference (keep one level deep): ${m[1]}`);
    }
    if (isRef && lineCount(src) > 100 && !/^##\s+Contents/m.test(src))
      errors.push(`${rel}: over 100 lines without a "## Contents" list`);
    if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src))
      errors.push(`${rel}: contains an emoji`);
  }
  // scripts referenced as scripts/<x> must exist
  for (const m of body.matchAll(/scripts\/([A-Za-z0-9_.-]+\.mjs)/g)) {
    if (
      !(await exists(join(dir, 'scripts', m[1]))) &&
      !(await exists(join(dirname(dir), 'awesome-ai-tools', 'scripts', m[1])))
    )
      errors.push(`SKILL.md mentions scripts/${m[1]} which does not exist`);
  }
  return { errors, warnings, lines, descLen: typeof d === 'string' ? d.length : 0 };
}

async function main() {
  let dirs = process.argv.slice(2).map((d) => resolve(d));
  if (!dirs.length) {
    dirs = [];
    for (const e of await readdir(here, { withFileTypes: true }))
      if (e.isDirectory() && (await exists(join(here, e.name, 'SKILL.md'))))
        dirs.push(join(here, e.name));
    dirs.sort();
  }
  let failed = 0;
  for (const dir of dirs) {
    const r = await validateSkill(dir);
    const label = basename(dir);
    if (r.errors.length) failed++;
    console.log(
      `${r.errors.length ? 'FAIL' : 'ok  '} ${label}${r.lines ? ` (SKILL.md ${r.lines} lines, description ${r.descLen} chars)` : ''}`,
    );
    for (const e of r.errors) console.log(`     error: ${e}`);
    for (const w of r.warnings) console.log(`     warn: ${w}`);
  }
  console.log(`\n${dirs.length - failed}/${dirs.length} skills valid`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
