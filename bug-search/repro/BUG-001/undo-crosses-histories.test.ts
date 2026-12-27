// BUG-001, without a browser: undoing "a version from outside was loaded"
// puts back everything that version changed, over whatever has been done
// since in the other histories. Each test but the first fails while the bug
// is there.

import { beforeEach, expect, it } from "vitest";
import { emptyBoard } from "../../../src/fileFormat";
import type { Board } from "../../../src/model";
import { caretAt, lineOf } from "../../../src/script";
import { board, colorSelection, currentDraft, editScript, loadBoard, newDraft, redo, replaceBoard, selectOnly, showDraft, showTab, undo } from "../../../src/store";

const start = (): Board => ({
  ...emptyBoard("T"),
  cards: { a: { text: "Ours", color: null } },
  timeline: [{ type: "card", id: "a" }],
});
/** The same project as another tab, or another program, left it: its card says something else. */
const fromOutside = (): Board => ({ ...structuredClone(board.value), cards: { a: { text: "Theirs", color: null } } });
const script = () => currentDraft().script.map((l) => l.text);
const write = (text: string) => editScript([...currentDraft().script, lineOf("action", text)], caretAt(0, 0), caretAt(1, 0));

beforeEach(() => {
  loadBoard(start());
  showTab("cards");
});

it("Ctrl+Z straight after a version from outside is loaded gets yours back (as it should)", () => {
  replaceBoard(fromOutside());
  expect(board.value.cards.a.text).toBe("Theirs");
  undo();
  expect(board.value.cards.a.text).toBe("Ours");
});

it("loaded on the Cards tab: Ctrl+Z there leaves the script written since", () => {
  replaceBoard(fromOutside());
  showTab("script");
  write("Written since.");
  showTab("cards");
  undo();
  expect(board.value.cards.a.text).toBe("Ours");
  expect(script()).toContain("Written since.");
});

it("...and Ctrl+Y after it at least has it again", () => {
  replaceBoard(fromOutside());
  showTab("script");
  write("Written since.");
  showTab("cards");
  undo();
  redo();
  expect(script()).toContain("Written since.");
});

it("loaded on the Script tab: Ctrl+Z there leaves what was done to the cards since", () => {
  showTab("script");
  replaceBoard(fromOutside());
  showTab("cards");
  selectOnly("a");
  colorSelection("red");
  showTab("script");
  undo();
  expect(board.value.cards.a.color).toBe("red");
});

it("loaded on one draft: Ctrl+Z there leaves what was written on another since", () => {
  showTab("script");
  const first = currentDraft().id;
  const second = newDraft();
  replaceBoard(fromOutside());
  showDraft(first);
  write("Written since.");
  showDraft(second);
  undo();
  showDraft(first);
  expect(script()).toContain("Written since.");
});
