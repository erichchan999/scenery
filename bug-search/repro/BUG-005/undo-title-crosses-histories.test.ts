// BUG-005: the project renamed on one tab, then again on the other: Ctrl+Z
// on the first takes back both. The first test, a control, passes either way.

import { beforeEach, expect, it } from "vitest";
import { emptyBoard } from "../../../src/fileFormat";
import { lineOf } from "../../../src/script";
import { board, draftId, importAsDraft, loadBoard, renameBoard, showDraft, showTab, undo } from "../../../src/store";

const title = () => board.value.title;

beforeEach(() => {
  loadBoard(emptyBoard("Untitled"));
  showTab("cards");
});

it("Ctrl+Z on the tab it was renamed on takes the last name back (as it should)", () => {
  renameBoard("Heist");
  undo();
  expect(title()).toBe("Untitled");
});

it("renamed on the Cards tab, then on the Script tab: Ctrl+Z on the Cards tab leaves the Script tab's name", () => {
  renameBoard("Heist");
  showTab("script");
  renameBoard("The Last Fare");
  showTab("cards");
  undo();
  expect(title()).toBe("The Last Fare");
});

it("named by an imported script, then renamed on the Cards tab: Ctrl+Z on the import leaves the new name", () => {
  showTab("script");
  importAsDraft("Brick", [lineOf("action", "Theirs.")], null, "Brick");
  const imported = draftId.value;
  expect(title()).toBe("Brick");
  showTab("cards");
  renameBoard("The Last Fare");
  showTab("script");
  showDraft(imported);
  undo();
  expect(title()).toBe("The Last Fare");
});
