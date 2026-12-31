#!/usr/bin/env node
// Turns a validated "Suggest a new tool" Issue Form body into a catalog record (ALI-260).
// The issue body is UNTRUSTED text. It is only parsed as data, never executed or interpolated into a shell.
// CLI: node scripts/issue-to-record.mjs --body-file f --issue N [--author login --author-id id] [--root .] [--write] [--report out.md] [--pr-body out.md]
// With --write and a valid submission the record is written to catalog/tools/<slug>.json (README regeneration is a separate step).
// If $GITHUB_OUTPUT is set, safe scalar outputs (valid, slug, title, coauthor) are appended to it.
import { appendFileSync } from 'node:fs';
import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolSchema } from '../src/lib/catalog-schema.ts';
import { findDuplicates, loadAllowlist } from './find-duplicates.mjs';
import { code, loadToolDir, parseArgs } from './intake-lib.mjs';

/** Issue Form label -> field key. A test keeps this in sync with .github/ISSUE_TEMPLATE/tool_addition.yml. */
export const FORM_LABELS = {
  'Tool name': 'name',
  'Official URL': 'url',
  Category: 'category',
  'Capabilities (optional)': 'tags',
  'One-sentence description': 'description',
  'Why this is a distinct product': 'distinct',
  'Pricing model (optional)': 'pricing',
  'Open source (optional)': 'openSource',
  'Source repository URL (optional)': 'repositoryUrl',
  'Pricing or license evidence URL (optional)': 'metadataSourceUrl',
  'Evidence last checked (optional)': 'lastChecked',
  'Affiliation disclosure': 'affiliation',
  'Affiliation details (optional)': 'affiliationDetails',
  'Quality checklist': 'checklist',
};

// The Quality checklist options, word for word as in the issue form (the sync test checks this).
export const checklistLabels = [
  'The tool is publicly reachable and not behind a private waitlist.',
  'The project appears actively maintained.',
  'I searched `catalog/tools/` and this URL and name are not already listed.',
  'The links contain no tracking or affiliate parameters.',
  'I understand that listing is editorial, not guaranteed, and carries no payment or ranking.',
];
const EMPTY = /^(_no response_|none|n\/a|unknown \/ unsure)?$/i;

