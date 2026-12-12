// src/components/ui/navigation/table-of-contents/active-index.ts — the one decision ScrollSpy has to make, in a
// plain module so it is checkable without a browser (see active-index.test.ts).
//
// "Which heading am I reading?" has no answer from an IntersectionObserver alone. The observer knows
// which headings are inside the spy band — a thin strip across the top of the viewport — and that
// set is empty for most of a long section, because the heading scrolled out of the band long before
// the section ended. Falling back to "nothing is current" there is what makes hand-rolled scroll
// spies flicker their highlight off halfway down every section.
//
// So: the first heading in the band if there is one, and otherwise the LAST heading that has already
// gone past the top of the viewport, which is by definition the section being read.

/**
 * Index of the heading to mark current, or `-1` when the reader is above the first one.
 *
 * Both arrays are in document order and the same length; `visible[i]` is whether heading `i` is in
 * the spy band, `above[i]` whether it has scrolled past the top of the viewport.
 *
 * @example activeIndex([false, false, false], [true, true, false]) // 1 — the second section
 */
export function activeIndex(visible: readonly boolean[], above: readonly boolean[]): number {
  const inBand = visible.indexOf(true);
  return inBand === -1 ? above.lastIndexOf(true) : inBand;
}
