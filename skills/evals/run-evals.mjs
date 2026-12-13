#!/usr/bin/env node
// run-evals.mjs - automated validator for skills/evals/*.json specs and deterministic script checks.
// Zero dependencies. Exits 0 when all spec validations and deterministic script checks pass.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evalsDir = path.dirname(fileURLToPath(import.meta.url));
const skillsRoot = path.resolve(evalsDir, '..');

const DEFAULT_FIXTURE = {
  dataVersion: 'eval-fixture-1',
  categories: [
    { id: 'audio', name: 'Audio & Speech', description: 'Speech and audio tools' },
    { id: 'coding', name: 'Coding', description: 'Coding assistants and agents' },
  ],
  tools: [
    {
      id: 'whisper-local',
      name: 'Whisper Local',
      url: 'https://whisper.example.com/',
      description: 'Open-source speech recognition engine.',
      category: 'audio',
      categoryName: 'Audio & Speech',
      subcategory: { id: 'speech-to-text', name: 'Speech to Text' },
      pricing: null,
      openSource: true,
      tags: ['local'],
      status: 'listed',
      lastChecked: null,
      metadataSourceUrl: null,
      entityType: 'model',
      capabilities: ['speech-to-text'],
      openness: { kind: 'open-source', license: 'MIT', selfHostable: true },
      deployment: { local: true, selfHosted: true },
      pricingDetail: null,
      lifecycle: { status: 'active' },
      privacy: null,
      modelCompatibility: { localModels: true },
      verification: null,
      provenance: { origin: 'legacy-readme-import', importedAt: '2026-01-01' },
    },
    {
      id: 'cloud-scribe',
      name: 'Cloud Scribe',
      url: 'https://cloudscribe.example.com/',
      description: 'Hosted speech recognition API.',
      category: 'audio',
      categoryName: 'Audio & Speech',
      subcategory: { id: 'speech-to-text', name: 'Speech to Text' },
      pricing: 'paid',
      openSource: false,
      tags: ['api'],
      status: 'listed',
      lastChecked: '2026-04-01',
      metadataSourceUrl: 'https://cloudscribe.example.com/pricing',
      entityType: 'product',
      capabilities: ['speech-to-text'],
      openness: { kind: 'proprietary', selfHostable: false },
      deployment: { cloud: true, selfHosted: false },
      pricingDetail: { models: ['usage-based'], freeTier: false },
      lifecycle: { status: 'active' },
      privacy: {
        policyUrl: 'https://cloudscribe.example.com/privacy',
        claims: [
          {
            kind: 'zero-data-retention',
            value: 'yes',
            statement: 'Zero data retention on enterprise plans.',
            sourceUrl: 'https://cloudscribe.example.com/privacy',
            retrievedAt: '2026-04-01',
            checkedBy: 'eval',
          },
        ],
      },
      modelCompatibility: { byok: false },
      verification: {
        sourceUrl: 'https://cloudscribe.example.com/pricing',
        retrievedAt: '2026-04-01',
        checkedBy: 'eval',
      },
      provenance: { origin: 'community-submission', addedAt: '2026-04-01' },
    },
    {
      id: 'code-agent',
      name: 'Code Agent',
      url: 'https://codeagent.example.com/',
      description: 'Terminal coding assistant.',
      category: 'coding',
      categoryName: 'Coding',
      subcategory: { id: 'coding-assistants', name: 'AI Coding Assistants' },
      pricing: 'free',
      openSource: null,
      tags: ['cli'],
      status: 'listed',
      lastChecked: null,
      metadataSourceUrl: null,
      entityType: 'agent',
      capabilities: ['code-generation'],
      provenance: { origin: 'community-submission', addedAt: '2026-04-05' },
    },
  ],
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Validate all skills/evals/*.json specification files. */
export function validateEvalSpecs(dir = evalsDir) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const errors = [];
  const seenIds = new Set();
  let evalCount = 0;

  if (!files.length) errors.push(`no eval spec JSON files found in ${dir}`);

  for (const file of files) {
    const full = path.join(dir, file);
    let spec;
    try {
      spec = JSON.parse(readFileSync(full, 'utf8'));
    } catch (err) {
      errors.push(`${file}: invalid JSON (${err.message})`);
      continue;
    }
    if (!isObject(spec)) {
      errors.push(`${file}: top level must be a JSON object`);
      continue;
    }
    if (!Array.isArray(spec.skills) || !spec.skills.length) {
      errors.push(`${file}: "skills" must be a non-empty array`);
    } else {
      for (const s of spec.skills) {
        if (typeof s !== 'string' || !s.trim()) {
          errors.push(`${file}: skill entry must be a non-empty string`);
        } else if (!existsSync(path.join(skillsRoot, s, 'SKILL.md'))) {
          errors.push(`${file}: referenced skill "${s}" has no SKILL.md`);
        }
      }
    }
    if (typeof spec.dataVersion !== 'string' || !spec.dataVersion.trim()) {
      errors.push(`${file}: "dataVersion" must be a non-empty string`);
    }
    if (!Array.isArray(spec.evals) || !spec.evals.length) {
      errors.push(`${file}: "evals" must be a non-empty array`);
      continue;
    }
    for (const ev of spec.evals) {
      evalCount++;
      if (!isObject(ev)) {
        errors.push(`${file}: each eval must be a JSON object`);
        continue;
      }
      if (typeof ev.id !== 'string' || !ev.id.trim()) {
        errors.push(`${file}: eval missing non-empty "id"`);
      } else if (seenIds.has(ev.id)) {
        errors.push(`${file}: duplicate eval id "${ev.id}"`);
      } else {
        seenIds.add(ev.id);
      }
      if (typeof ev.prompt !== 'string' || !ev.prompt.trim()) {
        errors.push(`${file} (${ev.id ?? '?'}): missing non-empty "prompt"`);
      }
      if (
        !Array.isArray(ev.expected_behaviors) ||
        !ev.expected_behaviors.length ||
        !ev.expected_behaviors.every((b) => typeof b === 'string' && b.trim())
      ) {
        errors.push(
          `${file} (${ev.id ?? '?'}): "expected_behaviors" must be a non-empty string array`,
        );
      }
      if (
        !Array.isArray(ev.failure_conditions) ||
        !ev.failure_conditions.length ||
        !ev.failure_conditions.every((c) => typeof c === 'string' && c.trim())
      ) {
        errors.push(
          `${file} (${ev.id ?? '?'}): "failure_conditions" must be a non-empty string array`,
        );
      }
    }
  }
  return { files: files.length, evalCount, errors };
}

