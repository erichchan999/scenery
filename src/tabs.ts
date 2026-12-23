// How the tabs are arranged: in one group, shown one at a time over the
// whole window, or in two groups side by side. Pure; the store holds the
// arrangement, and the tab bars move tabs about with these. See SCOPE.md, "Tabs".

import { TABS, type Tab } from "./model";

/** Left to right, each group's tabs in the order its tab bar shows them. Every tab is in exactly one. */
export type Groups = readonly (readonly Tab[])[];

/** Where a dragged tab is let go. */
export type Drop =
  /** Onto a tab bar (or the middle of a group's page): into that group, before its tab at `at`. */
  | { into: number; at: number }
  /** Near the left or right of a group's page: a group of its own beside that one. */
  | { beside: number; side: "left" | "right" };

/** One group, with the tabs in their usual order. */
export const ONE_GROUP: Groups = [TABS];

/** A tab from a file or storage: if it isn't one, the one that shows to begin with. */
export const readTab = (v: unknown): Tab => TABS.find((t) => t === v) ?? TABS[0];

/** The tab a group shows: the one being worked in, if it's there, or its first. */
export const shownIn = (group: readonly Tab[], active: Tab): Tab => (group.includes(active) ? active : group[0]);

/** Whether a tab is on screen. */
export const isShowing = (groups: Groups, active: Tab, t: Tab) => groups.some((g) => shownIn(g, active) === t);

/** The group a tab is in. */
export const groupOf = (groups: Groups, t: Tab) => groups.findIndex((g) => g.includes(t));

export const sameGroups = (a: Groups, b: Groups) => JSON.stringify(a) === JSON.stringify(b);

/** The arrangement after `t` is dragged and let go at `drop`. */
export function moveTab(groups: Groups, t: Tab, drop: Drop): Groups {
  const without = groups.map((g) => g.filter((x) => x !== t));
  if ("into" in drop) {
    // Past its own place in the same bar: one fewer to count once it's out.
    const from = groups[drop.into].indexOf(t);
    const at = from >= 0 && from < drop.at ? drop.at - 1 : drop.at;
    const g = without[drop.into];
    without[drop.into] = [...g.slice(0, at), t, ...g.slice(at)];
    return without.filter((g) => g.length > 0);
  }
  const target = groups[drop.beside];
  if (target.length === 1 && target[0] === t) return groups; // beside itself: where it is
  without.splice(drop.side === "left" ? drop.beside : drop.beside + 1, 0, [t]);
  return without.filter((g) => g.length > 0);
}

/** Ctrl+\: each tab in a group of its own, side by side, or all back in one (keeping their order). */
export const toggleSplit = (groups: Groups): Groups => (groups.length > 1 ? [groups.flat()] : groups[0].map((t) => [t]));

/** An arrangement from a file or storage: if it isn't a whole one, the usual. */
export function readGroups(v: unknown): Groups {
  if (!Array.isArray(v) || v.length === 0 || v.length > TABS.length) return ONE_GROUP;
  if (!v.every((g) => Array.isArray(g) && g.length > 0)) return ONE_GROUP;
  const flat = (v as unknown[][]).flat();
  if (flat.length !== TABS.length || !TABS.every((t) => flat.includes(t))) return ONE_GROUP;
  return v as Tab[][];
}
