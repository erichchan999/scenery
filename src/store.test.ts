import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Board } from "./model";
import { updateCard } from "./ops";
import {
  board,
  canRedo,
  canUndo,
  colorSelection,
  deleteSelection,
  duplicateSelection,
  editChange,
  editScript,
  editing,
  layout,
  loadBoard,
  newActBreak,
  newScratchCard,
  newTimelineCard,
  redo,
  renameBoard,
  scriptCaretRequest,
  selectOnly,
  selection,
  showLayout,
  showTab,
  startEditing,
  stopEditing,
  tab,
  toggleSideBySide,
  undo,
} from "./store";
import { caretAt, type ScriptLine } from "./script";

const fresh = (): Board => ({
  title: "T",
  cards: {
    a: { text: "A", color: null },
    b: { text: "B", color: null },
  },
  timeline: [
    { type: "card", id: "a" },
    { type: "card", id: "b" },
  ],
  scratch: {},
  script: [{ type: "scene", text: "" }],
});
const order = () => board.value.timeline.map((i) => i.id);

beforeEach(() => {
  showTab("cards");
  loadBoard(fresh());
});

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
    startEditing({ id: "a" });
    editChange((b) => updateCard(b, "a", { text: "A1" }));
    editChange((b) => updateCard(b, "a", { text: "A12" }));
    startEditing({ id: "a", caret: 0 }); // clicking elsewhere in the card being edited
    editChange((b) => updateCard(b, "a", { text: "0A12" }));
    stopEditing();
    expect(board.value.cards.a).toMatchObject({ text: "0A12" });
    undo();
    expect(board.value.cards.a).toMatchObject({ text: "A" });
    expect(canUndo.value).toBe(false);
  });

  it("an edit that changes nothing leaves no undo step", () => {
    startEditing({ id: "a" });
    stopEditing();
    expect(canUndo.value).toBe(false);
  });

  it("undo while editing finishes the edit first, then undoes it", () => {
    startEditing({ id: "a" });
    editChange((b) => updateCard(b, "a", { text: "changed" }));
    undo();
    expect(editing.value).toBeNull();
    expect(board.value.cards.a.text).toBe("A");
  });
});

describe("creating", () => {
  it("a new card left blank stays, selected; one undo takes it away", () => {
    const id = newScratchCard({ x: 0, y: 0 });
    expect(board.value.cards[id]).toBeDefined();
    expect(editing.value).toMatchObject({ id });
    stopEditing();
    expect(board.value.cards[id]).toEqual({ text: "", color: null });
    expect(board.value.scratch[id]).toEqual({ x: 0, y: 0 });
    expect([...selection.value]).toEqual([id]);
    expect(canUndo.value).toBe(true);
    undo();
    expect(board.value.cards[id]).toBeUndefined();
    expect(canUndo.value).toBe(false);
  });

  it("creating and typing is one undo step", () => {
    const id = newScratchCard({ x: 0, y: 0 });
    editChange((b) => updateCard(b, id, { text: "New" }));
    stopEditing();
    expect(board.value.cards[id].text).toBe("New");
    undo();
    expect(board.value.cards[id]).toBeUndefined();
  });

  it("new scenes go after the selected scene, or where asked", () => {
    selectOnly("a");
    const id = newTimelineCard();
    expect(order()).toEqual(["a", id, "b"]);
    editChange((b) => updateCard(b, id, { text: "x" }));
    stopEditing();
    const first = newTimelineCard(0);
    expect(order()).toEqual([first, "a", id, "b"]);
  });

  it("sections go before the selected scene and keep their default name", () => {
    selectOnly("b");
    const id = newActBreak();
    expect(order()).toEqual(["a", id, "b"]);
    expect(editing.value).toMatchObject({ id, selectAll: true });
    stopEditing();
    expect(board.value.timeline[1]).toMatchObject({ type: "divider", label: "New section" });
  });

  it("a section goes where asked, whatever is selected", () => {
    selectOnly("b");
    const id = newActBreak(0);
    expect(order()).toEqual([id, "a", "b"]);
  });
});

