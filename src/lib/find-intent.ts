/**
 * Deterministic "Find my tool" intent parser. No model, no network.
 *
 * A sentence is turned into constraints over fields the catalog really has (domain, type,
 * open-source flag, pricing, use-case tags) plus plain text terms. Words that refer to something
 * the catalog does not record (for example MCP support or a platform) are returned as `ignored`
 * with the reason, never silently dropped and never guessed.
 *
 * Matching semantics: values of the same facet are alternatives (OR); different facets all have
 * to hold (AND); every text term has to appear in the record.
 */

export type ConstraintKind =
  | 'category'
  | 'subcategory'
  | 'openSource'
  | 'pricing'
  | 'tag'
  | 'protocol'
  | 'platform'
  | 'privacy'
  | 'text';

export interface Constraint {
  /** Stable id, `kind:value`. */
  id: string;
  kind: ConstraintKind;
  value: string;
  /** Short chip label. */
  label: string;
  /** The words in the query this came from. */
  phrase: string;
}

export interface IgnoredPhrase {
  phrase: string;
  reason: string;
  /** Words that can still be searched as plain text in names and descriptions. */
  searchable?: string;
}

export interface Taxonomy {
  categories: Array<{ id: string; name: string }>;
  subcategories: Array<{ id: string; name: string; category: string }>;
  tags: Array<{ id: string; label: string; count: number }>;
  pricing: Array<{ id: string; label: string; count: number }>;
  protocols?: Array<{ id: string; label: string; count: number }>;
  platforms?: Array<{ id: string; label: string; count: number }>;
  privacyRecorded?: number;
  total: number;
  openSourceRecorded: number;
}

export interface Parse {
  constraints: Constraint[];
  ignored: IgnoredPhrase[];
  /** Honest coverage notes, e.g. how many tools record pricing at all. */
  notes: string[];
}

export interface ToolRecord {
  name: string;
  description: string;
  category: string;
  subcategory: string;
  pricing: string;
  tags: string[];
  openSource: 'true' | 'false' | 'unknown';
  protocols?: string[];
  platforms?: string[];
  hasPrivacy?: boolean;
}

// ---------------------------------------------------------------- text helpers

/** Lowercase, strip accents and a trailing plural "s" so "assistants" meets "assistant". */
function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}$+#.]+/gu, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean)
    .map(stem);
}

const STOP = new Set(
  (
    'a an the and or but for with without of in on at to from by as is are be that which who it its ' +
    'i me my we our you your need want looking look find show give get something anything any some ' +
    'tool app software platform ai best good great top new that can could would should please ' +
    'work works working run runs running use used using help helps helping like also just only ' +
    'one thing things etc via per into than then so very really kind sort type'
  )
    .split(' ')
    .map(stem),
);

// ---------------------------------------------------------------- phrase tables

type Facet = Exclude<ConstraintKind, 'text'>;
interface Rule {
  kind: Facet;
  value: string;
  tokens: string[];
}

const rule = (kind: Facet, value: string, ...phrases: string[]): Rule[] =>
  phrases.map((p) => ({ kind, value, tokens: tokenize(p) }));

