import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Block, Board } from "./model";
import { firstDraft } from "./drafts";
import { updateCard } from "./ops";
import { bodyText, textBlock, textBody } from "./blocks";
import {
  activeComment,
  activeNote,
  addComment,
  addNote,
  addReply,
  board,
  canRedo,
  canUndo,
  colorSelection,
  composer,
  currentDraft,
  deleteComment,
  deleteDraft,
  deleteNote,
  deleteReply,
  deleteSelection,
  draftId,
  duplicateSelection,
  editChange,
  editComment,
  editNote,
  editReply,
  editScript,
  editing,
  groups,
  halfWritten,
  importAsDraft,
  importDrafts,
  loadBoard,
  me,
  newDivider,
  newDraft,
  newKey,
  newScratchCard,
  newTimelineCard,
  redo,
  renameBoard,
  replaceBoard,
  renameDraft,
  scriptCaretRequest,
  scriptSel,
  selectOnly,
  selection,
  arrangeTabs,
  setCommentStatus,
  setShown,
  showComments,
  showNotes,
  showResolved,
  showDraft,
  showTab,
  stepDraft,
  startEditing,
  stopEditing,
  tab,
  toggleLock,
  toggleSideBySide,
  undo,
  type Composer,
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
  drafts: [firstDraft()],
  people: {},
  deleted: [],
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
    const id = newDivider();
    expect(order()).toEqual(["a", id, "b"]);
    expect(editing.value).toMatchObject({ id, selectAll: true });
    stopEditing();
    expect(board.value.timeline[1]).toMatchObject({ type: "divider", label: "New divider" });
  });

  it("a section goes where asked, whatever is selected", () => {
    selectOnly("b");
    const id = newDivider(0);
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
    expect(currentDraft().script).toEqual([line("Hello.")]);
    expect(canUndo.value).toBe(false);

    showTab("script");
    undo();
    expect(currentDraft().script).toEqual([line("", "scene")]);
    expect(board.value.cards.a.color).toBeNull();
    redo();
    expect(currentDraft().script).toEqual([line("Hello.")]);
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
    expect(currentDraft().script).toEqual([line("Hi!!"), line("")]);
    undo();
    expect(currentDraft().script).toEqual([line("Hi!!")]);
    undo();
    expect(currentDraft().script).toEqual([line("Hi!")]);
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 3));
    undo();
    expect(currentDraft().script).toEqual([line("", "scene")]);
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
    expect(currentDraft().script).toEqual([line("", "scene")]);
  });

  it("undoing a change to the cards from before another version was loaded puts them all back together", () => {
    selectOnly("a");
    colorSelection("red");
    showTab("script");
    replaceBoard({ ...fresh(), cards: { z: { text: "Z", color: null } }, timeline: [{ type: "card", id: "z" }] });
    showTab("cards");
    undo();
    const { cards, timeline, scratch } = fresh();
    expect(board.value).toMatchObject({ cards, timeline, scratch });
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
  beforeEach(() => arrangeTabs([["cards", "script"]], "cards"));
  afterEach(() => arrangeTabs([["cards", "script"]], "cards"));

  it("Ctrl+\\ splits the tabs side by side, or puts them back in one, keeping the one worked in", () => {
    showTab("script");
    toggleSideBySide();
    expect(groups.value).toEqual([["cards"], ["script"]]);
    expect(tab.value).toBe("script");
    showTab("cards");
    toggleSideBySide();
    expect(groups.value).toEqual([["cards", "script"]]);
    expect(tab.value).toBe("cards");
    arrangeTabs([["script"], ["cards"]], "script");
    toggleSideBySide();
    expect(groups.value).toEqual([["script", "cards"]]); // in the order they were
  });

  it("a change to the cards goes in the cards' history, whichever side is being worked in", () => {
    toggleSideBySide();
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
    toggleSideBySide();
    showTab("script");
    renameBoard("Renamed");
    expect(canUndo.value).toBe(true);
    undo();
    expect(board.value.title).toBe("T");
    showTab("cards");
    expect(canUndo.value).toBe(false);
  });
});