describe("each tab's own undo", () => {
  const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
  afterEach(() => vi.useRealTimers());

  it("Ctrl+Z on one tab never takes back a change made on the other", () => {
    selectOnly("a");
    colorSelection("red");
    showTab("script");
    expect(canUndo.value).toBe(false); // the cards' change isn't the script's to undo
    editScript([line("Hello.")], caretAt(0, 0), caretAt(0, 6));
    expect(canUndo.value).toBe(true);

    showTab("cards");
    undo();
    expect(board.value.cards.a.color).toBeNull();
    expect(board.value.script).toEqual([line("Hello.")]);
    expect(canUndo.value).toBe(false);

    showTab("script");
    undo();
    expect(board.value.script).toEqual([line("", "scene")]);
    expect(board.value.cards.a.color).toBeNull();
    redo();
    expect(board.value.script).toEqual([line("Hello.")]);
  });

  it("undoing puts the caret back where it was before the change, redoing where it was after", () => {
    showTab("script");
    editScript([line("Hello.")], caretAt(0, 0), caretAt(0, 6));
    undo();
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 0));
    redo();
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 6));
  });

  it("typing in one line is one undo step, until a pause or a change somewhere else", () => {
    vi.useFakeTimers();
    showTab("script");
    editScript([line("H")], caretAt(0, 0), caretAt(0, 1), "type:0");
    vi.advanceTimersByTime(300);
    editScript([line("Hi")], caretAt(0, 1), caretAt(0, 2), "type:0");
    vi.advanceTimersByTime(300);
    editScript([line("Hi!")], caretAt(0, 2), caretAt(0, 3), "type:0");
    vi.advanceTimersByTime(5000); // a pause
    editScript([line("Hi!!")], caretAt(0, 3), caretAt(0, 4), "type:0");
    editScript([line("Hi!!"), line("")], caretAt(0, 4), caretAt(1, 0)); // Enter: a step of its own
    editScript([line("Hi!!"), line("x")], caretAt(1, 0), caretAt(1, 1), "type:1");

    undo();
    expect(board.value.script).toEqual([line("Hi!!"), line("")]);
    undo();
    expect(board.value.script).toEqual([line("Hi!!")]);
    undo();
    expect(board.value.script).toEqual([line("Hi!")]);
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 3));
    undo();
    expect(board.value.script).toEqual([line("", "scene")]);
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 0));
    expect(canUndo.value).toBe(false);
  });

  it("typing again after an undo starts a new step", () => {
    showTab("script");
    editScript([line("a")], null, null, "type:0");
    editScript([line("ab")], null, null, "type:0");
    undo();
    editScript([line("x")], null, null, "type:0");
    undo();
    expect(board.value.script).toEqual([line("", "scene")]);
  });

  it("a rename goes in the history of the tab it's made on", () => {
    showTab("script");
    renameBoard("Heist");
    showTab("cards");
    expect(canUndo.value).toBe(false);
    showTab("script");
    undo();
    expect(board.value.title).toBe("T");
  });

  it("opening another project forgets both histories", () => {
    showTab("script");
    editScript([line("x")], null, null);
    showTab("cards");
    selectOnly("a");
    colorSelection("red");
    loadBoard(fresh());
    expect(canUndo.value).toBe(false);
    showTab("script");
    expect(canUndo.value).toBe(false);
  });

  it("switching tabs finishes an edit in progress", () => {
    startEditing({ id: "a" });
    showTab("script");
    expect(editing.value).toBeNull();
    expect(tab.value).toBe("script");
  });
});

describe("side by side", () => {
  afterEach(() => showLayout("cards"));

  it("Both shows the two; working in either keeps both showing; Ctrl+\\ toggles", () => {
    showLayout("both");
    expect([layout.value, tab.value]).toEqual(["both", "cards"]);
    showTab("script");
    expect([layout.value, tab.value]).toEqual(["both", "script"]);
    toggleSideBySide();
    expect([layout.value, tab.value]).toEqual(["script", "script"]);
    toggleSideBySide();
    expect([layout.value, tab.value]).toEqual(["both", "script"]);
    showLayout("cards");
    expect([layout.value, tab.value]).toEqual(["cards", "cards"]);
    showTab("script"); // one tab showing: the other takes its place
    expect([layout.value, tab.value]).toEqual(["script", "script"]);
  });

  it("a change to the cards goes in the cards' history, whichever side is being worked in", () => {
    showLayout("both");
    showTab("script");
    selectOnly("a");
    colorSelection("red"); // the selection bar, clicked while writing
    expect(canUndo.value).toBe(false);
    showTab("cards");
    expect(canUndo.value).toBe(true);
    undo();
    expect(board.value.cards.a.color).toBeNull();
  });

  it("renaming the project goes in the history of the side being worked in", () => {
    showLayout("both");
    showTab("script");
    renameBoard("Renamed");
    expect(canUndo.value).toBe(true);
    undo();
    expect(board.value.title).toBe("T");
    showTab("cards");
    expect(canUndo.value).toBe(false);
  });
});
