#!/usr/bin/env node
// Duplicate product / domain / vendor-feature-splitting detection (ALI-262).
// Pure functions are exported for scripts/review-submission.mjs and tests.
// CLI: node scripts/find-duplicates.mjs --name "X" --url https://x.com [--root .] [--all]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadToolDir, parseArgs } from './intake-lib.mjs';

const MULTI_PART_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'com.au', 'co.jp', 'co.in', 'com.br', 'co.nz', 'com.cn', 'co.kr',
]); // prettier-ignore
const NAME_NOISE = new Set(['ai', 'app', 'io', 'inc', 'labs', 'the', 'studio', 'hq', 'platform']);
const FEATURE_WORDS = new Set([
  'chat', 'chatbot', 'assistant', 'copilot', 'agent', 'agents', 'api', 'plugin', 'extension',
  'search', 'image', 'images', 'video', 'voice', 'audio', 'code', 'writer', 'translate',
  'translator', 'summarizer', 'generator', 'vision', 'sdk', 'cli', 'mobile', 'desktop', 'pro',
  'studio', 'playground', 'workspace', 'docs', 'enterprise', 'free',
]); // prettier-ignore

export const DEFAULT_CONFIG = {
  sharedHosts: [],
  vendorAliases: {},
  allowedDomains: [],
  allowedPairs: [],
};