describe("drafts", () => {
  const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
  const at = (l: number, offset: number) => ({ line: l, offset });
  const ids = () => board.value.drafts.map((d) => d.id);
  beforeEach(() => showTab("script"));

  it("a new draft is a copy of the one being worked on, its open comments too, and it's worked on next", () => {
    editScript([line("Hello.")], caretAt(0, 0), caretAt(0, 6));
    const n = addNote(at(0, 0), at(0, 6), true, textBody("Hopper."))!;
    const open = addComment({ from: at(0, 0), to: at(0, 5) }, textBody("Warmer?"));
    const done = addComment({ from: at(0, 0), to: at(0, 6) }, textBody("Old note"))!;
    setCommentStatus(done, "resolved");
    const id = newDraft();
    expect(draftId.value).toBe(id);
    expect(board.value.drafts.map((d) => d.name)).toEqual(["Draft 1", "Draft 2"]);
    const d = currentDraft();
    expect(d).toMatchObject({ name: "Draft 2", script: [line("Hello.")] });
    expect(d.comments.map((c) => bodyText(c.body))).toEqual(["Warmer?"]);
    expect(d.comments[0].id).not.toBe(open);
    expect(d.notes.map((x) => bodyText(x.body))).toEqual(["Hopper."]);
    expect(d.notes[0].id).not.toBe(n);
    expect(canUndo.value).toBe(false); // its own history, empty so far
    expect(activeComment.value).toBeNull();
    expect(activeNote.value).toBeNull();
  });

  it("each draft has its own text and its own undo", () => {
    editScript([line("One.")], caretAt(0, 0), caretAt(0, 4));
    newDraft();
    editScript([line("Two.")], caretAt(0, 0), caretAt(0, 4));
    stepDraft(-1);
    expect(draftId.value).toBe("d1");
    expect(currentDraft().script).toEqual([line("One.")]);
    undo();
    expect(currentDraft().script).toEqual([line("", "scene")]);
    expect(board.value.drafts[1].script).toEqual([line("Two.")]);
    stepDraft(1);
    undo();
    expect(currentDraft().script).toEqual([line("One.")]);
    expect(canUndo.value).toBe(false);
    expect(board.value.drafts[0].script).toEqual([line("", "scene")]);
  });

  it("puts the caret back where it was left in each draft", () => {
    editScript([line("Hello.")], caretAt(0, 0), caretAt(0, 6));
    scriptSel.value = caretAt(0, 3);
    const id = newDraft();
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 3));
    scriptSel.value = caretAt(0, 5);
    showDraft("d1");
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 3));
    showDraft(id);
    expect(scriptCaretRequest.value?.sel).toEqual(caretAt(0, 5));
  });

  it("renaming is undone like a change to the script; a blank name changes nothing", () => {
    renameDraft("d1", "  Producer's pass ");
    expect(currentDraft().name).toBe("Producer's pass");
    renameDraft("d1", "   ");
    expect(currentDraft().name).toBe("Producer's pass");
    undo();
    expect(currentDraft().name).toBe("Draft 1");
  });

  it("deleting one works on its neighbour, remembers it was deleted, and never deletes the last", () => {
    const two = newDraft();
    const three = newDraft();
    deleteDraft(three);
    expect(draftId.value).toBe(two);
    showDraft("d1");
    deleteDraft("d1");
    expect(draftId.value).toBe(two);
    expect(ids()).toEqual([two]);
    expect(board.value.deleted).toEqual([three, "d1"]);
    deleteDraft(two);
    expect(ids()).toEqual([two]);
  });

  it("one deleted after it was imported isn't brought back by redoing the import", () => {
    editScript([line("Ours.")], caretAt(0, 0), caretAt(0, 5));
    const theirs: Board = { ...fresh(), drafts: [{ ...firstDraft([line("One.")]), id: "x1", name: "X1" }, { ...firstDraft([line("Two.")]), id: "x2", name: "X2" }] };
    importDrafts(theirs, ["x1", "x2"], "F");
    const [, one, two] = ids();
    expect(board.value.drafts.map((d) => d.name)).toEqual(["Draft 1", "X1", "X2"]);
    deleteDraft(two);
    undo();
    expect(ids()).toEqual(["d1"]);
    redo();
    expect(ids()).toEqual(["d1", one]);
    expect(board.value.deleted).toEqual([two]);
  });

  it("a script imported comes in as a new draft at the end, worked on; Ctrl+Z takes it out and goes back", () => {
    editScript([line("Ours.")], caretAt(0, 0), caretAt(0, 5));
    renameDraft("d1", "Brick");
    const page = { ...currentDraft().titlePage, authors: "Ruth Okafor" };
    const d = importAsDraft("Brick", [line("Theirs.")], null, "Brick & Steel");
    expect(draftId.value).toBe(d.id);
    // Named after the file, unless a draft has that name; the title page of the draft it came from, as the file had none.
    expect(board.value.drafts.map((x) => x.name)).toEqual(["Brick", "Brick 2"]);
    expect(currentDraft()).toMatchObject({ script: [line("Theirs.")], notes: [], comments: [] });
    expect(board.value.title).toBe("Brick & Steel");
    const withPage = importAsDraft("Steel", [line("Again.")], page);
    expect(withPage.titlePage.authors).toBe("Ruth Okafor");
    undo();
    expect(draftId.value).toBe(d.id);
    expect(ids()).toEqual(["d1", d.id]);
    undo();
    expect(draftId.value).toBe("d1");
    expect(ids()).toEqual(["d1"]);
    expect(board.value.title).toBe("T");
    expect(currentDraft().script).toEqual([line("Ours.")]);
    redo();
    expect(ids()).toEqual(["d1", d.id]);
    expect(draftId.value).toBe(d.id);
  });
});

