// The hero's working fragment: a live search over the cards the page already contains, so it adds
// no data to the payload and always agrees with the directory below it. Without JavaScript the
// server-rendered "newest additions" list stays in place.

import { createAliasExpander, readTaxonomyPayload } from '../lib/taxonomy-search';

interface DemoTool {
  href: string;
  name: string;
  desc: string;
  domain: string;
  pricing: string;
  openSource: string;
  haystack: string;
  words: string[];
  /** Recorded taxonomy term keys (empty until records carry capabilities or use cases). */
  terms: string[];
}

const PRICING: Record<string, string> = {
  free: 'Free',
  freemium: 'Freemium',
  paid: 'Paid',
  'contact-sales': 'Contact sales',
};
const MAX_ROWS = 4;

const normalize = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

const readTools = (): DemoTool[] => {
  const labels = readTaxonomyPayload(document)?.labels ?? {};
  return [...document.querySelectorAll<HTMLElement>('[data-tool-card]')].flatMap((card) => {
    const link = card.querySelector<HTMLAnchorElement>('[data-tool-title]');
    if (!link) return [];
    const name = link.textContent?.trim() ?? '';
    const desc = card.querySelector('[data-tool-desc]')?.textContent?.trim() ?? '';
    const domain = card.querySelector('.tool-meta span')?.textContent?.trim() ?? '';
    const terms = [
      ...(card.dataset.capabilities ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => `capabilities:${id}`),
      ...(card.dataset.useCases ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => `useCases:${id}`),
    ];
    const termText = terms.map((key) => labels[key] ?? '').join(' ');
    const haystack = normalize(`${name} ${desc} ${domain} ${termText}`);
    return [
      {
        href: link.getAttribute('href') ?? '#',
        name,
        desc,
        domain,
        pricing: card.dataset.pricing ?? '',
        openSource: card.dataset.openSource ?? 'unknown',
        haystack,
        words: haystack.split(/[^\p{L}\p{N}]+/u).filter(Boolean),
        terms,
      },
    ];
  });
};

function score(tool: DemoTool, terms: string[]): number {
  const name = normalize(tool.name);
  let total = 0;
  for (const term of terms) {
    if (name.startsWith(term)) total += 6;
    else if (name.includes(term)) total += 4;
    else if (tool.words.some((word) => word.startsWith(term))) total += 2;
    else if (tool.haystack.includes(term)) total += 1;
    else return 0;
  }
  return total;
}

function fact(text: string, recorded: boolean): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = recorded ? 'demo-fact' : 'demo-fact is-unknown';
  span.textContent = text;
  return span;
}

function row(tool: DemoTool): HTMLLIElement {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'demo-row';
  a.href = tool.href;
  const name = document.createElement('span');
  name.className = 'demo-name';
  name.textContent = tool.name;
  const sub = document.createElement('span');
  sub.className = 'demo-sub';
  sub.textContent = tool.domain;
  const facts = document.createElement('span');
  facts.className = 'demo-facts';
  const priced = PRICING[tool.pricing];
  facts.append(
    fact(priced ?? 'Pricing not recorded', Boolean(priced)),
    fact(
      tool.openSource === 'true'
        ? 'Open source'
        : tool.openSource === 'false'
          ? 'Closed source'
          : 'Source not recorded',
      tool.openSource === 'true' || tool.openSource === 'false',
    ),
  );
  a.append(name, sub, facts);
  li.append(a);
  return li;
}

export function initHeroDemo() {
  const root = document.querySelector<HTMLElement>('[data-hero-demo]');
  const input = root?.querySelector<HTMLInputElement>('.demo-input');
  const list = root?.querySelector<HTMLElement>('[data-demo-results]');
  const foot = root?.querySelector<HTMLElement>('[data-demo-foot]');
  if (!root || !input || !list || !foot) return;

  const initialFoot = foot.innerHTML;
  const initialRows = [...list.children];
  let tools: DemoTool[] | null = null;
  const expand = createAliasExpander(readTaxonomyPayload(document));
  let frame = 0;

  const render = () => {
    const query = input.value.trim();
    if (!query) {
      list.replaceChildren(...initialRows);
      foot.innerHTML = initialFoot;
      return;
    }
    tools ??= readTools();
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    const keys = expand(query);
    const matches = tools
      .map((tool) => ({
        tool,
        // Alias expansion ('llm' finds 'large language model' terms): recorded terms only.
        points: score(tool, terms) || (tool.terms.some((key) => keys.includes(key)) ? 1 : 0),
      }))
      .filter((entry) => entry.points > 0)
      .sort((a, b) => b.points - a.points || a.tool.name.localeCompare(b.tool.name));

    if (!matches.length) {
      const li = document.createElement('li');
      li.className = 'demo-empty';
      li.textContent = `No tool matches “${query}”. Try a task such as “video editing”.`;
      list.replaceChildren(li);
      foot.textContent = '0 matches in this catalog.';
      return;
    }

    list.replaceChildren(...matches.slice(0, MAX_ROWS).map((entry) => row(entry.tool)));
    const shown = Math.min(matches.length, MAX_ROWS);
    foot.replaceChildren(
      document.createTextNode(
        `${shown} of ${matches.length} matches, ordered by relevance to the text. `,
      ),
    );
    const more = document.createElement('a');
    more.href = `?q=${encodeURIComponent(query)}#directory`;
    more.textContent = 'See all in the directory';
    more.dataset.demoMore = '';
    foot.append(more);
  };

  input.addEventListener('input', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
}