const SYNONYMS: Rule[] = [
  ...rule('openSource', 'true', 'open source', 'opensource', 'oss', 'foss'),
  ...rule('openSource', 'false', 'closed source', 'proprietary', 'not open source'),
  ...rule('pricing', 'free', 'free', 'no cost', 'gratis', 'free of charge'),
  ...rule('pricing', 'freemium', 'freemium', 'free tier', 'free plan'),
  ...rule('pricing', 'paid', 'paid', 'subscription'),
  ...rule('pricing', 'contact-sales', 'contact sales', 'enterprise pricing', 'quote only'),
  ...rule('tag', 'local', 'local', 'locally', 'run locally', 'on my machine', 'on device'),
  ...rule('tag', 'offline', 'offline'),
  ...rule(
    'tag',
    'self-hosted',
    'self hosted',
    'selfhosted',
    'self host',
    'self hosting',
    'on prem',
    'on premise',
  ),
  ...rule(
    'tag',
    'no-login',
    'no login',
    'no signup',
    'no sign up',
    'without login',
    'without signup',
    'without account',
    'no account',
    'no registration',
  ),
  ...rule('tag', 'api', 'api'),
  ...rule('tag', 'browser-extension', 'browser extension', 'chrome extension', 'extension'),
  ...rule('tag', 'cli', 'cli', 'command line', 'terminal'),
  ...rule('tag', 'desktop-app', 'desktop app', 'desktop application', 'desktop'),
  ...rule('tag', 'byok', 'byok', 'bring your own key', 'own api key'),

  ...rule(
    'subcategory',
    'ai-coding-assistants',
    'coding assistant',
    'code assistant',
    'programming assistant',
    'code completion',
    'ide assistant',
    'pair programmer',
  ),
  ...rule('subcategory', 'coding-agents', 'coding agent', 'code agent'),
  ...rule(
    'subcategory',
    'image-generation-and-art',
    'image generator',
    'image generation',
    'text to image',
    'art generator',
    'ai art',
  ),
  ...rule(
    'subcategory',
    'video-creation-and-editing',
    'video generator',
    'video editor',
    'video editing',
    'video creation',
    'text to video',
  ),
  ...rule(
    'subcategory',
    'voice-and-speech',
    'speech to text',
    'text to speech',
    'voice',
    'transcription',
    'tts',
    'stt',
  ),
  ...rule('subcategory', 'writing-assistants', 'writing assistant', 'writing tool', 'grammar'),
  ...rule('subcategory', 'chatbot-builders', 'chatbot', 'chatbot builder'),
  ...rule('subcategory', 'ai-powered-search-engines', 'search engine', 'ai search'),
  ...rule('subcategory', 'design-tools', 'design tool', 'logo', 'ui design'),
  ...rule('subcategory', 'translation-and-localization', 'translation', 'translator', 'translate'),
  ...rule('subcategory', 'music-generation-and-composition', 'music', 'song'),
  ...rule(
    'subcategory',
    'data-analysis-and-visualization',
    'data analysis',
    'data visualization',
    'dashboard',
    'chart',
  ),
  ...rule(
    'subcategory',
    'task-and-project-management',
    'project management',
    'task manager',
    'todo',
  ),
  ...rule('subcategory', 'time-management-and-scheduling', 'scheduling', 'calendar'),
  ...rule('subcategory', 'email-and-communication', 'email'),
  ...rule('subcategory', 'open-source-llms', 'open source llm', 'open weights model'),
  ...rule('subcategory', 'educational-ai-tools', 'education', 'educational', 'tutor', 'student'),
  ...rule('subcategory', 'game-development', 'game development', 'game dev', 'game'),
  ...rule('subcategory', 'marketing-and-sales', 'marketing', 'sales', 'seo'),
  ...rule('subcategory', 'career-and-job-search', 'resume', 'job search', 'career'),
  ...rule('subcategory', 'agent-frameworks', 'agent framework', 'multi agent'),

  ...rule(
    'category',
    'code-generation-and-development',
    'coding',
    'code',
    'programming',
    'developer',
  ),
  ...rule('category', 'large-language-models', 'llm', 'language model', 'chat model'),
  ...rule('category', 'ai-agents', 'agent', 'agentic', 'autonomous'),
  ...rule('category', 'audio-and-music', 'audio'),
  ...rule('category', 'computer-vision', 'vision', 'image recognition', 'ocr', 'object detection'),
  ...rule('category', 'video-and-media', 'video'),
  ...rule('category', 'creativity-and-design', 'creative', 'design', 'art'),
  ...rule(
    'category',
    'data-science-and-analytics',
    'data science',
    'analytics',
    'machine learning',
  ),
  ...rule('category', 'ai-search-and-research', 'research'),
  ...rule('category', 'productivity', 'productivity'),
  ...rule('category', 'natural-language-processing', 'nlp', 'natural language processing'),
  ...rule('category', 'no-code-low-code-ai', 'no code', 'nocode', 'low code', 'app builder'),
  ...rule('category', 'business-and-marketing', 'business'),
  ...rule('category', 'communication-and-writing', 'writing'),
  ...rule('category', 'gaming-and-entertainment', 'gaming'),
  ...rule('category', 'ai-safety-and-ethics', 'safety', 'ethic', 'governance'),

  // v2 fields: matched when populated in the catalog, gracefully ignored with reason when not.
  ...rule('protocol', 'mcp', 'mcp', 'model context protocol'),
  ...rule('platform', 'windows', 'windows'),
  ...rule('platform', 'macos', 'macos', 'mac'),
  ...rule('platform', 'linux', 'linux'),
  ...rule('platform', 'ios', 'ios'),
  ...rule('platform', 'android', 'android'),
  ...rule('platform', 'web', 'web based'),
  ...rule('privacy', 'recorded', 'private', 'privacy', 'secure'),
];

