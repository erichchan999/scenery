import { beforeEach, describe, expect, it } from "vitest";
import type { Board } from "./model";
import { updateCard } from "./ops";
import {
  board,
  boardToSave,
  canRedo,
  canUndo,
  colorSelection,
  deleteSelection,
  duplicateSelection,
  editChange,
  editing,
  loadBoard,
  newActBreak,
  newScratchCard,
  newTimelineCard,
  redo,
  selectOnly,
  selection,
  startEditing,
  stopEditing,
  undo,
} from "./store";

const fresh = (): Board => ({
  title: "T",
  cards: {
    a: { heading: "A", summary: "", color: null },
    b: { heading: "B", summary: "", color: null },
  },
  timeline: [
    { type: "card", id: "a" },
    { type: "card", id: "b" },
  ],
  scratch: {},
});
const order = () => board.value.timeline.map((i) => i.id);

beforeEach(() => loadBoard(fresh()));

describe("undo and redo", () => {
  it("undoes and redoes a delete", () => {
    selectOnly("a");
    deleteSelection();
    expect(order()).toEqual(["b"]);
    expect(canUndo.value).toBe(true);
    undo();
    expect(order()).toEqual(["a", "b"]);
    expect(canRedo.value).toBe(true);
    redo();
    expect(order()).toEqual(["b"]);
  });

  it("a new change clears redo", () => {
    selectOnly("a");
    colorSelection("red");
    undo();
    colorSelection("blue");
    expect(canRedo.value).toBe(false);
  });

  it("skips changes that change nothing", () => {
    selectOnly("a");
    colorSelection(null);
    expect(canUndo.value).toBe(false);
  });

  it("drops selected ids that undo makes disappear", () => {
    selectOnly("a");
    duplicateSelection();
    expect(selection.value.size).toBe(1);
    const [copy] = selection.value;
    expect(copy).not.toBe("a");
    undo();
    expect(selection.value.has(copy)).toBe(false);
  });
});

describe("editing", () => {
  it("makes all the typing in one edit a single undo step", () => {
    startEditing({ id: "a", field: "heading" });
    editChange((b) => updateCard(b, "a", { heading: "A1" }));
    editChange((b) => updateCard(b, "a", { heading: "A12" }));
    startEditing({ id: "a", field: "summary" });
    editChange((b) => updateCard(b, "a", { summary: "S" }));
    stopEditing();
    expect(board.value.cards.a).toMatchObject({ heading: "A12", summary: "S" });
    undo();
    expect(board.value.cards.a).toMatchObject({ heading: "A", summary: "" });
    expect(canUndo.value).toBe(false);
  });

  it("an edit that changes nothing leaves no undo step", () => {
    startEditing({ id: "a", field: "heading" });
    stopEditing();
    expect(canUndo.value).toBe(false);
  });

  it("undo while editing finishes the edit first, then undoes it", () => {
    startEditing({ id: "a", field: "heading" });
    editChange((b) => updateCard(b, "a", { heading: "changed" }));
    undo();
    expect(editing.value).toBeNull();
    expect(board.value.cards.a.heading).toBe("A");
  });
});

describe("creating", () => {
  it("a new card left blank disappears without an undo step", () => {
    const id = newScratchCard({ x: 0, y: 0 });
    expect(board.value.cards[id]).toBeDefined();
    expect(editing.value).toMatchObject({ id, field: "heading" });
    stopEditing();
    expect(board.value.cards[id]).toBeUndefined();
    expect(board.value.scratch[id]).toBeUndefined();
    expect(selection.value.size).toBe(0);
    expect(canUndo.value).toBe(false);
  });

  it("what gets saved leaves out a new card while it's still blank", () => {
    const before = board.value;
    const id = newScratchCard({ x: 0, y: 0 });
    expect(boardToSave()).toEqual(before);
    editChange((b) => updateCard(b, id, { heading: "N" }));
    expect(boardToSave()).toBe(board.value);
    expect(boardToSave().cards[id].heading).toBe("N");
  });

  it("creating and typing is one undo step", () => {
    const id = newScratchCard({ x: 0, y: 0 });
    editChange((b) => updateCard(b, id, { heading: "New" }));
    stopEditing();
    expect(board.value.cards[id].heading).toBe("New");
    undo();
    expect(board.value.cards[id]).toBeUndefined();
  });

  it("new scenes go after the selected scene, or where asked", () => {
    selectOnly("a");
    const id = newTimelineCard();
    expect(order()).toEqual(["a", id, "b"]);
    editChange((b) => updateCard(b, id, { heading: "x" }));
    stopEditing();
    const first = newTimelineCard(0);
    expect(order()).toEqual([first, "a", id, "b"]);
  });

  it("sections go before the selected scene and keep their default name", () => {
    selectOnly("b");
    const id = newActBreak();
    expect(order()).toEqual(["a", id, "b"]);
    expect(editing.value).toMatchObject({ id, field: "label", selectAll: true });
    stopEditing();
    expect(board.value.timeline[1]).toMatchObject({ type: "divider", label: "New section" });
  });
});
