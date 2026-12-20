import { describe, expect, it } from "vitest";
import {
  addDeleted,
  bumpEdits,
  byPlace,
  copyDraft,
  draftOf,
  firstDraft,
  hasEditsBeyond,
  insertDraft,
  mergeEdits,
  nextDraftName,
  notesByPlace,
  personName,
  removeDraft,
  updateComment,
  updateNote,
  updateReply,
  withPerson,
} from "./drafts";
import { emptyBoard } from "./fileFormat";
import { isOnNothing } from "./anchors";
import { textBody } from "./blocks";
import type { Board, Comment, Draft, Note, Reply } from "./model";

const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({
  id,
  by: "p",
  at: "2026-12-20T10:00:00.000Z",
  changed: "2026-12-20T10:00:00.000Z",
  note: null,
  from: { line: 0, offset: 0 },
  to: { line: 0, offset: 1 },
  quote: "",
  body: textBody(id),
  status: "open",
  replies: [],
  ...patch,
});
const note = (id: string, patch: Partial<Note> = {}): Note => ({
  id,
  by: "p",
  at: "2026-12-20T10:00:00.000Z",
  changed: "2026-12-20T10:00:00.000Z",
  element: false,
  from: { line: 0, offset: 0 },
  to: { line: 0, offset: 1 },
  quote: "",
  body: textBody(id),
  ...patch,
});
const reply = (id: string, text: string): Reply => ({ id, by: "p", at: "", changed: "", body: textBody(text) });
const said = (x: { body: Comment["body"] }) => (x.body[0]?.type === "text" ? x.body[0].text : null);
const named = (name: string) => ({ name });
const project = (...drafts: Draft[]): Board => ({ ...emptyBoard("T"), drafts });

describe("draft names", () => {
  it("number on from the highest so far, or from how many there are", () => {
    expect(nextDraftName([])).toBe("Draft 1");
    expect(nextDraftName([named("Draft 1")])).toBe("Draft 2");
    expect(nextDraftName([named("Draft 1"), named("Producer's pass")])).toBe("Draft 3");
    expect(nextDraftName([named("draft 7")])).toBe("Draft 8");
  });
});

describe("a new draft", () => {
  it("copies the script, title page, notes and the comments still open, with ids of their own", () => {
    let n = 0;
    const d: Draft = {
      ...firstDraft([{ type: "action", text: "Hi." }]),
      edits: { c1: 4 },
      notes: [note("n_a")],
      comments: [comment("k_open", { replies: [reply("r_a", "Yes")] }), comment("k_done", { status: "resolved" }), comment("k_on_note", { note: "n_a" })],
    };
    const copy = copyDraft(d, { id: "d_2", name: "Draft 2", by: "p_me", made: "now", newId: (p) => `${p}${++n}` });
    expect(copy).toMatchObject({ id: "d_2", name: "Draft 2", from: "d1", by: "p_me", made: "now", edits: {}, script: d.script, titlePage: d.titlePage });
    expect(copy.notes).toEqual([{ ...d.notes[0], id: "n_1" }]);
    expect(copy.comments).toEqual([
      { ...d.comments[0], id: "k_2", replies: [{ ...d.comments[0].replies[0], id: "r_3" }] },
      { ...d.comments[2], id: "k_4", note: "n_1" }, // still on the same note, as copied
    ]);
  });

  it("goes in after the draft it's put after, or at the end", () => {
    const b = project(firstDraft(), { ...firstDraft(), id: "d_b" });
    expect(insertDraft(b, { ...firstDraft(), id: "d_c" }, "d1").drafts.map((d) => d.id)).toEqual(["d1", "d_c", "d_b"]);
    expect(insertDraft(b, { ...firstDraft(), id: "d_c" }).drafts.map((d) => d.id)).toEqual(["d1", "d_b", "d_c"]);
  });
});