/** Things people ask for that the catalog has no field for. Stated back, never guessed. */
const UNSUPPORTED: Array<{ label: string; phrases: string[] }> = [
  {
    label: 'compliance or certification',
    phrases: ['gdpr', 'hipaa', 'soc 2', 'soc2', 'iso 27001'],
  },
  { label: 'team or enterprise features', phrases: ['team', 'enterprise', 'collaboration'] },
  { label: 'model or language support', phrases: ['multilingual', 'gpu', 'fine tuning'] },
];

const NEGATORS = new Set(['not', 'no', 'non', 'without']);

// ---------------------------------------------------------------- parser

function buildRules(taxonomy: Taxonomy): Rule[] {
  const rules: Rule[] = [...SYNONYMS];
  const nameRule = (kind: Facet, id: string, name: string) => {
    const base = name.replace(/&/g, ' ');
    rules.push(...rule(kind, id, base));
    const noAi = tokenize(base).filter((t) => t !== 'ai');
    if (noAi.length) rules.push({ kind, value: id, tokens: noAi });
  };
  for (const sub of taxonomy.subcategories) nameRule('subcategory', sub.id, sub.name);
  for (const cat of taxonomy.categories) nameRule('category', cat.id, cat.name);
  // Longest phrase first so "open source llm" beats "open source". Stable for equal length.
  return rules.filter((r) => r.tokens.length).sort((a, b) => b.tokens.length - a.tokens.length);
}

const PLATFORM_LABELS: Record<string, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

function labelFor(taxonomy: Taxonomy, kind: Facet, value: string): string {
  switch (kind) {
    case 'category':
      return 'Domain: ' + (taxonomy.categories.find((c) => c.id === value)?.name ?? value);
    case 'subcategory':
      return 'Type: ' + (taxonomy.subcategories.find((c) => c.id === value)?.name ?? value);
    case 'openSource':
      return value === 'true' ? 'Open source' : 'Not open source';
    case 'pricing':
      return 'Pricing: ' + (taxonomy.pricing.find((p) => p.id === value)?.label ?? value);
    case 'tag':
      return 'Tag: ' + (taxonomy.tags.find((t) => t.id === value)?.label ?? value);
    case 'protocol':
      return (
        'Protocol: ' +
        (value === 'mcp'
          ? 'MCP'
          : (taxonomy.protocols?.find((p) => p.id === value)?.label ?? value))
      );
    case 'platform':
      return (
        'Platform: ' +
        (taxonomy.platforms?.find((p) => p.id === value)?.label ?? PLATFORM_LABELS[value] ?? value)
      );
    case 'privacy':
      return 'Recorded privacy claims';
  }
}

