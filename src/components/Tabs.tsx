import { signal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import type { JSX } from "preact";
import { arrangeTabs, groups, showTab, tab, toggleSideBySide } from "../store";
import { moveTab, sameGroups, shownIn, type Drop } from "../tabs";
import type { Tab } from "../model";

// A tab bar above each side. A tab is clicked to show it, or dragged: onto a
// tab bar, to sit there among its tabs; near the left or right of a page, to
// be shown beside it, side by side; onto the middle of the other side's page,
// to go back in with it. See SCOPE.md, "Tabs".

const NAMES: Record<Tab, string> = { cards: "Cards", script: "Script" };

const CardsIcon = () => (
  <svg class="tab-icon" viewBox="0 0 16 14" width="15" height="13" aria-hidden="true">
    <rect x="0.75" y="0.75" width="6.5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="8.75" y="0.75" width="6.5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="0.75" y="8.25" width="6.5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5" />
  </svg>
);
const ScriptIcon = () => (
  <svg class="tab-icon" viewBox="0 0 12 15" width="12" height="15" aria-hidden="true">
    <path d="M1.75.75h6l3.5 3.5v10h-9.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M4 7h4.5M4 9.75h4.5M5.5 4.5h1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
  </svg>
);
const ICONS: Record<Tab, () => JSX.Element> = { cards: CardsIcon, script: ScriptIcon };

/** Two panes side by side; or, already split, one. */
const SplitIcon = ({ split }: { split: boolean }) => (
  <svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">
    <rect x="0.75" y="0.75" width="14.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    {!split && <line x1="8" y1="1" x2="8" y2="11" stroke="currentColor" stroke-width="1.5" />}
  </svg>
);

interface TabDrag {
  tab: Tab;
  x: number;
  y: number;
  /** Where letting go would put it; null if nowhere it isn't already. */
  drop: Drop | null;
  /** The part of a page it would take, in window pixels. */
  zone: { left: number; top: number; width: number; height: number } | null;
  /** Or the gap in a tab bar it would go into. */
  marker: { left: number; top: number; height: number } | null;
}

/** The tab being dragged, and where it would go. */
export const tabDrag = signal<TabDrag | null>(null);

/** Pressed on a tab and moved this many pixels, it's dragged rather than clicked. */
const DRAG_START = 5;

const inside = (r: DOMRect, x: number, y: number) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;

/** Where `t`, let go at (x, y), would go, and how to show it. */
function dropAt(t: Tab, x: number, y: number): Pick<TabDrag, "drop" | "zone" | "marker"> {
  const nowhere = { drop: null, zone: null, marker: null };
  const g = groups.value;
  for (const bar of document.querySelectorAll<HTMLElement>(".tabbar[data-group]")) {
    const r = bar.getBoundingClientRect();
    if (!inside(r, x, y)) continue;
    const i = Number(bar.dataset.group);
    const tabs = [...bar.querySelectorAll<HTMLElement>('[role="tab"]')].map((el) => el.getBoundingClientRect());
    const before = tabs.findIndex((b) => x < b.left + b.width / 2);
    const at = before < 0 ? tabs.length : before;
    const drop: Drop = { into: i, at };
    if (sameGroups(moveTab(g, t, drop), g)) return nowhere;
    const left = at < tabs.length ? tabs[at].left - 2 : tabs[tabs.length - 1].right + 1;
    return { drop, zone: null, marker: { left, top: r.top + 5, height: r.height - 8 } };
  }
  for (const page of document.querySelectorAll<HTMLElement>(".view > .side[data-group]")) {
    const r = page.getBoundingClientRect();
    if (!inside(r, x, y)) continue;
    const i = Number(page.dataset.group);
    const f = (x - r.left) / r.width;
    // A third each: beside it on the left, in with it, beside it on the right.
    const drop: Drop = f < 1 / 3 ? { beside: i, side: "left" } : f > 2 / 3 ? { beside: i, side: "right" } : { into: i, at: g[i].length };
    if ("into" in drop && g[i].includes(t)) return nowhere;
    if (sameGroups(moveTab(g, t, drop), g)) return nowhere;
    const half = "beside" in drop;
    const zone = { left: half && drop.side === "right" ? r.left + r.width / 2 : r.left, top: r.top, width: half ? r.width / 2 : r.width, height: r.height };
    return { drop, zone, marker: null };
  }
  return nowhere;
}

/** The tabs of one side, and (on the last) the button that splits them or puts them back together. */
export function TabBar({ index }: { index: number }) {
  const g = groups.value;
  const group = g[index];
  const split = g.length > 1;
  const shown = shownIn(group, tab.value);
  const press = useRef<{ t: Tab; pointer: number; x: number; y: number; dragging: boolean; stop?: () => void } | null>(null);
  /** A drag ends in a click on the tab it started from: that click isn't one. */
  const dragged = useRef(false);

  const end = () => {
    press.current?.stop?.();
    press.current = null;
    tabDrag.value = null;
    document.documentElement.classList.remove("dragging-tab");
  };
  // The tabs arranged some other way mid-drag (Ctrl+\), or this bar gone: that drag's over,
  // as with Esc. Its tab may not be here to hear the pointer let go.
  useEffect(
    () => () => {
      if (press.current) end();
    },
    [g],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    // ← → go from tab to tab, across both sides, as in any tab list.
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const from = e.target instanceof HTMLElement ? (e.target.dataset.tab as Tab | undefined) : undefined;
    if (!from) return;
    e.preventDefault();
    const all = g.flat();
    const next = all[(all.indexOf(from) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    showTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div
      class="tabbar"
      role="tablist"
      aria-label={split ? (index === 0 ? "Left side" : "Right side") : "Tabs"}
      data-group={index}
      style={{ gridColumn: index * 2 + 1 }}
      onKeyDown={onKeyDown}
    >
      {group.map((t) => {
        const Icon = ICONS[t];
        return (
          <button
            type="button"
            key={t}
            id={`tab-${t}`}
            role="tab"
            data-tab={t}
            aria-selected={shown === t}
            data-active={String(tab.value === t)}
            data-dragging={String(tabDrag.value?.tab === t)}
            tabIndex={shown === t ? 0 : -1}
            title={
              split
                ? `${NAMES[t]}. Drag it onto the other side's tabs to go back to one at a time`
                : `${NAMES[t]}. Drag it to the left or right of the page to see both side by side`
            }
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              press.current = { t, pointer: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
              dragged.current = false;
            }}
            onPointerMove={(e) => {
              const p = press.current;
              if (!p || p.pointer !== e.pointerId) return;
              if (!p.dragging) {
                if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_START) return;
                p.dragging = dragged.current = true;
                document.documentElement.classList.add("dragging-tab");
                // Esc leaves it where it was.
                const onEsc = (k: KeyboardEvent) => {
                  if (k.key !== "Escape") return;
                  k.preventDefault();
                  k.stopPropagation();
                  end();
                };
                window.addEventListener("keydown", onEsc, true);
                p.stop = () => window.removeEventListener("keydown", onEsc, true);
              }
              tabDrag.value = { tab: p.t, x: e.clientX, y: e.clientY, ...dropAt(p.t, e.clientX, e.clientY) };
            }}
            onPointerUp={(e) => {
              if (press.current?.pointer !== e.pointerId) return;
              const drop = press.current.dragging ? tabDrag.value?.drop : null;
              end();
              if (drop) arrangeTabs(moveTab(groups.value, t, drop), t);
            }}
            onPointerCancel={end}
            onClick={() => {
              if (dragged.current) return void (dragged.current = false);
              showTab(t);
            }}
          >
            <Icon />
            {NAMES[t]}
          </button>
        );
      })}
      {index === g.length - 1 && (
        <button
          type="button"
          class="tabbar-split"
          aria-label={split ? "One at a time" : "Side by side"}
          title={split ? "Back to one tab at a time (Ctrl+\\)" : "The cards and the script side by side (Ctrl+\\)"}
          onClick={toggleSideBySide}
        >
          <SplitIcon split={split} />
        </button>
      )}
    </div>
  );
}

const px = (n: number) => `${n}px`;

/** The tab being dragged, just off the pointer (clear of the gap it would go into), and where it would go. */
export function TabDragLayer() {
  const d = tabDrag.value;
  if (!d) return null;
  const Icon = ICONS[d.tab];
  return (
    <>
      {d.zone && <div class="tab-drop-zone" style={{ left: px(d.zone.left), top: px(d.zone.top), width: px(d.zone.width), height: px(d.zone.height) }} />}
      {d.marker && <div class="tab-drop-marker" style={{ left: px(d.marker.left), top: px(d.marker.top), height: px(d.marker.height) }} />}
      <div class="tab-ghost" style={{ left: px(d.x + 10), top: px(d.y + 12) }} aria-hidden="true">
        <Icon />
        {NAMES[d.tab]}
      </div>
    </>
  );
}