const SONG = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const said = (x: { body: readonly Block[] }) => bodyText(x.body);

describe("comments", () => {
  const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
  const at = (l: number, offset: number) => ({ line: l, offset });
  const comments = () => currentDraft().comments;
  beforeEach(() => {
    showTab("script");
    editScript([line("INT. DINER", "scene"), line("Rain on the windows."), line("MAYA", "character")], caretAt(0, 0), caretAt(2, 4));
  });

  it("are on the text they're written on, by a guest, and picked out; one that says nothing isn't written", () => {
    const k = addComment({ from: at(1, 5), to: at(1, 7) }, textBody("  Pours? "));
    expect(comments()).toEqual([expect.objectContaining({ id: k, by: me(), note: null, body: [textBlock("Pours?")], quote: "on", status: "open", replies: [] })]);
    expect(board.value.people).toEqual({ [me()]: { name: "Guest" } });
    expect(activeComment.value).toBe(k);
    expect(addComment({ from: at(1, 0), to: at(1, 4) }, [textBlock("  "), { type: "script", lines: [line("")] }])).toBeNull();
    expect(addComment({ note: "n_nope" }, textBody("On no note"))).toBeNull();
    expect(comments()).toHaveLength(1);
  });

  it("say more than text: some script (blank lines at its ends left out), a picture, a song", () => {
    const body: Block[] = [textBlock("Like this?"), { type: "script", lines: [line(""), line("Rain hammers the glass."), line("")] }, { type: "spotify", url: SONG }];
    addComment({ from: at(1, 0), to: at(1, 4) }, body);
    expect(comments()[0].body).toEqual([textBlock("Like this?"), { type: "script", lines: [line("Rain hammers the glass.")] }, { type: "spotify", url: SONG }]);
  });

  it("move with the text as it's typed, and are undone and redone like it", () => {
    const k = addComment({ from: at(1, 5), to: at(1, 7) }, textBody("Pours?"));
    editScript([line("INT. DINER", "scene"), line("Cold rain on the windows."), line("MAYA", "character")], caretAt(1, 0), caretAt(1, 5), "type:1");
    expect(comments()[0]).toMatchObject({ from: at(1, 10), to: at(1, 12) });
    undo();
    expect(comments()[0]).toMatchObject({ from: at(1, 5), to: at(1, 7) });
    undo();
    expect(comments()).toEqual([]);
    redo();
    expect(comments().map((c) => c.id)).toEqual([k]);
  });

  it("one being written stays on its text too", () => {
    composer.value = { id: 1, kind: "comment", from: at(1, 5), to: at(1, 7), element: false, note: null };
    editScript([line("INT. DINER", "scene"), line("Cold rain on the windows."), line("MAYA", "character")], caretAt(1, 0), caretAt(1, 5));
    expect(composer.value).toMatchObject({ from: at(1, 10), to: at(1, 12) });
    showDraft(newDraft());
    expect(composer.value).toBeNull();
  });

  it("one being written stays on its text as the script is undone and redone", () => {
    editScript([line("INT. DINER", "scene"), line("Cold rain on the windows."), line("MAYA", "character")], caretAt(1, 0), caretAt(1, 5));
    composer.value = { id: 4, kind: "comment", from: at(1, 10), to: at(1, 12), element: false, note: null };
    undo();
    expect(composer.value).toMatchObject({ from: at(1, 5), to: at(1, 7) });
    redo();
    expect(composer.value).toMatchObject({ from: at(1, 10), to: at(1, 12) });
  });

  it("one being written stays on its text when another version is loaded; it's put away if its draft is gone", () => {
    composer.value = { id: 5, kind: "comment", from: at(1, 5), to: at(1, 7), element: false, note: null };
    const b = board.value;
    const d = currentDraft();
    replaceBoard({ ...b, drafts: [{ ...d, script: [line("FADE IN:", "transition"), ...d.script] }] });
    expect(composer.value).toMatchObject({ from: at(2, 5), to: at(2, 7) });
    replaceBoard({ ...b, drafts: [{ ...d, id: "d_other" }] });
    expect(composer.value).toBeNull();
  });

  it("one half written is there again when its draft's worked on again, still on its text; one with nothing in it yet isn't", () => {
    const c: Composer = { id: 7, kind: "comment", from: at(1, 5), to: at(1, 7), element: false, note: null };
    const d1 = draftId.value;
    const other = newDraft();
    showDraft(d1);
    composer.value = c;
    showDraft(other);
    showDraft(d1);
    expect(composer.value).toBeNull();

    composer.value = c;
    halfWritten.set(newKey(c), textBody("Pours?"));
    showDraft(other);
    expect(composer.value).toBeNull();
    const b = board.value;
    replaceBoard({ ...b, drafts: b.drafts.map((d) => (d.id === d1 ? { ...d, script: [line("FADE IN:", "transition"), ...d.script] } : d)) });
    showDraft(d1);
    expect(composer.value).toEqual({ ...c, from: at(2, 5), to: at(2, 7) });
    // Dealt with there, it doesn't come back again.
    composer.value = null;
    showDraft(other);
    showDraft(d1);
    expect(composer.value).toBeNull();
  });

  it("from another version loaded since, go with its text as a change to the script from before it is undone", () => {
    editScript([line("INT. DINER", "scene"), line("Cold rain on the windows."), line("MAYA", "character")], caretAt(1, 0), caretAt(1, 5));
    const id = addComment({ from: at(1, 10), to: at(1, 12) }, textBody("Pours?"));
    const theirs = board.value;
    undo();
    showTab("cards");
    const d = theirs.drafts[0];
    replaceBoard({ ...theirs, drafts: [{ ...d, script: [line("FADE IN:", "transition"), ...d.script], comments: d.comments.map((c) => ({ ...c, from: at(2, 10), to: at(2, 12) })) }] });
    showTab("script");
    undo();
    expect(currentDraft().script[1].text).toBe("Rain on the windows.");
    expect(comments()).toEqual([expect.objectContaining({ id, from: at(1, 5), to: at(1, 7) })]);
  });

  it("are still by who wrote them, back from before a version loaded with nothing of theirs in it", () => {
    addComment({ from: at(1, 0), to: at(1, 4) }, textBody("Pours?"));
    const b = board.value;
    replaceBoard({ ...b, drafts: b.drafts.map((d) => ({ ...d, comments: [] })), people: {} });
    undo();
    expect(comments()).toHaveLength(1);
    expect(board.value.people).toEqual({ [me()]: { name: "Guest" } });
  });

  it("stay on their words as a line is made a parenthetical and back", () => {
    editScript([line("MAYA", "character"), line("beat then smiles", "dialogue")], caretAt(0, 0), caretAt(1, 16));
    addComment({ from: at(1, 5), to: at(1, 9) }, textBody("Why?"));
    const quoted = () => {
      const c = comments()[0];
      return currentDraft().script[c.from.line].text.slice(c.from.offset, c.to.offset);
    };
    editScript([line("MAYA", "character"), line("(beat then smiles)", "parenthetical")], caretAt(1, 0), caretAt(1, 1));
    expect(quoted()).toBe("then");
    editScript([line("MAYA", "character"), line("beat then smiles", "dialogue")], caretAt(1, 1), caretAt(1, 0));
    expect(quoted()).toBe("then");
  });

  it("can be edited, replied to, resolved and deleted, each a step", () => {
    const k = addComment({ from: at(1, 0), to: at(1, 4) }, textBody("Hm"))!;
    editComment(k, textBody("Hmm."));
    addReply(k, textBody("  Agreed. "));
    addReply(k, textBody("   "));
    const r = comments()[0].replies[0];
    expect(comments()[0]).toMatchObject({ body: [textBlock("Hmm.")], replies: [{ body: [textBlock("Agreed.")], by: me() }] });
    editReply(k, r.id, textBody("Agreed!"));
    expect(comments()[0].replies.map(said)).toEqual(["Agreed!"]);
    deleteReply(k, r.id);
    setCommentStatus(k, "resolved");
    expect(comments()[0]).toMatchObject({ status: "resolved", replies: [] });
    deleteComment(k);
    expect(comments()).toEqual([]);
    undo();
    expect(comments()[0].status).toBe("resolved");
    undo();
    undo();
    expect(comments()[0]).toMatchObject({ status: "open", replies: [{ body: [textBlock("Agreed!")] }] });
    expect(board.value.deleted).toEqual([]); // only drafts deleted are remembered
  });

  it("are shown, but not resolved ones, to begin with; hidden, none is picked out or being written", () => {
    expect([showComments.value, showResolved.value, showNotes.value]).toEqual([true, false, true]);
    const k = addComment({ from: at(1, 0), to: at(1, 4) }, textBody("Hm"));
    expect(activeComment.value).toBe(k);
    setShown({ comments: false });
    expect(activeComment.value).toBeNull();
    composer.value = { id: 2, kind: "note", from: at(1, 0), to: at(1, 4), element: false, note: null };
    setShown({ notes: false });
    expect(composer.value).toBeNull();
    setShown({ comments: true, notes: true });
    expect([showComments.value, showResolved.value, showNotes.value]).toEqual([true, false, true]);
  });

  it("imported from another copy of the same draft: a new draft with them, worked on; the draft here as it was; Ctrl+Z takes it out", () => {
    const d = currentDraft();
    const theirs: Board = {
      ...board.value,
      drafts: [{ ...d, comments: [{ id: "k_theirs", by: "p_len", at: "", note: null, from: at(1, 0), to: at(1, 4), quote: "Rain", body: textBody("From Len"), status: "open", replies: [] }] }],
    };
    const made = importDrafts(theirs, ["d1"], "Len's copy")!;
    expect(made.id).not.toBe("d1");
    expect(made.name).toBe("Draft 1 (Len's copy)");
    expect(draftId.value).toBe(made.id);
    expect(comments().map(said)).toEqual(["From Len"]);
    expect(board.value.drafts[0].comments).toEqual([]);
    undo();
    expect(draftId.value).toBe("d1");
    expect(board.value.drafts.map((x) => x.id)).toEqual(["d1"]);
  });

  it("a draft imported that isn't here comes in as a new draft, after the others, and is worked on", () => {
    const theirs: Board = { ...board.value, drafts: [{ ...firstDraft([line("Other.")]), id: "d_len", name: "Len's pass" }] };
    const d = importDrafts(theirs, ["d_len"], "Len's copy")!;
    expect(draftId.value).toBe(d.id);
    expect(board.value.drafts.map((x) => x.name)).toEqual(["Draft 1", "Len's pass"]);
    expect(currentDraft().script).toEqual([line("Other.")]);
    undo();
    expect(board.value.drafts.map((x) => x.name)).toEqual(["Draft 1"]);
  });

  it("undone, an import that brought in the draft worked on goes back to the draft before; redone, on to it again", () => {
    const second = newDraft();
    showDraft("d1");
    const theirs: Board = { ...board.value, drafts: [{ ...firstDraft([line("Other.")]), id: "d_len", name: "Len's pass" }] };
    const d = importDrafts(theirs, ["d_len"], "Len's copy")!;
    expect(draftId.value).toBe(d.id);
    undo();
    expect(board.value.drafts.map((x) => x.id)).toEqual(["d1", second]);
    expect(draftId.value).toBe("d1");
    expect(canRedo.value).toBe(true);
    redo();
    expect(draftId.value).toBe(d.id);
    expect(currentDraft().script).toEqual([line("Other.")]);
    undo();
    expect(draftId.value).toBe("d1");
  });
});