export function parseIntent(query: string, taxonomy: Taxonomy): Parse {
  const tokens = tokenize(query);
  const rules = buildRules(taxonomy);
  const used = new Array<boolean>(tokens.length).fill(false);
  const constraints: Constraint[] = [];
  const ignored: IgnoredPhrase[] = [];
  const notes: string[] = [];
  const known = (taxonomyKind: Facet, value: string) =>
    taxonomyKind === 'category'
      ? taxonomy.categories.some((c) => c.id === value)
      : taxonomyKind === 'subcategory'
        ? taxonomy.subcategories.some((c) => c.id === value)
        : true;

  const addConstraint = (c: Constraint) => {
    if (!constraints.some((x) => x.id === c.id)) constraints.push(c);
  };

  // Unsupported phrases first: they must not be swallowed by a taxonomy word.
  const unsupported = UNSUPPORTED.flatMap((u) =>
    u.phrases.map((p) => ({ label: u.label, tokens: tokenize(p) })),
  ).sort((a, b) => b.tokens.length - a.tokens.length);

  const claim = (start: number, length: number) => {
    for (let k = start; k < start + length; k++) used[k] = true;
    return tokens.slice(start, start + length).join(' ');
  };
  const free = (start: number, length: number) => {
    for (let k = start; k < start + length; k++) if (used[k]) return false;
    return true;
  };
  const matchesAt = (phrase: string[], at: number) =>
    phrase.every((word, k) => tokens[at + k] === word);

  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue;
    const hit = unsupported.find((u) => free(i, u.tokens.length) && matchesAt(u.tokens, i));
    if (hit) {
      const phrase = claim(i, hit.tokens.length);
      ignored.push({
        phrase,
        reason: `The catalog has no field for ${hit.label}, so “${phrase}” cannot be checked.`,
        searchable: phrase,
      });
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue;
    const hit = rules.find(
      (r) => free(i, r.tokens.length) && matchesAt(r.tokens, i) && known(r.kind, r.value),
    );
    if (!hit) continue;
    const negated = i > 0 && NEGATORS.has(tokens[i - 1]) && !used[i - 1];
    const phrase = claim(i, hit.tokens.length);
    if (negated && hit.kind !== 'openSource' && hit.value !== 'no-login') {
      used[i - 1] = true;
      ignored.push({
        phrase: `${tokens[i - 1]} ${phrase}`,
        reason:
          'Exclusions are not supported here. Use the directory search with -word to exclude a term.',
      });
      continue;
    }
    if (hit.kind === 'tag') {
      const tag = taxonomy.tags.find((t) => t.id === hit.value);
      if (!tag || tag.count === 0) {
        ignored.push({
          phrase,
          reason: `The catalog defines a “${tag?.label ?? hit.value}” tag, but no tool carries it yet, so “${phrase}” cannot be checked.`,
          searchable: phrase,
        });
        continue;
      }
    }
    if (hit.kind === 'protocol') {
      const matchingProtocols = (taxonomy.protocols ?? []).filter(
        (p) => p.id === hit.value || p.id.startsWith(hit.value + '-'),
      );
      const count = matchingProtocols.reduce((sum, p) => sum + p.count, 0);
      if (count === 0) {
        ignored.push({
          phrase,
          reason: `The catalog supports protocol metadata, but no tool records ${hit.value.toUpperCase()} support yet, so “${phrase}” cannot be checked.`,
          searchable: phrase,
        });
        continue;
      }
    }
    if (hit.kind === 'platform') {
      const platform = taxonomy.platforms?.find((p) => p.id === hit.value);
      if (!platform || platform.count === 0) {
        ignored.push({
          phrase,
          reason: `The catalog supports platform metadata, but no tool records ${PLATFORM_LABELS[hit.value] ?? hit.value} yet, so “${phrase}” cannot be checked.`,
          searchable: phrase,
        });
        continue;
      }
    }
    if (hit.kind === 'privacy') {
      if (!taxonomy.privacyRecorded || taxonomy.privacyRecorded === 0) {
        ignored.push({
          phrase,
          reason: `The catalog supports privacy claims, but no tool records them yet, so “${phrase}” cannot be checked.`,
          searchable: phrase,
        });
        continue;
      }
    }
    addConstraint({
      id: `${hit.kind}:${hit.value}`,
      kind: hit.kind,
      value: hit.value,
      label: labelFor(taxonomy, hit.kind, hit.value),
      phrase,
    });
  }

  // Whatever is left over and is not filler becomes a plain text term.
  for (let i = 0; i < tokens.length; i++) {
    if (used[i] || STOP.has(tokens[i]) || NEGATORS.has(tokens[i]) || tokens[i].length < 2) continue;
    if (/^[$\d.,]+$/.test(tokens[i]) || tokens[i].startsWith('$')) {
      used[i] = true;
      ignored.push({
        phrase: tokens[i],
        reason: 'The catalog records a pricing type, not prices, so amounts cannot be checked.',
      });
      continue;
    }
    addConstraint({
      id: `text:${tokens[i]}`,
      kind: 'text',
      value: tokens[i],
      label: `Mentions “${tokens[i]}”`,
      phrase: tokens[i],
    });
  }

  if (constraints.some((c) => c.kind === 'pricing'))
    notes.push(
      `Pricing is recorded for ${taxonomy.pricing.reduce((n, p) => n + p.count, 0)} of ${taxonomy.total} tools. The rest are not matched, not assumed.`,
    );
  if (constraints.some((c) => c.kind === 'openSource'))
    notes.push(
      `Open-source status is recorded for ${taxonomy.openSourceRecorded} of ${taxonomy.total} tools.`,
    );
  if (constraints.some((c) => c.kind === 'privacy') && taxonomy.privacyRecorded)
    notes.push(
      `Privacy claims are recorded for ${taxonomy.privacyRecorded} of ${taxonomy.total} tools. Absence means not recorded, not unsafe.`,
    );
  return { constraints, ignored, notes };
}

