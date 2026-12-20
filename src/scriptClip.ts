// Lines of script on the clipboard, elements and all: copied from the
// script, from the script in a comment or a note, or from a draft being
// compared, and pasted into any of them as lines that keep their elements
// (or into another program, as text that reads as it would on the page).

import { comparePos, lineOf, linesToText, readScript, slice, type Pos, type Script, type ScriptLine } from "./script";

/** Lines copied from a script here: pasted back into one, they keep their elements. */
export const SCRIPT_CLIP_TYPE = "application/x-scenery-script";

/** Put lines on the clipboard being copied to. */
export function writeClip(data: DataTransfer, lines: Script) {
  data.setData("text/plain", linesToText(lines));
  data.setData(SCRIPT_CLIP_TYPE, JSON.stringify(lines.map((l) => lineOf(l.type, l.text, l.style))));
}

/** The lines on the clipboard being pasted from, if they were copied from a script here. */
export function readClip(data: DataTransfer): ScriptLine[] | null {
  try {
    const v: unknown = JSON.parse(data.getData(SCRIPT_CLIP_TYPE) || "null");
    if (Array.isArray(v) && v.length) return readScript(v);
  } catch {
    // Not ours after all.
  }
  return null;
}

/** Copy lines, as a Copy button does: what Ctrl+C on them would put on the clipboard. False if the browser wouldn't. */
export function copyLines(lines: Script): boolean {
  let done = false;
  const onCopy = (e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    writeClip(e.clipboardData, lines);
    done = true;
  };
  document.addEventListener("copy", onCopy, true);
  try {
    document.execCommand("copy");
  } catch {
    // Not allowed here: done stays false.
  } finally {
    document.removeEventListener("copy", onCopy, true);
  }
  return done;
}

/**
 * Where a point on the page is among the lines of a script drawn there
 * (`els[i]` showing line i, its text as typed): in one, or, between them,
 * at the start of the next one (the end of the last, after them all).
 */
function posAmong(els: readonly (Element | undefined)[], lines: Script, node: Node, offset: number): Pos | null {
  let last = -1;
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (!el) continue;
    if (el === node || el.contains(node)) {
      const r = document.createRange();
      r.setStart(el, 0);
      r.setEnd(node, offset);
      return { line: i, offset: Math.min(r.toString().length, lines[i]?.text.length ?? 0) };
    }
    const r = document.createRange();
    r.selectNode(el);
    if (r.comparePoint(node, offset) < 0) return { line: i, offset: 0 };
    last = i;
  }
  return last < 0 ? null : { line: last, offset: lines[last]?.text.length ?? 0 };
}

/** The lines selected on the page among those of a script drawn there (see posAmong), as lines; null if none of them are. */
export function selectedAmong(els: readonly (Element | undefined)[], lines: Script): ScriptLine[] | null {
  const s = window.getSelection();
  if (!s || s.rangeCount === 0 || s.isCollapsed) return null;
  const r = s.getRangeAt(0);
  const start = posAmong(els, lines, r.startContainer, r.startOffset);
  const end = posAmong(els, lines, r.endContainer, r.endOffset);
  if (!start || !end || comparePos(start, end) >= 0) return null;
  return slice(lines, start, end);
}

/**
 * Ctrl+C on a script drawn as `.ln` lines inside `root` (one for each
 * line, in order; or `els`, where `els[i]` shows line i, if not all are
 * drawn): the lines selected, elements and all.
 */
export function copyFrom(e: ClipboardEvent, root: Element, lines: Script, els?: readonly (Element | undefined)[]) {
  if (!e.clipboardData) return;
  const part = selectedAmong(els ?? Array.from(root.querySelectorAll(".ln")), lines);
  if (!part) return;
  e.preventDefault();
  writeClip(e.clipboardData, part);
}
