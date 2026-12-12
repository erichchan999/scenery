// Ctrl+C, Ctrl+X and Ctrl+V on the board. Uses the browser's own copy, cut
// and paste events, so it works with the system clipboard (between boards,
// and to and from other programs) without asking for permission.
//
// Where a paste goes:
//   1. pointer over the scratch area: there, centred on the pointer;
//   2. else something in the timeline selected: right after it;
//   3. else pointer over the timeline: at its end;
//   4. else copies of scratch cards go just beside the originals, and
//      anything else at the end of the timeline.
// Act breaks only ever go into the timeline.

import { toWorld } from "./geometry";
import { CLIP_TYPE, clipToText, copyItems, parseClip, serializeClip, textToClip, type ClipItem } from "./clip";
import { afterSelectedInTimeline, board, camera, deleteSelection, pasteItems, selection, type PasteTarget } from "./store";
import { screen } from "./files";
import { dialogOpen } from "./dialogs";
import { pointerArea, pointerAt } from "./pointer";

const isTextField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable);

/** Should this copy/cut/paste event be ours, rather than the browser's? */
const ours = (e: ClipboardEvent) =>
  screen.value === "board" &&
  !dialogOpen() &&
  e.clipboardData !== null &&
  !isTextField(e.target) &&
  !window.getSelection()?.toString();

function onCopy(e: ClipboardEvent, cut: boolean) {
  if (!ours(e) || selection.value.size === 0) return;
  const items = copyItems(board.value, selection.value);
  if (items.length === 0) return;
  e.preventDefault();
  e.clipboardData!.setData("text/plain", clipToText(items));
  e.clipboardData!.setData(CLIP_TYPE, serializeClip(items));
  if (cut) deleteSelection();
}

export function pasteTarget(items: ClipItem[]): PasteTarget {
  const hasCards = items.some((i) => i.type === "card");
  const area = pointerArea();
  if (hasCards && area === "scratch") {
    const r = document.querySelector(".scratch .viewport")!.getBoundingClientRect();
    const p = pointerAt()!;
    return { scratch: toWorld({ x: p.x - r.left, y: p.y - r.top }, camera.value) };
  }
  const after = afterSelectedInTimeline();
  if (after !== null) return { timeline: after };
  const end = { timeline: board.value.timeline.length };
  if (area === "timeline") return end;
  if (hasCards && items.every((i) => i.type === "card" && i.at)) return { scratch: null };
  return end;
}

function onPaste(e: ClipboardEvent) {
  if (!ours(e)) return;
  const data = e.clipboardData!;
  const items = parseClip(data.getData(CLIP_TYPE)) ?? textToClip(data.getData("text/plain"));
  if (items.length === 0) return;
  e.preventDefault();
  const created = pasteItems(items, pasteTarget(items));
  // Bring pasted scenes into view if the timeline put them out of sight.
  requestAnimationFrame(() => {
    const first = document.querySelector(`.timeline [data-card-id="${created[0]}"], .timeline [data-divider-id="${created[0]}"]`);
    first?.scrollIntoView({ block: "nearest" });
  });
}

export function installClipboard() {
  document.addEventListener("copy", (e) => onCopy(e, false));
  document.addEventListener("cut", (e) => onCopy(e, true));
  document.addEventListener("paste", onPaste);
  // On Linux, releasing the middle button pastes the text last selected,
  // even where nothing is editable (it's still a paste event), and onPaste
  // would turn it into new cards. The middle button pans here; it never
  // pastes cards. In a text field it still pastes as usual.
  document.addEventListener(
    "pointerup",
    (e) => {
      if (e.button === 1 && !isTextField(e.target)) e.preventDefault();
    },
    true,
  );
}
