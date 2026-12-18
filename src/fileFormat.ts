// The project file on disk: readable JSON. See SCOPE.md, "File format".
//
// Loading is forgiving about small inconsistencies (they're repaired, and no
// card or line of the script is ever dropped) but refuses anything that
// isn't one of our projects.

import {
  COLORS,
  TITLE_PAGE_FIELDS,
  UNTITLED,
  emptyTitlePage,
  type Board,
  type Card,
  type ColorName,
  type Point,
  type Tab,
  type TimelineItem,
  type TitlePage,
} from "./model";
import { DEFAULT_SIDE_SPLIT, DEFAULT_SPLIT, clampScriptZoom, clampSideSplit, clampSplit, clampZoom } from "./geometry";
import { emptyScript, readScript } from "./script";
import { APP_NAME } from "./appName";
import { ONE_GROUP, readGroups, type Groups } from "./tabs";

const FORMAT = "scenery";
/**
 * 4: the script has a title page (the app before that would drop it).
 * 3: a project has a script too (the app before that would drop it).
 * 2: a card is one `text` (it was a `heading` and a `summary`).
 * The app before each change can't open files from after it.
 */
const VERSION = 4;
export const FILE_EXTENSION = ".scenery";

/** View state saved alongside the project. */
export interface SavedView {
  split: number;
  /** Where the scratch area is looking. */
  pan: Point;
  zoom: number;
  /** How big the timeline's cards are drawn: 1 is 100%. */
  timelineZoom: number;
  /** The tab it was on (side by side, the one being worked in). */
  tab: Tab;
  /** How the tabs were arranged: in one group, or side by side. */
  groups: Groups;
  /** Side by side: the left side's share of the width. */
  sideSplit: number;
  /** How big the script's page is drawn: 1 is 100%. */
  scriptZoom: number;
}

export const DEFAULT_VIEW: SavedView = { split: DEFAULT_SPLIT, pan: { x: 24, y: 44 }, zoom: 1, timelineZoom: 1, tab: "cards", groups: ONE_GROUP, sideSplit: DEFAULT_SIDE_SPLIT, scriptZoom: 1 };

/** A file that can't be loaded; the message is shown to the user as is. */
export class BoardFileError extends Error {}

export function emptyBoard(title: string): Board {
  return { title, cards: {}, timeline: [], scratch: {}, script: emptyScript(), titlePage: emptyTitlePage() };
}

/** "Heist.scenery" → "Heist". */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.scenery$/i, "").trim();
  return base || UNTITLED;
}

/**
 * "Heist" → "Heist.scenery" (or another extension: an export), leaving out
 * characters a file name can't have (on Windows, the strictest).
 */
export function fileNameFromTitle(title: string, extension = FILE_EXTENSION): string {
  const base = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  // By characters, not UTF-16 units: a cut mustn't split an emoji in two.
  const short = Array.from(base).slice(0, 120).join("").trim();
  return (short || UNTITLED) + extension;
}

const round = (n: number) => Math.round(n * 100) / 100;

const GROUPS = "(groups)";

