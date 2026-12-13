import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { pricingLabels } from '../../lib/pricing';

/**
 * Branded social card renderer (1200x630 PNG) built on satori + resvg.
 *
 * Design: the same identity as the site. A dark ground, the page title set large in Bricolage
 * Grotesque, and a flat blue stage with a cut corner that bleeds off the right and bottom edges.
 * On the stage sits a light panel showing the page's real recorded facts, the way the site's own
 * product fragments do. Unknown values read "Not recorded" in a muted tone, never a guess.
 *
 * Standards it follows: 1200x630 (1.91:1) PNG, text no smaller than 22px so it survives being
 * shown at ~600px wide in a feed, all text inside a 56px safe margin, high-contrast pairs
 * (AA or better), no important content in the outer 5% that apps crop.
 *
 * Cards state only catalog facts. They never include rankings, ratings or superlatives.
 * Output is deterministic: fonts are bundled and PNGs are cached on disk by a hash of the card.
 */

export interface CardRow {
  left: string;
  /** Right-hand value. `null` renders "Not recorded"; `undefined` renders no value column. */
  right?: string | null;
}

export interface CardData {
  kind: string;
  /** Unused by the design (kept so existing callers keep compiling). */
  eyebrow?: string;
  title: string;
  description?: string;
  /** Short facts. Used as panel rows when `rows` is not given. */
  badges?: string[];
  /** Panel rows: the recorded facts or the first entries of a list. */
  rows?: CardRow[];
  /** Small heading inside the panel, e.g. "Recorded facts" or "38 tools · unranked". */
  rowsTitle?: string;
  footer: string;
}

const require = createRequire(import.meta.url);
const CACHE_DIR = join(process.cwd(), 'node_modules', '.cache', 'og-cards');
const CARD_VERSION = '5';

const C = {
  bg: '#070b14',
  ink: '#f4f7fd',
  muted: '#a3adc2',
  blue: '#2b62ff',
  stage: '#1533c0',
  panel: '#fdfbfc',
  panelInk: '#0a0e1a',
  panelMuted: '#5a6578',
  panelFaint: '#6b768a',
} as const;

type Font = { name: string; data: Buffer; weight: 400 | 600 | 700 | 800 };
let fontsPromise: Promise<Font[]> | null = null;

