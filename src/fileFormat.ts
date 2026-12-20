// The project file on disk: readable JSON. See SCOPE.md, "File format".
//
// Loading is forgiving about small inconsistencies (they're repaired, and no
// card or line of the script is ever dropped) but refuses anything that
// isn't one of our projects.

import {
  COLORS,
  COMMENT_STATUSES,
  TITLE_PAGE_FIELDS,
  UNTITLED,
  emptyTitlePage,
  type Block,
  type Board,
  type Card,
  type ColorName,
  type Comment,
  type CommentStatus,
  type Draft,
  type Note,
  type Person,
  type Point,
  type Reply,
  type Tab,
  type TimelineItem,
  type TitlePage,
} from "./model";
import { DEFAULT_SIDE_SPLIT, DEFAULT_SPLIT, clampScriptZoom, clampSideSplit, clampSplit, clampZoom } from "./geometry";
import { clampPos, comparePos, readScript, type Pos, type Script, type ScriptLine } from "./script";
import { FIRST_DRAFT, draftNumberName, firstDraft } from "./drafts";
import { wholeElement } from "./anchors";
import { cleanBody, readBody, readLines, textBody } from "./blocks";
import { APP_NAME } from "./appName";
import { ONE_GROUP, readGroups, type Groups } from "./tabs";

const FORMAT = "scenery";
/**
 * 5: the script has drafts, and notes and comments on them (the app before that would drop them).
 * 4: the script has a title page (the app before that would drop it).
 * 3: a project has a script too (the app before that would drop it).
 * 2: a card is one `text` (it was a `heading` and a `summary`).
 * The app before each change can't open files from after it.
 */
const VERSION = 5;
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
  /** The draft being worked on. */
  draft: string;
}

export const DEFAULT_VIEW: SavedView = {
  split: DEFAULT_SPLIT,
  pan: { x: 24, y: 44 },
  zoom: 1,
  timelineZoom: 1,
  tab: "cards",
  groups: ONE_GROUP,
  sideSplit: DEFAULT_SIDE_SPLIT,
  scriptZoom: 1,
  draft: FIRST_DRAFT,
};

/** A file that can't be loaded; the message is shown to the user as is. */
export class BoardFileError extends Error {}

