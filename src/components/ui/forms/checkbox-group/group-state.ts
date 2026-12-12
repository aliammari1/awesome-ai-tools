// src/components/ui/forms/checkbox-group/group-state.ts — the tri-state rule behind CheckboxGroup's
// select-all box, in a plain module so it is unit-checkable (see group-state.test.ts) without a DOM.

export type GroupState = "none" | "some" | "all";

/**
 * Reduce a group's checked flags to the state its parent "select all" box should show.
 *
 * The empty case is the whole reason this is a function rather than an inline `every()`:
 * `[].every(Boolean)` is `true`, so a group that has lost its items would render its select-all
 * box CHECKED — claiming everything is selected when there is nothing to select.
 *
 * @param flags - each item's `checked`, in DOM order
 * @returns `"all"` when every item is checked, `"some"` for a mixed group (the indeterminate case),
 *   `"none"` when nothing is checked — and for a group with no items at all
 * @example groupState([true, false]) // => "some"
 */
export function groupState(flags: readonly boolean[]): GroupState {
  if (flags.length === 0 || !flags.some(Boolean)) return "none";
  return flags.every(Boolean) ? "all" : "some";
}
