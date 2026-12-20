// The project as it is saved to disk: its cards (the Cards tab) and its
// script (the Script tab), which have nothing to do with each other. See
// SCOPE.md, "File format".

import type { Pos, ScriptLine } from "./script";

export type CardId = string;

export const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const;
export type ColorName = (typeof COLORS)[number];

export interface Card {
  /** What's written on it, line breaks and all. */
  text: string;
  color: ColorName | null;
}

export type TimelineItem =
  | { type: "card"; id: CardId }
  | { type: "divider"; id: string; label: string };

export interface Point {
  x: number;
  y: number;
}

/**
 * The script's title page. Its title is the project's own; the rest goes
 * round it as on any screenplay's: the credit and who wrote it under the
 * title, the draft at the bottom right, contact details at the bottom left.
 */
export interface TitlePage {
  /** "Written by" when empty; or "Screenplay by", "Story by"... */
  credit: string;
  /** Who wrote it, a name to a line. */
  authors: string;
  /** "Based on the novel by...". */
  source: string;
  /** "Second draft", a date. */
  draft: string;
  /** Name, address, phone, email, agent: a line each. */
  contact: string;
}

export const TITLE_PAGE_FIELDS = ["credit", "authors", "source", "draft", "contact"] as const;

export const DEFAULT_CREDIT = "Written by";

export const emptyTitlePage = (): TitlePage => ({ credit: "", authors: "", source: "", draft: "", contact: "" });

/** Something's written on it (more than a credit): the script prints and exports with a title page. */
export const hasTitlePage = (t: TitlePage) => [t.authors, t.source, t.draft, t.contact].some((s) => s.trim() !== "");

/**
 * Someone who made a draft, a comment or a reply. There are no accounts
 * yet: each browser is someone, with an id of its own, and everyone shows
 * as "Guest". An account will fill this in.
 */
export interface Person {
  name: string;
}

/** What everyone is called until there are accounts. */
export const GUEST = "Guest";

/**
 * A part of what a comment, a reply or a note says: some text; some lines
 * of script, elements and all (a change suggested, a scene sketched); a
 * picture, kept in the project itself; a song or playlist on Spotify.
 */
export type Block =
  | { type: "text"; text: string }
  | { type: "script"; lines: readonly ScriptLine[] }
  | { type: "image"; src: string; alt: string; width: number; height: number }
  | { type: "spotify"; url: string };

export type BlockType = Block["type"];

/** Where a comment stands: still to deal with, or dealt with. */
export type CommentStatus = "open" | "resolved";
export const COMMENT_STATUSES: readonly CommentStatus[] = ["open", "resolved"];

/** An answer to a comment. */
export interface Reply {
  id: string;
  /** Who wrote it: a key of the project's `people`. */
  by: string;
  /** When it was written, and last changed (ISO 8601). */
  at: string;
  changed: string;
  body: readonly Block[];
}

/**
 * A comment on part of a draft's script, as in a shared document: on the
 * text from `from` to `to`, which follows the text as it's edited. Or on
 * one of the draft's notes, all of it.
 */
export interface Comment {
  id: string;
  by: string;
  at: string;
  /** When what it says or its status last changed: importing a draft from another copy keeps the later. */
  changed: string;
  /** On a note (its id), rather than on the script's text. */
  note: string | null;
  from: Pos;
  to: Pos;
  /** The text it was put on, for when that's been deleted. */
  quote: string;
  body: readonly Block[];
  status: CommentStatus;
  replies: readonly Reply[];
}

/**
 * The writer's own note beside the script: what goes with it but isn't in
 * it (a picture of a place, a song for a scene, an idea for later). On some
 * of the text, or on a whole element of it (a scene heading, a speech),
 * which it follows as the script is written.
 */
export interface Note {
  id: string;
  by: string;
  at: string;
  changed: string;
  /** On the whole element `from` is in, rather than on the text from `from` to `to`. */
  element: boolean;
  from: Pos;
  to: Pos;
  /** The text it was put on, for when that's been deleted. */
  quote: string;
  body: readonly Block[];
}

/**
 * One draft of the script. Every draft can be changed, the older ones too:
 * a draft is a copy to come back to and compare, not a locked record.
 */
export interface Draft {
  id: string;
  /** "Draft 2", "Studio notes"... */
  name: string;
  /** When it was made (ISO 8601). */
  made: string;
  /** The draft it was copied from. */
  from: string | null;
  /** Who made it. */
  by: string;
  /**
   * How many changes each copy of the project has made to its text (a copy:
   * the project as kept in one browser). Importing a draft from another copy
   * tells from this whether that copy changed the text too.
   */
  edits: Readonly<Record<string, number>>;
  /** The screenplay, line by line: always at least one line. */
  script: readonly ScriptLine[];
  titlePage: TitlePage;
  notes: readonly Note[];
  comments: readonly Comment[];
  /**
   * Locked in stone: its script, title page and notes can't be changed
   * until it's unlocked; it can still be commented on.
   */
  locked?: boolean;
}

/** A project. The code calls it a board, from when there were only cards. */
export interface Board {
  title: string;
  cards: Record<CardId, Card>;
  /** Story order: scenes, and the dividers between them (sections, on screen: an act, a sequence...). */
  timeline: TimelineItem[];
  /** Cards loose in the scratch area, by top-left corner in world units. */
  scratch: Record<CardId, Point>;
  /** The script's drafts, oldest first: always at least one. */
  drafts: readonly Draft[];
  /** Everyone who made a draft, a comment or a reply, by id. */
  people: Readonly<Record<string, Person>>;
  /** Drafts, notes, comments and replies deleted here, by id: importing a draft from another copy doesn't bring them back. */
  deleted: readonly string[];
}

// The layout sizes below reach styles.css as CSS variables (see main.tsx).

/** Size of a card in the scratch area at 100% zoom. */
export const SCRATCH_CARD = { w: 200, h: 132 };

/** Size of a card in the timeline. */
export const TIMELINE_CARD = { w: 176, h: 112 };

/** Space between cards in the timeline. */
export const TIMELINE_GAP = 10;

/** What an empty board title, or a card with nothing written on it, shows as. */
export const UNTITLED = "Untitled";

/** What a divider with no name shows as. */
export const UNTITLED_DIVIDER = "Untitled section";

/** A divider's name as shown: one that's only spaces would be a blank, hard to find and click. */
export const dividerName = (label: string) => (label.trim() ? label : UNTITLED_DIVIDER);

/** Scene number (1..N) of each card in the timeline, counting straight through the acts. */
export function sceneNumbers(timeline: TimelineItem[]): Map<CardId, number> {
  const numbers = new Map<CardId, number>();
  for (const item of timeline) if (item.type === "card") numbers.set(item.id, numbers.size + 1);
  return numbers;
}

/** The project's two tabs: its cards, and its script. */
export type Tab = "cards" | "script";
export const TABS: readonly Tab[] = ["cards", "script"];