// ---------------------------------------------------------------- matching

function holds(record: ToolRecord, c: Constraint, haystack: string): boolean {
  switch (c.kind) {
    case 'category':
      return record.category === c.value;
    case 'subcategory':
      return record.subcategory === c.value;
    case 'openSource':
      return record.openSource === c.value;
    case 'pricing':
      return record.pricing === c.value;
    case 'tag':
      return record.tags.includes(c.value);
    case 'protocol':
      return (record.protocols ?? []).some((p) => p === c.value || p.startsWith(c.value + '-'));
    case 'platform':
      return (record.platforms ?? []).includes(c.value);
    case 'privacy':
      return Boolean(record.hasPrivacy);
    case 'text':
      return haystack.split(' ').some((word) => word.startsWith(c.value));
  }
}

export interface MatchResult {
  met: Constraint[];
  unmet: Constraint[];
  full: boolean;
}

export function matchTool(record: ToolRecord, constraints: Constraint[]): MatchResult {
  const haystack = tokenize(`${record.name} ${record.description}`).join(' ');
  const met: Constraint[] = [];
  const unmet: Constraint[] = [];
  const byFacet = new Map<string, Constraint[]>();
  for (const c of constraints) {
    const key = c.kind === 'text' ? c.id : c.kind;
    byFacet.set(key, [...(byFacet.get(key) ?? []), c]);
  }
  for (const group of byFacet.values()) {
    const satisfied = group.filter((c) => holds(record, c, haystack));
    if (satisfied.length) met.push(...satisfied);
    else unmet.push(...group);
  }
  return { met, unmet, full: unmet.length === 0 };
}

/** The same query in the directory's operator syntax. */
export function directoryQuery(constraints: Constraint[]): string {
  const parts: string[] = [];
  for (const c of constraints) {
    if (c.kind === 'category') parts.push('domain:' + c.value);
    else if (c.kind === 'subcategory') parts.push('type:' + c.value);
    else if (c.kind === 'openSource') parts.push(c.value === 'true' ? 'oss:yes' : 'oss:no');
    else if (c.kind === 'pricing') parts.push('pricing:' + c.value);
    else if (c.kind === 'tag') parts.push('tag:' + c.value);
    else if (c.kind === 'text') parts.push(c.value);
  }
  return parts.join(' ');
}