describe("deleting a draft", () => {
  it("remembers it was deleted, and never deletes the last one", () => {
    const b = project(firstDraft(), { ...firstDraft(), id: "d_b" });
    const after = removeDraft(b, "d1");
    expect(after.drafts.map((d) => d.id)).toEqual(["d_b"]);
    expect(after.deleted).toEqual(["d1"]);
    expect(removeDraft(after, "d_b")).toBe(after);
    expect(removeDraft(b, "d_nope")).toBe(b);
    expect(addDeleted(["a"], ["a", "b"])).toEqual(["a", "b"]);
  });

  it("leaves the newest draft as the one shown if the one asked for is gone", () => {
    const b = project(firstDraft(), { ...firstDraft(), id: "d_b" });
    expect(draftOf(b, "d_gone").id).toBe("d_b");
    expect(draftOf(b, "d1").id).toBe("d1");
  });
});

describe("changes to a draft's text, by copy of the project", () => {
  it("are counted for each copy, and merged by taking the most each has seen", () => {
    const a = bumpEdits(bumpEdits({}, "c1"), "c1");
    const b = bumpEdits({ c1: 1 }, "c2");
    expect(a).toEqual({ c1: 2 });
    expect(hasEditsBeyond(a, b)).toBe(true);
    expect(hasEditsBeyond(b, a)).toBe(true);
    expect(hasEditsBeyond({ c1: 1 }, a)).toBe(false);
    expect(mergeEdits(a, b)).toEqual({ c1: 2, c2: 1 });
    expect(mergeEdits(a, { c1: 1 })).toBe(a);
  });
});

describe("people", () => {
  it("are all Guest, until there are accounts", () => {
    const b = withPerson(emptyBoard("T"), "p_me");
    expect(b.people).toEqual({ p_me: { name: "Guest" } });
    expect(withPerson(b, "p_me")).toBe(b);
    expect(personName(b, "p_me")).toBe("Guest");
    expect(personName(b, "p_stranger")).toBe("Guest");
    expect(personName({ people: { p: { name: "Ruth" } } }, "p")).toBe("Ruth");
  });
});

describe("comments", () => {
  it("change one at a time, the draft the same if nothing changes", () => {
    const d: Draft = { ...firstDraft(), notes: [note("n_a")], comments: [comment("k_a", { replies: [reply("r", "Hm")] })] };
    expect(updateComment(d, "k_a", (c) => c)).toBe(d);
    expect(updateComment(d, "k_nope", (c) => ({ ...c, body: textBody("x") }))).toBe(d);
    expect(said(updateComment(d, "k_a", (c) => ({ ...c, body: textBody("Changed") })).comments[0])).toBe("Changed");
    expect(said(updateReply(d, "k_a", "r", (r) => ({ ...r, body: textBody("Yes") })).comments[0].replies[0])).toBe("Yes");
    expect(updateReply(d, "k_a", "r_nope", (r) => ({ ...r, body: textBody("Yes") }))).toBe(d);
    expect(updateNote(d, "n_a", (n) => n)).toBe(d);
    expect(said(updateNote(d, "n_a", (n) => ({ ...n, body: textBody("A song for it") })).notes[0])).toBe("A song for it");
  });

  it("are in the order they come in the script, the older first on the same text; one on a note where its note is", () => {
    const later = comment("k_later", { at: "2026-12-21" });
    const earlier = comment("k_earlier", { at: "2026-12-19" });
    const below = comment("k_below", { from: { line: 2, offset: 0 }, to: { line: 2, offset: 3 } });
    const onNote = comment("k_on_note", { note: "n_a", from: { line: 0, offset: 0 }, to: { line: 0, offset: 0 } });
    const d = { notes: [note("n_a", { from: { line: 1, offset: 0 }, to: { line: 1, offset: 4 } })] };
    expect([below, onNote, later, earlier].sort(byPlace(d)).map((c) => c.id)).toEqual(["k_earlier", "k_later", "k_on_note", "k_below"]);
  });

  it("are on nothing, once their text is gone (not one on a note)", () => {
    expect(isOnNothing(comment("k", { to: { line: 0, offset: 0 } }))).toBe(true);
    expect(isOnNothing(comment("k"))).toBe(false);
    expect(isOnNothing(comment("k", { note: "n_a", to: { line: 0, offset: 0 } }))).toBe(false);
  });
});

describe("notes", () => {
  it("are in the order they come in the script", () => {
    const a = note("n_a", { from: { line: 3, offset: 0 }, to: { line: 3, offset: 2 } });
    const b = note("n_b");
    expect([a, b].sort(notesByPlace).map((n) => n.id)).toEqual(["n_b", "n_a"]);
  });
});
