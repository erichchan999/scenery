// The Tab menu: with the pointer over the board, Tab opens a small menu
// right there; type to narrow it down, Enter (or a click) adds that thing
// where the pointer was: a card, or (in the timeline) a section.

import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Point } from "../model";
import { board, newActBreak, newScratchCard, newTimelineCard } from "../store";
import { timelineIndexAt } from "../drag";
import type { Area } from "../pointer";
import { composing } from "../dom";
import { scratchSpotAt } from "./Scratch";

/** Where the new thing goes, worked out when the menu opens (so scrolling meanwhile doesn't move it). */
type Target = { area: "scratch"; spot: Point } | { area: "timeline"; index: number };

/** A 16px line drawing, in the text's colour. */
const Icon = ({ children }: { children: ComponentChildren }) => (
  <svg class="add-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
    {children}
  </svg>
);

/** An index card with a couple of lines written on it. */
const CARD_ICON = (
  <Icon>
    <rect x="1.75" y="3" width="12.5" height="10" rx="1.75" />
    <path d="M4.5 6.75h7M4.5 9.5h4.5" />
  </Icon>
);

/** A section as the timeline shows it: its name and a rule across, over its row of scenes. */
const SECTION_ICON = (
  <Icon>
    <rect x="1.5" y="1.75" width="6" height="2.5" rx="0.75" fill="currentColor" stroke="none" />
    <path d="M9.25 3h5.25" />
    <rect x="1.75" y="7" width="5.5" height="6.75" rx="1.25" />
    <rect x="8.75" y="7" width="5.5" height="6.75" rx="1.25" />
  </Icon>
);

interface Item {
  name: string;
  icon: ComponentChildren;
  /** Other words it's found by. */
  also: string[];
  /** Where it can go. */
  areas: Area[];
  add: (t: Target) => void;
}

const ITEMS: Item[] = [
  {
    name: "Card",
    icon: CARD_ICON,
    also: ["scene", "note", "beat", "idea"],
    areas: ["timeline", "scratch"],
    add: (t) => (t.area === "scratch" ? newScratchCard(t.spot) : newTimelineCard(t.index)),
  },
  {
    name: "Section",
    icon: SECTION_ICON,
    also: ["act", "break", "divider", "chapter", "sequence"],
    areas: ["timeline"], // sections only go in the timeline
    add: (t) => t.area === "timeline" && newActBreak(t.index),
  },
];

const AREA_NAMES: Record<Area, string> = { timeline: "the timeline", scratch: "the scratch area" };

/**
 * How well an item matches what's typed: 0 its name starts with it, 1 its
 * name has it, 2 another word for it has it; -1 not at all.
 */
function rank(item: Item, query: string) {
  const q = query.trim().toLowerCase();
  const name = item.name.toLowerCase();
  if (name.startsWith(q)) return 0;
  if (name.includes(q)) return 1;
  return item.also.some((w) => w.includes(q)) ? 2 : -1;
}

/** The things that can go in `area` matching what's typed, best first (as listed, when as good). */
export function matching(query: string, area: Area): Item[] {
  return ITEMS.filter((i) => i.areas.includes(area) && rank(i, query) >= 0).sort((a, b) => rank(a, query) - rank(b, query));
}

/** With nothing to offer here: what's typed matches something that goes somewhere else. */
function onlyElsewhere(query: string, area: Area): string | null {
  const item = ITEMS.find((i) => !i.areas.includes(area) && rank(i, query) >= 0);
  return item ? `${item.name} only goes in ${item.areas.map((a) => AREA_NAMES[a]).join(" or ")}` : null;
}

const addMenu = signal<{ at: Point; target: Target } | null>(null);

/** Open the menu at `at` (a point in the window), over the given area. */
export function openAddMenu(at: Point, area: Area) {
  const target: Target = area === "scratch" ? { area, spot: scratchSpotAt(at) } : { area, index: timelineIndexAt(at) };
  addMenu.value = { at, target };
}

export const closeAddMenu = () => (addMenu.value = null);

/**
 * The area a new thing would go into, for a point in the window: the
 * timeline or the scratch area, if that's what is there, not something
 * over it (like the open File menu) or either one's header and buttons
 * (where a double-click adds nothing either).
 */
export function addAreaAt(p: Point): Area | null {
  const under = document.elementFromPoint(p.x, p.y);
  if (under?.closest(".scratch .viewport")) return "scratch";
  if (under?.closest(".pane.timeline") && !under.closest(".pane-head")) return "timeline";
  return null;
}

/** Space kept between the menu and the window's edges. */
const EDGE = 8;

export function AddMenu() {
  const open = addMenu.value;
  return open ? <Menu at={open.at} target={open.target} /> : null;
}

function Menu({ at, target }: { at: Point; target: Target }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const items = matching(query, target.area);
  const current = Math.min(active, items.length - 1);

  // At the pointer, but inside the window: above it if there's no room below.
  const [pos, setPos] = useState(at);
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    const left = Math.max(EDGE, Math.min(at.x, innerWidth - r.width - EDGE));
    const top = at.y + r.height + EDGE <= innerHeight ? at.y : Math.max(EDGE, at.y - r.height);
    setPos({ x: left, y: top });
    input.current!.focus();
  }, [at]);

  // Pressing anywhere else closes it (and does what that press does), and
  // so does the wheel: scrolled or zoomed, the board under it isn't the spot
  // it would add to any more. So does the board changing under it, as when
  // another board is opened.
  const opened = useRef(board.value);
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) closeAddMenu();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", away, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", away, true);
      closeAddMenu(); // leaving the board with it open: don't come back to it
    };
  }, []);
  useEffect(() => {
    if (board.value !== opened.current) closeAddMenu();
  }, [board.value]);

  const choose = (item: Item | undefined) => {
    if (!item) return;
    closeAddMenu();
    item.add(target);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (composing(e)) return;
    const n = items.length;
    const step = (by: number) => n && setActive((current + by + n) % n);
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) step(1);
    else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) step(-1);
    else if (e.key === "Enter") choose(items[current]);
    else if (e.key === "Escape") closeAddMenu();
    else return;
    e.preventDefault();
  };

  const where = AREA_NAMES[target.area];
  return (
    <div
      ref={ref}
      class="add-menu"
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      role="dialog"
      aria-label={`Add to ${where}`}
      // A press anywhere in it but the search box mustn't take the focus from the box.
      onMouseDown={(e) => e.target !== input.current && e.preventDefault()}
    >
      <input
        ref={input}
        class="add-search"
        role="combobox"
        aria-label="Search what to add"
        aria-expanded="true"
        aria-controls="add-menu-list"
        aria-activedescendant={items.length ? `add-item-${current}` : undefined}
        placeholder="Search"
        autocomplete="off"
        spellcheck={false}
        value={query}
        onInput={(e) => {
          setQuery(e.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul id="add-menu-list" role="listbox" aria-label="What to add">
        {items.map((item, i) => (
          <li
            key={item.name}
            id={`add-item-${i}`}
            role="option"
            aria-selected={i === current}
            class={i === current ? "active" : undefined}
            onMouseMove={() => i !== current && setActive(i)}
            onClick={() => choose(item)}
          >
            {item.name}
            {item.icon}
          </li>
        ))}
        {items.length === 0 && <li class="add-none">{onlyElsewhere(query, target.area) ?? "Nothing called that yet"}</li>}
      </ul>
    </div>
  );
}