/** A new project: no cards, and a first draft with an empty script. `made`: when (ISO 8601), if it's being made now. */
export function emptyBoard(title: string, made = ""): Board {
  return { title, cards: {}, timeline: [], scratch: {}, drafts: [firstDraft(undefined, undefined, made)], people: {}, deleted: [] };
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

const quoted = (v: string) => JSON.stringify(v);
/** A line of the script as a line of the file, so a script reads (and compares) like one. */
const lineText = (l: ScriptLine) => `{ "type": ${quoted(l.type)}, "text": ${quoted(l.text)}${l.style ? `, "style": ${quoted(l.style)}` : ""} }`;
/** Items over several lines of the file, one to a line, indented to sit where they go. */
const items = (rows: string[], indent: string) => (rows.length ? `[\n${rows.map((r) => `${indent}  ${r}`).join(",\n")}\n${indent}]` : "[]");
const linesText = (lines: readonly ScriptLine[], indent: string) => items(lines.map(lineText), indent);
/** Fields of an object, one to a line. */
const fields = (rows: string[], indent: string) => `{\n${rows.map((r) => `${indent}  ${r}`).join(",\n")}\n${indent}}`;
/** An object on one line: { "a": 1, "b": "two" }. */
function oneLine(o: object) {
  const entries = Object.entries(o);
  return entries.length ? `{ ${entries.map(([k, v]) => `${quoted(k)}: ${JSON.stringify(v)}`).join(", ")} }` : "{}";
}
/** Anything else as JSON over several lines, indented to sit where it goes. */
const block = (v: unknown, indent: string) => JSON.stringify(v, null, 2).replace(/\n/g, `\n${indent}`);
const posText = (p: Pos) => `[${p.line}, ${p.offset}]`;

/** A block of what a comment, reply or note says: on a line of its own, a script's lines one to a line. */
function blockText(b: Block, indent: string): string {
  if (b.type === "script") return `{ "type": "script", "lines": ${linesText(b.lines, indent)} }`;
  return oneLine(b);
}

const bodyText = (body: readonly Block[], indent: string) =>
  items(
    body.map((b) => blockText(b, `${indent}  `)),
    indent,
  );

function noteText(n: Note, indent: string): string {
  const inner = `${indent}  `;
  return fields(
    [
      `"id": ${quoted(n.id)}`,
      `"by": ${quoted(n.by)}`,
      `"at": ${quoted(n.at)}`,
      `"changed": ${quoted(n.changed)}`,
      `"element": ${n.element}`,
      `"from": ${posText(n.from)}`,
      `"to": ${posText(n.to)}`,
      `"quote": ${quoted(n.quote)}`,
      `"body": ${bodyText(n.body, inner)}`,
    ],
    indent,
  );
}

function commentText(c: Comment, indent: string): string {
  const inner = `${indent}  `;
  return fields(
    [
      `"id": ${quoted(c.id)}`,
      `"by": ${quoted(c.by)}`,
      `"at": ${quoted(c.at)}`,
      `"changed": ${quoted(c.changed)}`,
      `"status": ${quoted(c.status)}`,
      `"note": ${c.note === null ? "null" : quoted(c.note)}`,
      `"from": ${posText(c.from)}`,
      `"to": ${posText(c.to)}`,
      `"quote": ${quoted(c.quote)}`,
      `"body": ${bodyText(c.body, inner)}`,
      `"replies": ${items(
        c.replies.map((r) =>
          fields(
            [`"id": ${quoted(r.id)}`, `"by": ${quoted(r.by)}`, `"at": ${quoted(r.at)}`, `"changed": ${quoted(r.changed)}`, `"body": ${bodyText(r.body, `${inner}    `)}`],
            `${inner}  `,
          ),
        ),
        inner,
      )}`,
    ],
    indent,
  );
}

function draftText(d: Draft, indent: string): string {
  const inner = `${indent}  `;
  return fields(
    [
      `"id": ${quoted(d.id)}`,
      `"name": ${quoted(d.name)}`,
      `"made": ${quoted(d.made)}`,
      `"from": ${d.from === null ? "null" : quoted(d.from)}`,
      `"by": ${quoted(d.by)}`,
      ...(d.locked ? [`"locked": true`] : []),
      `"edits": ${oneLine(d.edits)}`,
      `"titlePage": ${block(d.titlePage, inner)}`,
      `"script": ${linesText(d.script, inner)}`,
      `"notes": ${items(
        d.notes.map((n) => noteText(n, `${inner}  `)),
        inner,
      )}`,
      `"comments": ${items(
        d.comments.map((c) => commentText(c, `${inner}  `)),
        inner,
      )}`,
    ],
    indent,
  );
}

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
    draft: view.draft,
  };
  const head = JSON.stringify(file, null, 2).slice(0, -2); // without its closing "\n}"
  const drafts = items(
    board.drafts.map((d) => draftText(d, "    ")),
    "  ",
  );
  const people = Object.keys(board.people).length ? block(board.people, "  ") : "{}";
  const deleted = `[${board.deleted.map(quoted).join(", ")}]`;
  const viewText = block(savedView, "  ").replace(quoted(GROUPS), () => JSON.stringify(view.groups).replace(/,/g, ", "));
  return `${head},\n  "drafts": ${drafts},\n  "people": ${people},\n  "deleted": ${deleted},\n  "view": ${viewText}\n}\n`;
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

/** An id that's text, never used twice in one list: one that's missing or taken gets one made from its place. */
function uniqueId(raw: unknown, seen: Set<string>, fallback: string): string {
  let id = typeof raw === "string" && raw.trim() ? raw : fallback;
  while (seen.has(id)) id += "~";
  seen.add(id);
  return id;
}

/** A place as saved, [line, offset], kept inside the script. */
function readPos(data: unknown, lines: Script): Pos {
  const [line, offset] = Array.isArray(data) ? data : [];
  return clampPos(lines, { line: Math.floor(num(line, 0)), offset: Math.floor(num(offset, 0)) });
}

/**
 * What a comment, reply or note says. One from before comments said more
 * than text had `text`, and a suggested edit its `suggestion`: its lines,
 * now some script in it.
 */
function readSaid(o: Record<string, unknown>): Block[] {
  if (Array.isArray(o.body)) return readBody(o.body);
  const body = textBody(str(o.text).replace(/\r\n?/g, "\n"));
  const lines: ScriptLine[] = Array.isArray(o.suggestion) ? readLines(o.suggestion) : [];
  return cleanBody(lines.length ? [...body, { type: "script", lines }] : body);
}

function readReplies(data: unknown): Reply[] {
  const seen = new Set<string>();
  return (Array.isArray(data) ? data : []).filter(isObject).map((r, i) => {
    const at = str(r.at);
    return { id: uniqueId(r.id, seen, `r${i + 1}`), by: str(r.by), at, changed: str(r.changed) || at, body: readSaid(r) };
  });
}