export function parseIssueBody(body) {
  const fields = {};
  const parts = String(body)
    .replace(/\r\n/g, '\n')
    .split(/^### +/m)
    .slice(1);
  for (const part of parts) {
    const newline = part.indexOf('\n');
    const label = (newline === -1 ? part : part.slice(0, newline)).trim();
    const value = (newline === -1 ? '' : part.slice(newline + 1)).trim();
    // Legacy forms used title case and a different rationale heading. Never infer affiliation.
    const heading = Object.keys(FORM_LABELS).find((h) => h.toLowerCase() === label.toLowerCase());
    const legacy = new Map([
      ['Why this tool belongs', 'distinct'],
      ['Is it Open Source? (Optional)', 'openSource'],
      ['What is your relationship to the tool?', 'affiliation'],
    ]);
    const key = legacy.get(label) ?? (heading && FORM_LABELS[heading]);
    if (key && Object.hasOwn(fields, key)) fields.duplicateHeading = true;
    else if (key) fields[key] = value;
  }
  return fields;
}

export function toSlug(name) {
  return String(name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

const oneLine = (value) => (value ?? '').replace(/\s+/g, ' ').trim();
const optional = (value) => (EMPTY.test(oneLine(value)) ? null : oneLine(value));

/**
 * Build a catalog record from parsed issue fields.
 * Returns { ok, slug, record, errors, warnings, affiliation }.
 */
export function buildRecord(
  fields,
  {
    issue,
    existing = [],
    categories = null,
    config,
    today = new Date().toISOString().slice(0, 10),
  } = {},
) {
  const errors = [];
  const warnings = [];
  if (fields.duplicateHeading) errors.push('Duplicate form heading.');
  const name = optional(fields.name) ?? '';
  let description = oneLine(fields.description);
  if (description && !/[.!?]$/.test(description)) description += '.';
  const slug = toSlug(name);
  if (!slug) errors.push('Could not derive a valid slug from the tool name.');

  const pricingRaw = optional(fields.pricing);
  const ossRaw = optional(fields.openSource);
  const repositoryUrl = optional(fields.repositoryUrl);
  const openSource = ossRaw?.startsWith('Yes') ? true : ossRaw?.startsWith('No') ? false : null;
  const metadataSourceUrl =
    optional(fields.metadataSourceUrl) ?? (openSource === true ? repositoryUrl : null);
  const tags = (optional(fields.tags) ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  const affiliationAnswer = oneLine(fields.affiliation);
  const provenanceAffiliation = /^No affiliation/i.test(affiliationAnswer)
    ? 'independent'
    : /^I work on/i.test(affiliationAnswer)
      ? 'vendor'
      : 'unknown';

  const record = {
    schemaVersion: 2,
    name,
    url: oneLine(fields.url),
    description,
    category: oneLine(fields.category),
    subcategory: null,
    order: 9999,
    openSource,
    pricing: pricingRaw,
    tags,
    lastChecked: optional(fields.lastChecked),
    metadataSourceUrl,
    status: 'listed',
    source: { kind: 'community', addedAt: today },
    // Dual write: v2 provenance next to the v1 source marker. Never implies verification.
    provenance: {
      origin: 'community-submission',
      addedAt: today,
      affiliation: provenanceAffiliation,
      ...(issue
        ? { submissionUrl: `https://github.com/aliammari1/awesome-ai-tools/issues/${issue}` }
        : {}),
    },
  };

  const parsed = toolSchema.safeParse(record);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 8)) {
      errors.push(`${issue.path.join('.') || 'record'}: ${issue.message}`);
    }
  }
  if (!fields.distinct || EMPTY.test(oneLine(fields.distinct)))
    errors.push('Missing explanation of why this is a distinct product.');
  const checked = new Set(
    (fields.checklist ?? '').split('\n').map((line) => line.trim().match(/^- \[x\] (.+)$/i)?.[1]),
  );
  if (
    !checklistLabels.every((label) => checked.has(label)) ||
    /\[ \]/.test(fields.checklist ?? '')
  ) {
    errors.push('Every item in the quality checklist must be ticked.');
  }
  const affiliation = oneLine(fields.affiliation);
  if (!optional(affiliation)) errors.push('Missing affiliation disclosure.');
  else if (!/^No affiliation/i.test(affiliation) && !optional(fields.affiliationDetails)) {
    errors.push('Affiliation details are required when you disclose a relationship.');
  }
  if (categories && record.category && !categories.includes(record.category)) {
    errors.push(`Unknown category ${record.category}.`);
  }
  if (
    (pricingRaw && !optional(fields.metadataSourceUrl)) ||
    (openSource !== null && !metadataSourceUrl)
  )
    errors.push('Include an official evidence URL for pricing or license claims.');
  if (record.metadataSourceUrl && !record.lastChecked)
    warnings.push('Evidence URL given without a last-checked date.');

  if (slug && existing.some((entry) => entry.id === slug)) {
    errors.push(`A catalog file named ${slug}.json already exists.`);
  }
  const duplicates = slug
    ? findDuplicates({ candidates: [{ id: slug, ...record }], existing, config })
    : [];
  for (const finding of duplicates) {
    if (finding.severity === 'duplicate') errors.push(finding.message);
    else if (finding.severity === 'warning') warnings.push(`${finding.kind}: ${finding.message}`);
  }

  return {
    ok: errors.length === 0,
    slug,
    record: parsed.success ? parsed.data : record,
    errors,
    warnings,
    affiliation: { choice: affiliation, details: optional(fields.affiliationDetails) },
    distinct: oneLine(fields.distinct),
    repositoryUrl,
  };
}

export const VALIDATION_MARKER = '<!-- awesome-ai-tools:issue-validation -->';

export function renderReport(result) {
  const lines = [VALIDATION_MARKER, '## Submission check (automated)', ''];
  if (result.ok) {
    lines.push(
      'This submission passes the automated checks. A maintainer can now generate a draft pull request from it.',
    );
  } else {
    lines.push('Please edit the issue to fix the following, then this check reruns automatically.');
    lines.push('', ...result.errors.map((error) => `- **Error:** ${code(error, 240)}`));
  }
  if (result.warnings.length)
    lines.push('', ...result.warnings.map((warning) => `- Warning: ${code(warning, 240)}`));
  lines.push(
    '',
    '_Automated and advisory. A maintainer reviews every entry; nothing is merged automatically._',
  );
  return lines.join('\n') + '\n';
}

export function renderPrBody(result, { issue, author }) {
  const r = result.record;
  const lines = [
    `Generated from #${issue} by the intake workflow. **Draft: needs maintainer review. Never auto-merged.**`,
    '',
    `Submitted by @${author} (credited via Co-authored-by).`,
    '',
    '## Entry',
    '',
    `- Name: ${code(r.name)}`,
    `- URL: ${code(r.url, 200)}`,
    `- Category: ${code(r.category)}`,
    `- Pricing: ${code(r.pricing)}; open source: ${code(r.openSource)}`,
    `- Evidence URL: ${code(r.metadataSourceUrl, 200)}`,
    `- Source repository: ${code(result.repositoryUrl, 200)}`,
    '',
    '## Affiliation disclosure',
    '',
    `${code(result.affiliation.choice, 200)}${result.affiliation.details ? ` Details: ${code(result.affiliation.details, 300)}` : ''}`,
    '',
    '## Why distinct (submitter)',
    '',
    code(result.distinct, 600),
    '',
    `Closes #${issue}`,
  ];
  return lines.join('\n') + '\n';
}

function setOutputs(values) {
  if (!process.env.GITHUB_OUTPUT) return;
  const text = Object.entries(values)
    .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]/g, ' ')}`)
    .join('\n');
  appendFileSync(process.env.GITHUB_OUTPUT, `${text}\n`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options['body-file'] || !options.issue) {
    console.error(
      'Usage: issue-to-record.mjs --body-file <file> --issue <number> [--author login --author-id id] [--root dir] [--write] [--report file] [--pr-body file]',
    );
    process.exit(2);
  }
  const issue = Number(options.issue);
  const authorId = Number.parseInt(options['author-id'] ?? '0', 10);
  const author = String(options.author ?? 'unknown');
  if (!Number.isSafeInteger(issue) || issue < 1)
    throw new Error('--issue must be a positive integer');
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(author))
    throw new Error('--author is not a valid GitHub login');
  const root = path.resolve(options.root ?? '.');
  const body = (await readFile(options['body-file'], 'utf8')).slice(0, 65536);
  const { tools } = await loadToolDir(root);
  const existing = [...tools].map(([id, tool]) => ({ ...tool, id }));
  const config = await loadAllowlist(path.join(root, '.github/duplicate-allowlist.json'));
  const categories = (await readdir(path.join(root, 'catalog', 'categories')))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5));
  const result = buildRecord(parseIssueBody(body), { issue, existing, categories, config });
  if (options.report) await writeFile(options.report, renderReport(result));
  if (result.ok && options['pr-body'])
    await writeFile(options['pr-body'], renderPrBody(result, { issue, author }));
  if (result.ok && options.write) {
    const file = path.join(root, 'catalog', 'tools', `${result.slug}.json`);
    try {
      await access(file);
      throw new Error(`${file} already exists`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await writeFile(file, `${JSON.stringify(result.record, null, 2)}\n`, { flag: 'wx' });
  }
  setOutputs({
    valid: result.ok,
    slug: result.ok ? result.slug : '',
    title: result.ok ? `Add ${result.record.name} (#${issue})` : '',
    coauthor:
      result.ok && authorId > 0 ? `${author} <${authorId}+${author}@users.noreply.github.com>` : '',
  });
  console.log(
    JSON.stringify(
      { ok: result.ok, slug: result.slug, errors: result.errors, warnings: result.warnings },
      null,
      2,
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
