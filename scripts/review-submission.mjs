#!/usr/bin/env node
// Advisory submission review for catalog PRs (ALI-261). Deterministic, offline, data-only.
// Reads catalog JSON from two directory roots (trusted base vs PR head) and prints one markdown report.
// It never executes PR code and never fetches URLs. Reachability is covered by the changed-links CI job.
// CLI: node scripts/review-submission.mjs --base-root <dir> --head-root <dir>
//        [--allowlist file] [--pr-body-file file] [--readme-drift yes|no|unknown] [--md out.md] [--json out.json]
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolSchema, slugSchema } from '../src/lib/catalog-schema.ts';
import { diffCatalogs, renderDiffMarkdown } from './catalog-diff.mjs';
import { findDuplicates, loadAllowlist, normalizeHost } from './find-duplicates.mjs';
import {
  COMMENT_MARKER,
  capMarkdown,
  code,
  compareToolMaps,
  loadToolDir,
  parseArgs,
} from './intake-lib.mjs';

const MARKETING = [
  /\b(best|#1|number one|top[- ]rated|leading|world[- ]class|market[- ]leader|industry[- ]leading)\b/i,
  /\b(revolutionary|game[- ]chang(?:er|ing)|cutting[- ]edge|next[- ]gen(?:eration)?|state[- ]of[- ]the[- ]art|groundbreaking|unparalleled|ultimate|supercharge[sd]?|10x)\b/i,
  /\b(seamless(?:ly)?|effortless(?:ly)?|blazing[- ]fast|lightning[- ]fast|powerful|unlock|empower[s]?)\b/i,
  /\b\d[\d,.]*\s*[kmb+]?\+?\s*(users|customers|downloads|teams|companies)\b/i,
  /\b(trusted by|loved by|used by millions|award[- ]winning)\b/i,
  /!/,
];

const CATEGORY_HINTS = {
  'code-generation-and-development': ['code', 'coding', 'developer', 'ide', 'programming', 'compiler', 'debug', 'sdk'],
  'audio-and-music': ['music', 'audio', 'voice', 'speech', 'podcast', 'sound', 'song', 'transcription'],
  'video-and-media': ['video', 'film', 'clip', 'animation', 'subtitle', 'dubbing'],
  'computer-vision': ['vision', 'image recognition', 'object detection', 'ocr', 'segmentation', 'face'],
  'creativity-and-design': ['design', 'image generation', 'logo', 'illustration', 'art', '3d', 'photo'],
  'ai-agents': ['agent', 'agents', 'autonomous', 'workflow automation', 'orchestration'],
  'ai-search-and-research': ['search', 'research', 'citations', 'literature', 'papers'],
  'data-science-and-analytics': ['data', 'analytics', 'sql', 'dashboard', 'notebook', 'machine learning'],
  'business-and-marketing': ['marketing', 'sales', 'seo', 'crm', 'customer', 'ads'],
  'communication-and-writing': ['writing', 'email', 'grammar', 'translate', 'copywriting', 'summar'],
  'large-language-models': ['llm', 'language model', 'foundation model', 'inference', 'fine-tun'],
  'no-code-low-code-ai': ['no-code', 'low-code', 'app builder', 'drag-and-drop'],
  'research-and-education': ['education', 'learning', 'students', 'teaching', 'tutor', 'course'],
  'ai-safety-and-ethics': ['safety', 'alignment', 'guardrail', 'bias', 'red team', 'moderation'],
  'gaming-and-entertainment': ['game', 'gaming', 'npc', 'character', 'story', 'entertainment', 'roleplay'],
  'getting-started': ['beginner', 'intro', 'guide', 'playground', 'starter', 'tutorial', 'basics'],
  miscellaneous: ['utility', 'misc', 'general-purpose', 'toolset', 'assistant', 'multi-purpose'],
  'natural-language-processing': ['nlp', 'natural language', 'tokeniz', 'sentiment', 'ner', 'text classification', 'embeddings'],
  productivity: ['productivity', 'notes', 'calendar', 'meeting', 'tasks', 'scheduling'],
}; // prettier-ignore

function repoHost(url) {
  const host = normalizeHost(url);
  return host === 'github.com' || host === 'gitlab.com' || host === 'codeberg.org' ? host : null;
}

export function suggestCategory(tool) {
  const text = ` ${tool.name} ${tool.description} `.toLowerCase();
  const scores = Object.entries(CATEGORY_HINTS).map(([category, words]) => [
    category,
    words.filter((word) => new RegExp(`\\b${word.replace(/[-]/g, '[- ]')}`, 'i').test(text)).length,
  ]);
  scores.sort((a, b) => b[1] - a[1]);
  const [best, score] = scores[0];
  return score >= 2 && best !== tool.category ? best : null;
}

export function findMarketing(description) {
  return MARKETING.flatMap((pattern) => {
    const match = String(description).match(pattern);
    return match ? [match[0]] : [];
  });
}

export function detectProtocols(tool) {
  const text = `${tool.name} ${tool.description}`;
  const found = [];
  if (/\bMCP\b|model context protocol/i.test(text)) found.push('MCP');
  if (/\bA2A\b|agent2agent|agent-to-agent/i.test(text)) found.push('A2A');
  if (/\bagent skills?\b|\bSKILL\.md\b/i.test(text)) found.push('Agent Skills');
  return found;
}

export function parseAffiliation(body) {
  if (!body) return { state: 'missing' };
  const clean = body.replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '');
  const match =
    clean.match(/^[ \t]*(?:#+[ \t]*)?affiliation(?: disclosure)?[ \t]*:[ \t]*([^\n]+)/im) ??
    clean.match(/^#+[ \t]+affiliation(?: disclosure)?[ \t]*\n\s*(?!#)([^\n]+)/im);
  const text = match?.[1]?.trim() ?? '';
  if (!text || /^(?:affiliation\s*:|#|_no response_|- \[)/i.test(text)) return { state: 'missing' };
  const selfAffiliated =
    /\b(i am|i'm|i work|we are|we're|founder|co-?founder|creator|maker|employee|my own|our (own )?(product|tool|company))\b/i.test(
      `${text}`,
    );
  return { state: selfAffiliated ? 'affiliated' : 'disclosed', text };
}

/** Review one candidate entry. Returns { errors, warnings, notes, suggestions }. */
export function reviewEntry({ id, tool, duplicates, affiliation, categories = null }) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const suggestions = [];

  const slug = slugSchema.safeParse(id);
  if (!slug.success) errors.push(`File name ${code(id)} is not a lowercase kebab-case slug.`);
  const parsed = toolSchema.safeParse(tool);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 6)) {
      errors.push(
        `Schema: ${code(issue.path.join('.') || '(record)')} ${code(issue.message, 160)}`,
      );
    }
  }

  tool ??= {};
  if (categories && tool.category && !categories.includes(tool.category)) {
    errors.push(`Unknown category ${code(tool.category)}.`);
  }

  for (const finding of duplicates) {
    const text = code(finding.message, 240);
    if (finding.severity === 'duplicate') errors.push(`Duplicate: ${text}`);
    else if (finding.severity === 'warning') warnings.push(`${finding.kind}: ${text}`);
    else notes.push(`${finding.kind}: ${text}`);
  }

  const description = String(tool.description ?? '');
  const marketing = findMarketing(description);
  if (marketing.length) {
    warnings.push(
      `Possible marketing language in description: ${marketing.map((m) => code(m, 30)).join(', ')}. Descriptions should be factual.`,
    );
  }
  if (description && !/[.]$/.test(description.trim()))
    warnings.push('Description should end with a period.');
  if ((description.match(/[.!?](\s|$)/g) ?? []).length > 1)
    warnings.push('Description should be one sentence.');
  if (description.length > 200)
    warnings.push(`Description is ${description.length} characters; keep it under about 200.`);

  const hasEvidenceUrl = Boolean(tool.metadataSourceUrl);
  if ((tool.pricing != null || tool.openSource != null) && !hasEvidenceUrl) {
    warnings.push(
      'Pricing or open-source status is set but `metadataSourceUrl` is empty. Add the official source or set the field to `null`.',
    );
  }
  if (hasEvidenceUrl && !tool.lastChecked)
    notes.push('`metadataSourceUrl` is set without `lastChecked`.');
  if (tool.openSource === true && !repoHost(tool.url) && !repoHost(tool.metadataSourceUrl ?? '')) {
    warnings.push(
      '`openSource: true` but no repository URL is recorded in `url` or `metadataSourceUrl`.',
    );
  }
  if (tool.pricing == null && tool.openSource == null)
    notes.push(
      'Pricing and license are unknown; that is fine and should stay `null` until verified.',
    );

  const protocols = detectProtocols(tool);
  if (protocols.length)
    notes.push(
      `Description mentions ${protocols.join(', ')}. Maintainer: confirm against the official docs before relying on it.`,
    );

  const suggested = tool.category ? suggestCategory(tool) : null;
  if (suggested)
    suggestions.push(
      `Category keywords look closer to ${code(suggested)} than ${code(tool.category)}.`,
    );

  if (affiliation.state === 'missing')
    warnings.push('No affiliation disclosure found in the PR description.');
  else if (affiliation.state === 'affiliated')
    notes.push(
      `Submitter indicates an affiliation with the tool${affiliation.text ? `: ${code(affiliation.text, 100)}` : ''}. Apply extra care to wording and evidence.`,
    );
  else notes.push(`Affiliation disclosure: ${code(affiliation.text || 'provided', 100)}.`);

  return { id, name: tool.name, errors, warnings, notes, suggestions };
}

export function renderReview(reviews, { problems = [], diffMarkdown = '' } = {}) {
  const errors = reviews.reduce((n, r) => n + r.errors.length, 0) + problems.length;
  const warnings = reviews.reduce((n, r) => n + r.warnings.length, 0);
  const lines = [COMMENT_MARKER, '## Submission review (advisory)', ''];
  if (reviews.length === 0 && problems.length === 0) {
    lines.push('No catalog entries were added or changed, so there is nothing to review here.');
  } else {
    lines.push(
      `${reviews.length} entr${reviews.length === 1 ? 'y' : 'ies'} reviewed: **${errors} error${errors === 1 ? '' : 's'}**, **${warnings} warning${warnings === 1 ? '' : 's'}**.`,
    );
    lines.push(
      '',
      'Checks are automated and advisory. The CI validator is the only hard gate; a maintainer always makes the editorial decision.',
    );
  }
  for (const problem of problems.slice(0, 10))
    lines.push('', `- **Error** ${code(problem.id)}: ${code(problem.message, 160)}`);
  for (const review of reviews.slice(0, 25)) {
    lines.push('', `#### ${code(review.id, 60)} ${code(review.name, 60)}`, '');
    for (const text of review.errors) lines.push(`- **Error:** ${text}`);
    for (const text of review.warnings) lines.push(`- **Warning:** ${text}`);
    for (const text of review.notes) lines.push(`- Note: ${text}`);
    if (!review.errors.length && !review.warnings.length) lines.push('- No automated warnings.');
    if (review.suggestions.length) {
      lines.push(
        '',
        '_Heuristic suggestions (non-authoritative, keyword-based, not AI-verified):_',
      );
      for (const text of review.suggestions) lines.push(`- ${text}`);
    }
  }
  if (reviews.length > 25) lines.push('', `_…${reviews.length - 25} more entries not shown._`);
  lines.push(
    '',
    '_URL reachability is checked separately by the "Changed catalog links" job. Nothing here proves an entry is safe, accurate, or worthwhile._',
  );
  if (diffMarkdown) lines.push('', '---', '', diffMarkdown.trim());
  return capMarkdown(lines.join('\n') + '\n');
}

async function listCategories(root) {
  try {
    return (await readdir(path.join(root, 'catalog', 'categories')))
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.slice(0, -5));
  } catch {
    return null;
  }
}