describe("notes", () => {
  const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
  const at = (l: number, offset: number) => ({ line: l, offset });
  const notes = () => currentDraft().notes;
  beforeEach(() => {
    showTab("script");
    editScript([line("INT. DINER", "scene"), line("Rain on the windows."), line("MAYA", "character")], caretAt(0, 0), caretAt(2, 4));
  });

  it("are on some of the text or a whole element, by a guest, and picked out; one that says nothing isn't written", () => {
    const n = addNote(at(1, 0), at(1, 20), true, [textBlock("A Hopper painting."), { type: "spotify", url: SONG }]);
    expect(notes()).toEqual([expect.objectContaining({ id: n, element: true, quote: "Rain on the windows.", body: [textBlock("A Hopper painting."), { type: "spotify", url: SONG }] })]);
    expect(activeNote.value).toBe(n);
    expect(addNote(at(1, 0), at(1, 4), false, [textBlock(" ")])).toBeNull();
    expect(notes()).toHaveLength(1);
  });

  it("move with the text, one on an element staying on all of it; undone like it", () => {
    addNote(at(1, 0), at(1, 20), true, textBody("Hopper."));
    addNote(at(1, 5), at(1, 7), false, textBody("On “on”."));
    editScript([line("INT. DINER", "scene"), line("Cold rain on the windows."), line("MAYA", "character")], caretAt(1, 0), caretAt(1, 5), "type:1");
    expect(notes().map((n) => [n.from, n.to])).toEqual([
      [at(1, 0), at(1, 25)],
      [at(1, 10), at(1, 12)],
    ]);
    undo();
    expect(notes()[0]).toMatchObject({ from: at(1, 0), to: at(1, 20) });
  });

  it("a locked draft's script, title page and notes stay as they are; comments can still be added; unlocking, it can be changed again, and undo takes back the lock", () => {
    const n = addNote(at(1, 0), at(1, 20), true, textBody("Hopper."))!;
    toggleLock();
    expect(currentDraft().locked).toBe(true);
    const before = currentDraft();
    editScript([line("Changed.")], caretAt(0, 0), caretAt(0, 8));
    expect(currentDraft().script).toBe(before.script);
    expect(addNote(at(1, 0), at(1, 4), false, textBody("No."))).toBeNull();
    editNote(n, textBody("Changed."));
    deleteNote(n);
    expect(currentDraft().notes).toBe(before.notes);
    expect(addComment({ from: at(1, 0), to: at(1, 4) }, textBody("Still fine."))).not.toBeNull();
    expect(currentDraft().comments).toHaveLength(1);

    toggleLock();
    expect("locked" in currentDraft()).toBe(false);
    editScript([line("Changed.")], caretAt(0, 0), caretAt(0, 8));
    expect(currentDraft().script).toEqual([line("Changed.")]);
    undo();
    undo();
    expect(currentDraft().locked).toBe(true);
  });

  it("deleted while a comment on it is being written: that comment's put away, with nothing left for it to be on", () => {
    const n = addNote(at(1, 0), at(1, 20), true, textBody("Hopper."))!;
    composer.value = { id: 3, kind: "comment", from: at(1, 0), to: at(1, 0), element: false, note: n };
    deleteNote(n);
    expect(composer.value).toBeNull();
  });

  it("taken back while a comment on it is being written: that comment's put away too", () => {
    const n = addNote(at(1, 0), at(1, 20), true, textBody("Hopper."))!;
    composer.value = { id: 6, kind: "comment", from: at(1, 0), to: at(1, 0), element: false, note: n };
    undo();
    expect(notes()).toEqual([]);
    expect(composer.value).toBeNull();
  });

  it("can be changed, commented on, and deleted with their comments, each a step", () => {
    const n = addNote(at(1, 0), at(1, 20), true, textBody("Hopper."))!;
    const k = addComment({ note: n }, textBody("Love it."))!;
    expect(currentDraft().comments[0]).toMatchObject({ id: k, note: n, quote: "", from: at(1, 0) });
    editNote(n, textBody("Edward Hopper."));
    expect(said(notes()[0])).toBe("Edward Hopper.");
    deleteNote(n);
    expect(notes()).toEqual([]);
    expect(currentDraft().comments).toEqual([]);
    undo();
    expect(notes().map((x) => x.id)).toEqual([n]);
    expect(currentDraft().comments.map((x) => x.id)).toEqual([k]);
    undo();
    expect(said(notes()[0])).toBe("Hopper.");
  });
});
