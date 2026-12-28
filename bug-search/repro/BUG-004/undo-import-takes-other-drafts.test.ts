// BUG-004, without a browser: several drafts imported at once are one step,
// in the history of the first of them. Undoing it takes the others out too,
// with whatever has been written in them since, and redoing it brings them
// back as they were in the file. The first test, a control, passes either way.

import { beforeEach, expect, it } from "vitest";
import { firstDraft } from "../../../src/drafts";
import { emptyBoard } from "../../../src/fileFormat";
import type { Board } from "../../../src/model";
import { caretAt, lineOf } from "../../../src/script";
import { board, currentDraft, editScript, importDrafts, loadBoard, redo, showDraft, showTab, undo } from "../../../src/store";

/** Another project's file, with two drafts in it. */
const theirs = (): Board => ({
  ...emptyBoard("Len"),
  drafts: [
    { ...firstDraft([lineOf("action", "Theirs, one.")]), id: "x1", name: "One" },
    { ...firstDraft([lineOf("action", "Theirs, two.")]), id: "x2", name: "Two" },
  ],
});
const write = (text: string) => editScript([...currentDraft().script, lineOf("action", text)], caretAt(0, 0), caretAt(1, 0));
const names = () => board.value.drafts.map((d) => d.name);
/** Every line of every draft in the project. */
const written = () => board.value.drafts.flatMap((d) => d.script.map((l) => l.text));

let first = "";
let second = "";
beforeEach(() => {
  loadBoard(emptyBoard("T"));
  showTab("script");
  write("Ours.");
  importDrafts(theirs(), ["x1", "x2"], "Len");
  [, first, second] = board.value.drafts.map((d) => d.id);
});

it("Ctrl+Z straight after importing two drafts takes both out, and Ctrl+Y brings both back (as it should)", () => {
  undo();
  expect(names()).toEqual(["Draft 1"]);
  redo();
  expect(names()).toEqual(["Draft 1", "One", "Two"]);
});

it("Ctrl+Z on the first leaves what's been written in the second since", () => {
  showDraft(second);
  write("Written since.");
  showDraft(first);
  undo();
  expect(written()).toContain("Written since.");
});

it("...and Ctrl+Y after it at least has it again", () => {
  showDraft(second);
  write("Written since.");
  showDraft(first);
  undo();
  redo();
  expect(names()).toEqual(["Draft 1", "One", "Two"]);
  expect(written()).toContain("Written since.");
});