function loadFonts() {
  fontsPromise ??= (async () => {
    const read = (spec: string) => readFile(require.resolve(spec));
    return [
      {
        name: 'Bricolage Grotesque',
        weight: 800 as const,
        data: await read(
          '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff',
        ),
      },
      {
        name: 'Bricolage Grotesque',
        weight: 700 as const,
        data: await read(
          '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff',
        ),
      },
      ...(await Promise.all(
        ([400, 600, 700] as const).map(async (weight) => ({
          name: 'Inter',
          weight,
          data: await read(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`),
        })),
      )),
    ];
  })();
  return fontsPromise;
}

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({
  type,
  props: { style: { display: 'flex', ...style }, children },
});

export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/** First entries of a list, alphabetical (a neutral order), with their recorded pricing. */
export function listRows(
  tools: Array<{ name: string; pricing?: keyof typeof pricingLabels | null }>,
  limit = 5,
): CardRow[] {
  const rows = [...tools]
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .slice(0, limit)
    .map((tool) => ({
      left: clip(tool.name, 22),
      right: tool.pricing ? pricingLabels[tool.pricing] : null,
    }));
  // Five identical "Not recorded" values say nothing; drop the column when none is known.
  return rows.every((row) => row.right === null) ? rows.map((row) => ({ left: row.left })) : rows;
}

const mark = (): Node => ({
  type: 'svg',
  props: {
    width: 44,
    height: 44,
    viewBox: '0 0 64 64',
    children: [
      { type: 'rect', props: { width: 64, height: 64, rx: 14, fill: C.blue } },
      {
        type: 'path',
        props: {
          d: 'm15 48 17-32 17 32M22 37h20',
          fill: 'none',
          stroke: '#ffffff',
          strokeWidth: 6,
          strokeLinejoin: 'round',
        },
      },
    ],
  },
});

function panelRows(card: CardData): { title: string; rows: CardRow[] } {
  const rows =
    card.rows && card.rows.length
      ? card.rows
      : (card.badges ?? []).map((label) => ({ left: label }) as CardRow);
  return { title: card.rowsTitle ?? '', rows: rows.slice(0, 5) };
}

function tree(card: CardData): Node {
  const len = card.title.length;
  const titleSize = len <= 12 ? 104 : len <= 18 ? 88 : len <= 26 ? 72 : len <= 36 ? 60 : 52;
  const { title: panelTitle, rows } = panelRows(card);
  // Fit the panel to its rows so the blue stage shows beneath it; never taller than the stage.
  const panelHeight = Math.min(420, 70 + (panelTitle ? 34 : 0) + rows.length * 64);

  const stage: Node = {
    type: 'svg',
    props: {
      width: 600,
      height: 500,
      viewBox: '0 0 600 500',
      style: { position: 'absolute', left: 600, top: 130 },
      children: [
        { type: 'polygon', props: { points: '64,0 600,0 600,500 0,500 0,64', fill: C.stage } },
      ],
    },
  };

  const panel = h(
    'div',
    {
      position: 'absolute',
      left: 660,
      top: 194,
      width: 480,
      height: panelHeight,
      flexDirection: 'column',
      background: C.panel,
      borderRadius: 16,
      padding: '26px 30px',
    },
    [
      panelTitle
        ? h(
            'div',
            { fontSize: 24, fontWeight: 600, color: C.panelMuted, marginBottom: 10 },
            clip(panelTitle, 34),
          )
        : h('div', {}, ''),
      ...rows.map((row) =>
        h(
          'div',
          {
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '15px 0',
            fontSize: 28,
          },
          [
            h('div', { fontWeight: 700, color: C.panelInk }, clip(row.left, 24)),
            row.right === undefined
              ? h('div', {}, '')
              : h(
                  'div',
                  {
                    fontSize: 26,
                    fontWeight: row.right === null ? 400 : 600,
                    color: row.right === null ? C.panelFaint : C.panelInk,
                  },
                  clip(row.right ?? 'Not recorded', 20),
                ),
          ],
        ),
      ),
    ],
  );

  const left = h(
    'div',
    {
      position: 'absolute',
      left: 64,
      top: 56,
      width: 520,
      height: 518,
      flexDirection: 'column',
      justifyContent: 'space-between',
    },
    [
      h('div', { alignItems: 'center' }, [
        mark(),
        h(
          'div',
          { fontSize: 26, fontWeight: 700, color: C.ink, marginLeft: 14 },
          'Awesome AI Tools',
        ),
      ]),
      h('div', { flexDirection: 'column' }, [
        h(
          'div',
          {
            fontFamily: 'Bricolage Grotesque',
            fontSize: titleSize,
            fontWeight: 800,
            lineHeight: 1.0,
            letterSpacing: -2,
            color: C.ink,
          },
          clip(card.title, 56),
        ),
        card.description
          ? h(
              'div',
              { fontSize: 28, color: C.muted, lineHeight: 1.4, marginTop: 26 },
              clip(card.description, 96),
            )
          : h('div', {}, ''),
      ]),
      h('div', { fontSize: 24, color: C.muted }, card.footer),
    ],
  );

  return h(
    'div',
    {
      position: 'relative',
      width: 1200,
      height: 630,
      background: C.bg,
      color: C.ink,
      fontFamily: 'Inter',
      overflow: 'hidden',
    },
    [stage, panel, left],
  );
}

export async function renderCard(card: CardData): Promise<Uint8Array> {
  const key = createHash('sha256')
    .update(CARD_VERSION + JSON.stringify(card))
    .digest('hex')
    .slice(0, 32);
  const file = join(CACHE_DIR, `${key}.png`);
  try {
    return await readFile(file);
  } catch {
    // cache miss
  }
  const fonts = await loadFonts();
  const svg = await satori(tree(card) as never, { width: 1200, height: 630, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, png);
  return png;
}

export const pngResponse = (png: Uint8Array) =>
  new Response(png as BodyInit, { headers: { 'Content-Type': 'image/png' } });