function runNode(scriptRelPath, args) {
  const script = path.join(skillsRoot, scriptRelPath);
  try {
    const stdout = execFileSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
    };
  }
}

/** Run deterministic checks against all skill helper scripts using a catalog fixture. */
export function runScriptChecks(fixturePath) {
  let tempDir = null;
  let file = fixturePath;
  if (!file) {
    tempDir = mkdtempSync(path.join(tmpdir(), 'skills-evals-'));
    file = path.join(tempDir, 'catalog.json');
    writeFileSync(file, JSON.stringify(DEFAULT_FIXTURE));
  }

  const results = [];
  const check = (name, fn) => {
    try {
      fn();
      results.push({ name, ok: true });
    } catch (err) {
      results.push({ name, ok: false, error: err.message });
    }
  };
  const assert = (cond, msg) => {
    if (!cond) throw new Error(msg);
  };

  try {
    check('catalog-query: search reports unranked note and nulls as not recorded', () => {
      const r = runNode('awesome-ai-tools/scripts/catalog-query.mjs', [
        '--file',
        file,
        '--q',
        'speech',
      ]);
      assert(r.status === 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
      assert(
        r.stdout.includes('Catalog records, not endorsements; results are unranked.'),
        'missing unranked note',
      );
      assert(r.stdout.includes('not recorded'), 'null pricing should print as not recorded');
    });

    check('catalog-query: open-source filter reports dropped unknown records', () => {
      const r = runNode('awesome-ai-tools/scripts/catalog-query.mjs', [
        '--file',
        file,
        '--open-source',
        'true',
        '--format',
        'json',
      ]);
      assert(r.status === 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
      const data = JSON.parse(r.stdout);
      assert(
        data.results.every((t) => t.openSource === true),
        'non-open-source tool leaked',
      );
      assert(
        data.notes.some((n) => /openSource not recorded/.test(n)),
        'missing dropped-unknown note',
      );
    });

    check('compare: outputs Differs column and flags missing tools with exit code 3', () => {
      const r = runNode('awesome-ai-tools-compare/scripts/compare.mjs', [
        'whisper-local',
        'cloud-scribe',
        '--file',
        file,
      ]);
      assert(r.status === 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
      assert(r.stdout.includes('| Differs |'), 'missing Differs column');
      assert(
        r.stdout.includes('Catalog records, not endorsements; results are unranked.'),
        'missing note',
      );

      const missing = runNode('awesome-ai-tools-compare/scripts/compare.mjs', [
        'whisper-local',
        'acme-nonexistent',
        '--file',
        file,
      ]);
      assert(missing.status === 3, `expected exit 3 for missing tool, got ${missing.status}`);
      assert(missing.stdout.includes('Not in the catalog'), 'missing not-in-catalog note');
    });

    check('stack-slots: groups needs, supports v2 filters, reports unmatched needs', () => {
      const r = runNode('awesome-ai-tools-stack/scripts/stack-slots.mjs', [
        '--file',
        file,
        '--need',
        'coding',
        '--need',
        'vector database',
        '--entity-type',
        'agent',
        '--format',
        'json',
      ]);
      assert(r.status === 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
      const data = JSON.parse(r.stdout);
      assert(
        data.needs[0].matched === 1,
        `expected 1 match for coding agent, got ${data.needs[0].matched}`,
      );
      assert(
        data.needs[1].matched === 0,
        `expected 0 matches for vector database, got ${data.needs[1].matched}`,
      );
    });

    check('verify-checklist: includes v2/v2.1 verifiable fields', () => {
      const r = runNode('awesome-ai-tools-verify/scripts/verify-checklist.mjs', [
        'cloud-scribe',
        '--file',
        file,
        '--format',
        'json',
      ]);
      assert(r.status === 0, `expected exit 0, got ${r.status}: ${r.stderr}`);
      const data = JSON.parse(r.stdout);
      const fieldNames = data.fields.map((f) => f.field);
      for (const expected of [
        'Openness (openness)',
        'Deployment (deployment)',
        'Pricing detail (pricingDetail)',
        'Lifecycle (lifecycle)',
        'Privacy (privacy)',
        'Model compatibility (modelCompatibility)',
        'Verification (verification)',
      ]) {
        assert(fieldNames.includes(expected), `missing field "${expected}"`);
      }
    });
  } finally {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  }

  return results;
}

export function runAllEvals(opts = {}) {
  const specs = validateEvalSpecs(opts.evalsDir);
  const checks = runScriptChecks(opts.fixturePath);
  const failedChecks = checks.filter((c) => !c.ok);
  return {
    ok: specs.errors.length === 0 && failedChecks.length === 0,
    specs,
    checks,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const fileIdx = process.argv.indexOf('--file');
  const fixturePath = fileIdx >= 0 ? process.argv[fileIdx + 1] : undefined;
  if (fileIdx >= 0 && (!fixturePath || fixturePath.startsWith('--') || !existsSync(fixturePath))) {
    console.error(`--file needs an existing catalog JSON path (got ${fixturePath ?? 'nothing'})`);
    process.exit(2);
  }
  const report = runAllEvals({ fixturePath });
  console.log(
    `Specs: ${report.specs.files} file(s), ${report.specs.evalCount} eval(s), ${report.specs.errors.length} error(s)`,
  );
  for (const e of report.specs.errors) console.error(`  spec error: ${e}`);
  for (const c of report.checks) {
    console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.error ? ` — ${c.error}` : ''}`);
  }
  process.exit(report.ok ? 0 : 1);
}
