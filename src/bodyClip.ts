// What comments, replies and notes say, on the clipboard: words, script,
// pictures and songs together, copied from one and pasted into another as
// what they are. Other programs get the words, the songs' links and, where
// they take them, the pictures. (Some script by itself goes as lines of
// script as well, to paste into the script: scriptClip.ts.)

import { cleanBody, readBody, textBlock } from "./blocks";
import { dialogOpen, pictureOpen } from "./dialogs";
import { isTextField } from "./dom";
import type { Block } from "./model";
import { linesToText } from "./script";
import { copyAs, selectedAmong, selectedRange, writeClip } from "./scriptClip";

/** Clipboard type for what a comment or note says. */
const BODY_CLIP_TYPE = "application/x-scenery-body";

/** As plain text: the words, the script as on the page, the songs' links. A picture has none. */
const plainText = (body: readonly Block[]) =>
  body
    .map((b) => (b.type === "text" ? b.text : b.type === "script" ? linesToText(b.lines) : b.type === "spotify" ? b.url : ""))
    .filter((t) => t.trim())
    .join("\n\n");

const escaped = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const paragraph = (text: string) => `<p>${escaped(text).replace(/\n/g, "<br>")}</p>`;

/** As a web page has it, for programs that take pictures and links that way. */
export const bodyToHtml = (body: readonly Block[]) =>
  body
    .map((b) => {
      if (b.type === "text") return paragraph(b.text);
      if (b.type === "script") return paragraph(linesToText(b.lines));
      if (b.type === "spotify") return `<p><a href="${escaped(b.url)}">${escaped(b.url)}</a></p>`;
      return `<p><img src="${escaped(b.src)}" alt="${escaped(b.alt)}"></p>`;
    })
    .join("");

/** Put what's copied on the clipboard being copied to. */
export function writeBody(data: DataTransfer, body: readonly Block[]) {
  data.setData(BODY_CLIP_TYPE, JSON.stringify(body));
  if (body.length === 1 && body[0].type === "script") return writeClip(data, body[0].lines);
  const text = plainText(body);
  if (text) data.setData("text/plain", text);
  data.setData("text/html", bodyToHtml(body));
}

/** What's on the clipboard being pasted from, if it was copied from a comment or note here: checked as a file's is, as any web page could have put it there. */
export function readBodyClip(data: DataTransfer): Block[] | null {
  try {
    const body = readBody(JSON.parse(data.getData(BODY_CLIP_TYPE) || "null"));
    return body.length ? body : null;
  } catch {
    return null; // not ours after all
  }
}

/** Copy blocks, as a Copy button does. False if the browser wouldn't. */
export const copyBody = (body: readonly Block[]) => copyAs((data) => writeBody(data, body));

// ---------- What's selected on the page ----------

/** What each part of a comment or note drawn on the page is. */
const drawn = new WeakMap<Element, Block>();
/** The `ref` of what a block's drawn as: it can be copied from there. */
export const draws = (b: Block) => (el: Element | null) => {
  if (el) drawn.set(el, b);
};

/** Whether what's selected has the whole of a picture or a player in it, given what it's drawn as. */
function covers(selected: Range, el: Element): boolean {
  const r = document.createRange();
  r.selectNode(el.querySelector("img, iframe") ?? el);
  return selected.compareBoundaryPoints(Range.START_TO_START, r) <= 0 && selected.compareBoundaryPoints(Range.END_TO_END, r) >= 0;
}

/** What's selected of some text. */
function selectedText(el: Element, selected: Range): string {
  const r = document.createRange();
  r.selectNodeContents(el);
  if (r.compareBoundaryPoints(Range.START_TO_START, selected) < 0) r.setStart(selected.startContainer, selected.startOffset);
  if (r.compareBoundaryPoints(Range.END_TO_END, selected) > 0) r.setEnd(selected.endContainer, selected.endOffset);
  return r.toString();
}

/** What's selected of what the comments and notes say, in order: a picture or a song only whole. */
function selectedBody(margin: Element): Block[] {
  const range = selectedRange();
  if (!range) return [];
  const out: Block[] = [];
  for (const el of margin.querySelectorAll(".body-view > *")) {
    const b = drawn.get(el);
    if (!b || !range.intersectsNode(el)) continue;
    if (b.type === "text") out.push(textBlock(selectedText(el, range)));
    else if (b.type === "script") {
      const lines = selectedAmong(Array.from(el.querySelectorAll(".ln")), b.lines);
      if (lines) out.push({ type: "script", lines });
    } else if (covers(range, el)) out.push(b);
  }
  return cleanBody(out);
}

/** What Ctrl+C copies here; nothing where it's the browser's own to do (just words selected), or something else's. */
function toCopy(): readonly Block[] {
  const open = pictureOpen.peek();
  if (open) return [open];
  const margin = document.querySelector(".side-margin");
  if (!margin || dialogOpen()) return [];
  const body = selectedBody(margin);
  if (body.length) return body.some((b) => b.type !== "text") ? body : [];
  // Nothing selected: the picture that has the keyboard.
  const embed = window.getSelection()?.toString() ? null : document.activeElement?.closest(".block-embed");
  const b = embed && drawn.get(embed);
  return b ? [b] : [];
}

function onCopy(e: ClipboardEvent) {
  if (e.defaultPrevented || !e.clipboardData || isTextField(e.target)) return;
  const body = toCopy();
  if (!body.length) return;
  e.preventDefault();
  // Some of a script, and nothing else, is lines from it: one of them pastes into a comment as words.
  if (body.length === 1 && body[0].type === "script") writeClip(e.clipboardData, body[0].lines);
  else writeBody(e.clipboardData, body);
}

/** A picture or a player with the selection over it says so: the browser marks only text. */
function markSelected() {
  const range = selectedRange();
  for (const el of document.querySelectorAll(range ? ".body-view > .block-embed" : ".block-embed[data-selected]")) {
    el.toggleAttribute("data-selected", !!range && covers(range, el));
  }
}

export function installBodyClipboard() {
  document.addEventListener("copy", onCopy);
  document.addEventListener("selectionchange", markSelected);
}