export async function buildReport({
  baseRoot,
  headRoot,
  allowlistFile,
  prBody = '',
  readmeDrift = 'unknown',
}) {
  const [base, head] = await Promise.all([loadToolDir(baseRoot), loadToolDir(headRoot)]);
  const config = await loadAllowlist(allowlistFile);
  const { added, changed } = compareToolMaps(base.tools, head.tools);
  const candidateIds = [...added, ...changed];
  const asEntry = (id) => ({ ...head.tools.get(id), id });
  const candidates = candidateIds.map(asEntry);
  const existing = [...head.tools]
    .filter(([id]) => !candidateIds.includes(id))
    .map(([id, tool]) => ({ ...tool, id }));
  const affiliation = parseAffiliation(prBody);
  const categories = await listCategories(headRoot);
  const reviews = candidates.map((entry) =>
    reviewEntry({
      id: entry.id,
      tool: head.tools.get(entry.id),
      duplicates: findDuplicates({
        candidates: [entry],
        existing: [...existing, ...candidates.filter((c) => c.id !== entry.id)],
        config,
      }),
      affiliation,
      categories,
    }),
  );
  for (const review of reviews) {
    if (added.includes(review.id))
      review.notes.push(
        'If this listing came from an existing issue, link the proposal to preserve its history.',
      );
  }
  const problems = head.problems.filter(
    (p) => !base.problems.some((b) => b.id === p.id && b.message === p.message),
  );
  const diff = diffCatalogs(base.tools, head.tools);
  diff.removed = diff.removed.filter((r) => !head.problems.some((p) => p.id === r.id));
  const diffMarkdown = renderDiffMarkdown(diff, { readmeDrift });
  const markdown = renderReview(reviews, { problems, diffMarkdown });
  const catalogChanged = candidateIds.length > 0 || diff.removed.length > 0 || problems.length > 0;
  return {
    markdown,
    summary: {
      catalogChanged,
      reviewed: reviews.length,
      errors: reviews.reduce((n, r) => n + r.errors.length, 0) + problems.length,
      warnings: reviews.reduce((n, r) => n + r.warnings.length, 0),
    },
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options['base-root'] || !options['head-root']) {
    console.error(
      'Usage: review-submission.mjs --base-root <dir> --head-root <dir> [--allowlist file] [--pr-body-file file] [--readme-drift yes|no|unknown] [--md out.md] [--json out.json]',
    );
    process.exit(2);
  }
  let prBody = '';
  if (options['pr-body-file'])
    prBody = (await readFile(options['pr-body-file'], 'utf8')).slice(0, 20000);
  const { markdown, summary } = await buildReport({
    baseRoot: path.resolve(options['base-root']),
    headRoot: path.resolve(options['head-root']),
    allowlistFile: path.resolve(options.allowlist ?? '.github/duplicate-allowlist.json'),
    prBody,
    readmeDrift: options['readme-drift'],
  });
  if (options.md) await writeFile(options.md, markdown);
  else process.stdout.write(markdown);
  if (options.json) await writeFile(options.json, JSON.stringify(summary));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