export function serialize(board: Board, view: SavedView): string {
  const file = {
    format: FORMAT,
    version: VERSION,
    title: board.title,
    cards: board.cards,
    timeline: board.timeline,
    scratch: board.scratch,
  };
  const savedView = {
    split: round(view.split),
    pan: { x: round(view.pan.x), y: round(view.pan.y) },
    zoom: round(view.zoom),
    timelineZoom: round(view.timelineZoom),
    tab: view.tab,
    groups: GROUPS, // written on one line, below
    sideSplit: round(view.sideSplit),
    scriptZoom: round(view.scriptZoom),
  };
  // The script one line of it per line of the file, so it reads (and compares) like a script.
  const script = board.script.map((l) => `    { "type": ${JSON.stringify(l.type)}, "text": ${JSON.stringify(l.text)} }`).join(",\n");
  const titlePage = JSON.stringify(board.titlePage, null, 2).replace(/\n/g, "\n  ");
  const head = JSON.stringify(file, null, 2).slice(0, -2); // without its closing "\n}"
  const viewText = JSON.stringify(savedView, null, 2)
    .replace(/\n/g, "\n  ")
    .replace(JSON.stringify(GROUPS), () => JSON.stringify(view.groups).replace(/,/g, ", "));
  return `${head},\n  "script": [\n${script}\n  ],\n  "titlePage": ${titlePage},\n  "view": ${viewText}\n}\n`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/**
 * A card as saved, in a file or a copy on the clipboard. Version 1 gave a
 * card a heading and a summary: they become its text's first line and the rest.
 */
export function readCard(c: Record<string, unknown>): Card {
  const color = COLORS.includes(c.color as ColorName) ? (c.color as ColorName) : null;
  const text = typeof c.text === "string" ? c.text : [str(c.heading), str(c.summary)].filter((part) => part.trim()).join("\n");
  return { text, color };
}

/**
 * An id that's also the name of something every object has ("constructor",
 * "__proto__"...) would be mistaken for it when looking cards up. Such ids
 * get a "~" added, the same way everywhere, so references still match.
 */
const safeId = (id: string): string => (id in Object.prototype ? safeId(`${id}~`) : id);

/** A title page as saved, forgivingly: whatever isn't text is left empty. */
export function readTitlePage(data: unknown): TitlePage {
  const t = emptyTitlePage();
  if (isObject(data)) for (const k of TITLE_PAGE_FIELDS) t[k] = str(data[k]).replace(/\r\n?/g, "\n");
  return t;
}

/** A board file's contents, read. */
export interface BoardFile {
  board: Board;
  view: SavedView;
}

/** A file being opened: as parseBoardFile, except that an empty file (one a save never reached, say) is an empty board. */
export function loadBoardFile(text: string, fileName: string): BoardFile {
  return text.trim() === "" ? { board: emptyBoard(titleFromFileName(fileName)), view: DEFAULT_VIEW } : parseBoardFile(text);
}

export function parseBoardFile(text: string): BoardFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BoardFileError(`This file isn't a ${APP_NAME} project: it isn't valid JSON.`);
  }
  if (!isObject(data) || data.format !== FORMAT) throw new BoardFileError(`This file isn't a ${APP_NAME} project.`);
  if (typeof data.version !== "number") throw new BoardFileError(`This file isn't a ${APP_NAME} project: it has no version number.`);
  if (data.version > VERSION) {
    throw new BoardFileError(`This project was saved by a newer version of ${APP_NAME} and can't be opened here.`);
  }

  const cards: Record<string, Card> = {};
  for (const [raw, c] of Object.entries(isObject(data.cards) ? data.cards : {})) {
    if (isObject(c)) cards[safeId(raw)] = readCard(c);
  }

  // Each card in at most one place; unknown references dropped.
  const seen = new Set<string>();
  const timeline: TimelineItem[] = [];
  for (const item of Array.isArray(data.timeline) ? data.timeline : []) {
    if (!isObject(item) || typeof item.id !== "string") continue;
    const id = safeId(item.id);
    if (seen.has(id)) continue;
    if (item.type === "card" && id in cards) timeline.push({ type: "card", id });
    else if (item.type === "divider" && !(id in cards)) timeline.push({ type: "divider", id, label: str(item.label) });
    else continue;
    seen.add(id);
  }

  const scratch: Record<string, Point> = {};
  for (const [raw, p] of Object.entries(isObject(data.scratch) ? data.scratch : {})) {
    const id = safeId(raw);
    if (!(id in cards) || seen.has(id) || !isObject(p)) continue;
    scratch[id] = { x: num(p.x, 0), y: num(p.y, 0) };
    seen.add(id);
  }

  // A card that's nowhere would be lost: put it in a column right of the rest.
  const stray = Object.keys(cards).filter((id) => !seen.has(id));
  if (stray.length) {
    const right = Math.max(0, ...Object.values(scratch).map((p) => p.x + 240));
    stray.forEach((id, i) => (scratch[id] = { x: right, y: 40 + i * 150 }));
  }

  const v = isObject(data.view) ? data.view : {};
  const pan = isObject(v.pan) ? v.pan : {};
  // Boards from before the script open on their cards.
  const tab: Tab = v.tab === "script" ? "script" : "cards";
  const view: SavedView = {
    split: clampSplit(num(v.split, DEFAULT_VIEW.split)),
    pan: { x: num(pan.x, DEFAULT_VIEW.pan.x), y: num(pan.y, DEFAULT_VIEW.pan.y) },
    zoom: clampZoom(num(v.zoom, DEFAULT_VIEW.zoom)),
    // Boards saved before the timeline could zoom have none: 100%.
    timelineZoom: clampZoom(num(v.timelineZoom, DEFAULT_VIEW.timelineZoom)),
    tab,
    groups: readGroups(v.groups),
    sideSplit: clampSideSplit(num(v.sideSplit, DEFAULT_VIEW.sideSplit)),
    scriptZoom: clampScriptZoom(num(v.scriptZoom, DEFAULT_VIEW.scriptZoom)),
  };

  const board = {
    title: str(data.title).trim() || UNTITLED,
    cards,
    timeline,
    scratch,
    script: readScript(data.script),
    titlePage: readTitlePage(data.titlePage),
  };
  return { board, view };
}