/** The ends of something on the script, in order and kept inside it. */
function readRange(o: Record<string, unknown>, lines: Script): { from: Pos; to: Pos } {
  const from = readPos(o.from, lines);
  const to = readPos(o.to, lines);
  return comparePos(from, to) > 0 ? { from: to, to: from } : { from, to };
}

/** Notes as saved, each kept on its draft's script. */
function readNotes(data: unknown, lines: Script): Note[] {
  const seen = new Set<string>();
  return (Array.isArray(data) ? data : []).filter(isObject).map((n, i) => {
    const at = str(n.at);
    const note: Note = {
      id: uniqueId(n.id, seen, `n${i + 1}`),
      by: str(n.by),
      at,
      changed: str(n.changed) || at,
      element: n.element === true,
      ...readRange(n, lines),
      quote: str(n.quote).replace(/\r\n?/g, "\n"),
      body: readSaid(n),
    };
    return wholeElement(note, lines);
  });
}

/**
 * Comments as saved, each kept on its draft's script or one of its notes.
 * One on a note that isn't there is kept, on nothing. A suggested edit
 * taken or not (from before comments were only resolved) is resolved.
 */
function readComments(data: unknown, lines: Script, notes: readonly Note[]): Comment[] {
  const seen = new Set<string>();
  return (Array.isArray(data) ? data : []).filter(isObject).map((c, i) => {
    const at = str(c.at);
    const status: CommentStatus = COMMENT_STATUSES.includes(c.status as CommentStatus) ? (c.status as CommentStatus) : c.status === "accepted" || c.status === "rejected" ? "resolved" : "open";
    const note = typeof c.note === "string" && notes.some((n) => n.id === c.note) ? c.note : null;
    const range = readRange(c, lines);
    return {
      id: uniqueId(c.id, seen, `k${i + 1}`),
      by: str(c.by),
      at,
      changed: str(c.changed) || at,
      note,
      ...(typeof c.note === "string" && note === null ? { from: range.from, to: range.from } : range),
      quote: str(c.quote).replace(/\r\n?/g, "\n"),
      body: readSaid(c),
      status,
      replies: readReplies(c.replies),
    };
  });
}

/** Changes to a draft's text by copy: whole numbers, none below zero. */
function readEdits(data: unknown): Record<string, number> {
  const edits: Record<string, number> = {};
  if (isObject(data)) for (const [copy, n] of Object.entries(data)) if (typeof n === "number" && Number.isFinite(n) && n > 0) edits[safeId(copy)] = Math.floor(n);
  return edits;
}

/**
 * The drafts, forgivingly; at least one. A file from before drafts (or with
 * none that can be read) has one, made of the script and title page it has.
 */
function readDrafts(data: Record<string, unknown>): Draft[] {
  const seen = new Set<string>();
  const drafts = (Array.isArray(data.drafts) ? data.drafts : []).filter(isObject).map((d, i): Draft => {
    const script = readScript(d.script);
    const notes = readNotes(d.notes, script);
    return {
      id: uniqueId(d.id, seen, i === 0 ? FIRST_DRAFT : `d${i + 1}`),
      name: str(d.name).trim() || draftNumberName(i + 1),
      made: str(d.made),
      from: typeof d.from === "string" ? d.from : null,
      by: str(d.by),
      edits: readEdits(d.edits),
      script,
      titlePage: readTitlePage(d.titlePage),
      notes,
      comments: readComments(d.comments, script, notes),
      ...(d.locked === true ? { locked: true } : {}),
    };
  });
  return drafts.length ? drafts : [firstDraft(readScript(data.script), readTitlePage(data.titlePage))];
}

/** Everyone who made something, by id; each a name (everyone is "Guest" for now). */
function readPeople(data: unknown): Record<string, Person> {
  const people: Record<string, Person> = {};
  if (isObject(data)) for (const [id, p] of Object.entries(data)) if (isObject(p)) people[safeId(id)] = { name: str(p.name) };
  return people;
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

  const drafts = readDrafts(data);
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
    // Without one (or one that's gone), the newest.
    draft: drafts.some((d) => d.id === v.draft) ? (v.draft as string) : drafts[drafts.length - 1].id,
  };

  const board: Board = {
    title: str(data.title).trim() || UNTITLED,
    cards,
    timeline,
    scratch,
    drafts,
    people: readPeople(data.people),
    deleted: Array.isArray(data.deleted) ? [...new Set(data.deleted.filter((id): id is string => typeof id === "string"))] : [],
  };
  return { board, view };
}