export async function loadAllowlist(file) {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(await readFile(file, 'utf8')) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/** Lowercase host without "www." / trailing dot, or null when the URL is unparsable. */
export function normalizeHost(value) {
  try {
    return new URL(value).hostname
      .toLowerCase()
      .replace(/\.$/, '')
      .replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Registrable domain (eTLD+1, with a small multi-part-suffix list). */
export function registrableDomain(host) {
  if (!host) return null;
  const labels = host.split('.');
  if (labels.length <= 2) return host;
  const lastTwo = labels.slice(-2).join('.');
  return MULTI_PART_SUFFIXES.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo;
}

/** Canonical form for exact-URL comparison: host + path, no scheme/query/hash/trailing slash. */
export function normalizeUrl(value) {
  try {
    const url = new URL(value);
    const pathname = url.pathname.replace(/\/+$/, '').replace(/\/index\.(html?|php)$/i, '');
    return `${normalizeHost(value)}${pathname.toLowerCase()}`;
  } catch {
    return null;
  }
}

/** Lowercase, diacritics and punctuation removed, noise words dropped ("Foo.io" == "foo"). */
export function nameTokens(name) {
  return String(name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.(ai|io|com|app|dev)\b/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((token) => token && !NAME_NOISE.has(token));
}

export function normalizeName(name) {
  return nameTokens(name).join('');
}

function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.slice(i) === long.slice(i + 1);
}

function firstSegment(value) {
  try {
    return new URL(value).pathname.split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
  } catch {
    return '';
  }
}

function vendorOf(domain, aliases) {
  for (const [vendor, domains] of Object.entries(aliases)) {
    if (domains.some((d) => domain === d || domain?.endsWith(`.${d}`))) return vendor;
  }
  return null;
}

/**
 * Compare `candidates` (added or changed entries) against `existing` entries and each other.
 * Entries are { id, name, url, ... }. Returns findings sorted by severity:
 * { severity: 'duplicate'|'warning'|'info', kind, candidate, other, message }.
 */
export function findDuplicates({ candidates, existing, config = DEFAULT_CONFIG }) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const shared = new Set(cfg.sharedHosts);
  const allowedDomains = new Set(cfg.allowedDomains);
  const allowedPairs = new Set(cfg.allowedPairs.map((pair) => [...pair].sort().join('|')));
  const findings = [];
  const seen = new Set();

  const add = (severity, kind, a, b, message) => {
    const key = `${kind}|${[a.id, b.id].sort().join('|')}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ severity, kind, candidate: a.id, other: b.id, message });
  };

  const info = (entry) => {
    const host = normalizeHost(entry.url);
    const domain = registrableDomain(host);
    return {
      entry,
      host,
      domain,
      isShared: shared.has(host) || shared.has(domain),
      urlKey: normalizeUrl(entry.url),
      tokens: nameTokens(entry.name),
      nameKey: normalizeName(entry.name),
      vendor: vendorOf(domain, cfg.vendorAliases),
    };
  };

  const candidateInfos = candidates.map(info);
  const existingInfos = existing.map(info);
  const existingByDomain = new Map();
  for (const other of existingInfos) {
    if (!other.domain || other.isShared) continue;
    existingByDomain.set(other.domain, [...(existingByDomain.get(other.domain) ?? []), other]);
  }

  const compare = (a, b) => {
    if (a.entry.id === b.entry.id) return;
    if (allowedPairs.has([a.entry.id, b.entry.id].sort().join('|'))) return;
    const { entry: x } = a;
    const { entry: y } = b;

    if (a.urlKey && a.urlKey === b.urlKey) {
      add('duplicate', 'duplicate-url', x, y, `Same destination URL as \`${y.id}\`.`);
      return;
    }
    if (a.nameKey && a.nameKey === b.nameKey) {
      add('warning', 'duplicate-name', x, y, `Name normalizes to the same value as \`${y.id}\`.`);
    } else if (
      a.nameKey.length >= 5 &&
      b.nameKey.length >= 5 &&
      editDistanceAtMostOne(a.nameKey, b.nameKey)
    ) {
      add('warning', 'similar-name', x, y, `Name is almost identical to \`${y.id}\`.`);
    }

    if (a.domain && a.domain === b.domain && !allowedDomains.has(a.domain)) {
      if (a.isShared) {
        const sameOwner = firstSegment(x.url) && firstSegment(x.url) === firstSegment(y.url);
        if (sameOwner && a.host === b.host) {
          add('info', 'same-owner', x, y, `Same publisher path on shared host \`${a.host}\`.`);
        }
      } else {
        const prefix =
          a.tokens.length > 0 &&
          b.tokens.length > 0 &&
          (b.tokens.every((t, i) => a.tokens[i] === t) ||
            a.tokens.every((t, i) => b.tokens[i] === t));
        const featureLike =
          a.tokens.some((t) => FEATURE_WORDS.has(t)) || b.tokens.some((t) => FEATURE_WORDS.has(t));
        if (prefix || (featureLike && a.host === b.host && a.tokens[0] === b.tokens[0])) {
          add(
            'warning',
            'capability-vs-product',
            x,
            y,
            `Shares \`${a.domain}\` and looks like a feature or variant of \`${y.id}\`. List one product per entry; features belong in its description or tags.`,
          );
        } else {
          add('warning', 'same-domain', x, y, `Same product domain \`${a.domain}\`.`);
        }
      }
    } else if (a.vendor && a.vendor === b.vendor && a.domain !== b.domain) {
      add('info', 'vendor-alias', x, y, `Same vendor "${a.vendor}" under another domain.`); // prettier-ignore
    }
  };

  for (const candidate of candidateInfos) {
    for (const other of existingInfos) compare(candidate, other);
  }
  for (let i = 0; i < candidateInfos.length; i++) {
    for (let j = i + 1; j < candidateInfos.length; j++) {
      const before = findings.length;
      compare(candidateInfos[i], candidateInfos[j]);
      const a = candidateInfos[i];
      const b = candidateInfos[j];
      if (
        findings.length === before &&
        a.domain &&
        a.domain === b.domain &&
        !a.isShared &&
        !allowedDomains.has(a.domain)
      ) {
        add('warning', 'multi-entry-same-domain', a.entry, b.entry, `Submitted together with \`${b.entry.id}\` on the same product domain \`${a.domain}\`.`); // prettier-ignore
      }
    }
  }

  // One vendor domain already carrying many entries: nudge toward one-product-per-entry.
  for (const candidate of candidateInfos) {
    const peers = existingByDomain.get(candidate.domain) ?? [];
    if (!candidate.isShared && !allowedDomains.has(candidate.domain) && peers.length >= 3) {
      const first = peers[0].entry;
      add('info', 'crowded-domain', candidate.entry, first, `\`${candidate.domain}\` already has ${peers.length} catalog entries. Confirm this is an independent product, not a feature.`); // prettier-ignore
    }
  }

  // Collapse noisy per-pair findings into one finding per candidate and kind.
  const groupedKinds = new Set(['same-domain', 'vendor-alias', 'same-owner']);
  const merged = [];
  const groups = new Map();
  for (const finding of findings) {
    if (!groupedKinds.has(finding.kind)) {
      merged.push({ ...finding, others: [finding.other] });
      continue;
    }
    const key = `${finding.kind}|${finding.candidate}`;
    const group = groups.get(key);
    if (group) group.others.push(finding.other);
    else {
      const created = { ...finding, others: [finding.other] };
      groups.set(key, created);
      merged.push(created);
    }
  }
  const hints = { 'same-domain': ' Explain why these are independent products.' };
  for (const finding of merged) {
    if (!groupedKinds.has(finding.kind)) continue;
    const shown = finding.others
      .slice(0, 4)
      .map((id) => `\`${id}\``)
      .join(', ');
    const more = finding.others.length > 4 ? ` and ${finding.others.length - 4} more` : '';
    finding.message = `${finding.message} Shared with ${shown}${more}.${hints[finding.kind] ?? ''}`;
  }

  const rank = { duplicate: 0, warning: 1, info: 2 };
  return merged.sort(
    (a, b) => rank[a.severity] - rank[b.severity] || a.candidate.localeCompare(b.candidate),
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const root = path.resolve(options.root ?? '.');
  const config = await loadAllowlist(
    path.resolve(options.allowlist ?? '.github/duplicate-allowlist.json'),
  );
  const { tools, problems } = await loadToolDir(root);
  if (problems.length)
    throw new Error(problems.map(({ id, message }) => id + ': ' + message).join('\n'));
  const entries = [...tools].map(([id, tool]) => ({ id, ...tool }));
  if (options.all) {
    // Audit mode: compare every entry against every other (each pair once).
    const findings = [];
    for (const entry of entries) {
      const later = entries.filter((other) => other.id > entry.id);
      findings.push(...findDuplicates({ candidates: [entry], existing: later, config }));
    }
    console.log(JSON.stringify(findings, null, 2));
    return;
  }
  if (!options.name || !options.url) {
    console.error('Usage: find-duplicates.mjs --name <name> --url <url> | --all [--root dir]');
    process.exit(2);
  }
  const candidates = [{ id: options.slug ?? 'candidate', name: options.name, url: options.url }];
  console.log(JSON.stringify(findDuplicates({ candidates, existing: entries, config }), null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
