// src/components/ui/_once.ts — `onReady`, but it never wires the same element twice. This repo's
// own, so it is not part of the frozen set (see AGENTS.md, "Sync policy").
//
// WHY IT EXISTS. `_client.ts`'s `onReady` re-runs `wire` on every `astro:after-swap`. For an element
// the swap replaced that is exactly right. For one kept by `transition:persist` it binds a SECOND
// set of listeners to the same element, and every handler that computes from the CURRENT state then
// compounds: measured in the catalog after a single swap, InputNumber's + steps twice, and Toggle,
// ShowMore and ThemeToggle each flip twice and so appear dead.
//
// The three Phase 6 primitives that hit this each grew their own `const wired = new WeakSet()`, under
// a comment asserting that the older primitives were safe because their handlers are idempotent. They
// are not, and nothing checked the claim — so the guard lives here once instead, and no primitive
// author has to judge their own idempotence again.
//
// It could not go in `onReady` itself: `_client.ts` is one of the four modules kept byte-identical to
// the theme repo. But the freeze rules out one FILE, not a shared one — this is the same move
// `_anchor.ts` makes next to the frozen `_popover.ts`.
//
// ponytail: the WeakSet is per call site, which is what you want — each primitive guards only the
// elements it wired, and an element matched by two different primitives is still wired by both.
import { onReady } from "./_client.ts";

/**
 * Wire every element matching `selector` now and after each view-transition swap, skipping any
 * element already wired by this call site.
 *
 * Prefer this to `onReady` in every primitive. An element that survives a swap keeps the listeners
 * it has; one that is new to the page gets wired normally.
 *
 * @param selector - matched against the document on load and on every `astro:after-swap`
 * @param wire - run at most once per element
 * @example onReadyOnce('[data-slot="carousel"]', wire)
 */
export function onReadyOnce(selector: string, wire: (el: HTMLElement) => void): void {
  const wired = new WeakSet<HTMLElement>();
  onReady(selector, (el) => {
    if (wired.has(el)) return;
    wired.add(el);
    wire(el);
  });
}
