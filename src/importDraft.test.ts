import { describe, expect, it } from "vitest";
import { applyImport, planImport } from "./importDraft";
import { emptyBoard } from "./fileFormat";
import { firstDraft } from "./drafts";
import { textBody } from "./blocks";
import type { Board, Comment, Draft, Note, Reply } from "./model";
import type { ElementType, ScriptLine } from "./script";

const line = (text: string, type: ElementType = "action"): ScriptLine => ({ type, text });
const at = (l: number, offset: number) => ({ line: l, offset });
const script = [line("INT. BANK - NIGHT", "scene"), line("The vault door stands open."), line("RUTH", "character"), line("Too easy.", "dialogue")];
const T1 = "2026-12-20T10:00:00.000Z";
const T2 = "2026-12-21T10:00:00.000Z";
const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({
  id,
  by: "p_len",
  at: T1,
  changed: T1,
  note: null,
  from: at(1, 4),
  to: at(1, 14),
  quote: "vault door",
  body: textBody(id),
  status: "open",
  replies: [],
  ...patch,
});
const note = (id: string, patch: Partial<Note> = {}): Note => ({
  id,
  by: "p_len",
  at: T1,
  changed: T1,
  element: true,
  from: at(1, 0),
  to: at(1, 27),
  quote: "The vault door stands open.",
  body: textBody(id),
  ...patch,
});
const reply = (id: string, text: string, when = T1): Reply => ({ id, by: "p_len", at: when, changed: when, body: textBody(text) });
const draft = (patch: Partial<Draft> = {}): Draft => ({ ...firstDraft(script), made: T1, by: "p_me", edits: { c_me: 2 }, ...patch });
const project = (...drafts: Draft[]): Board => ({ ...emptyBoard("Heist"), drafts, people: { p_me: { name: "Guest" } } });
const opts = () => {
  let n = 0;
  return { newId: (p: string) => `${p}${++n}`, from: "Len" };
};

describe("importing a draft that's the same as one here", () => {
  it("brings only what's new on it (notes, comments, replies), on the same text here", () => {
    // Here: a line typed above since the copy went out.
    const ours = project(draft({ script: [line("Rain."), ...script], edits: { c_me: 3 }, comments: [comment("k_mine", { from: at(2, 4), to: at(2, 14) })] }));
    // There: the copy as it went out, with a note, comments and a reply on it.
    const theirs = { ...project(draft({ notes: [note("n_len")], comments: [comment("k_mine", { replies: [reply("r_len", "Agreed.")] }), comment("k_len", { note: "n_len" }), comment("k_len2")] })), people: { p_len: { name: "Guest" } } };
    const [plan] = planImport(ours, theirs, "Len");
    expect(plan).toMatchObject({ kind: "same", into: "d1", as: "Draft 1", notes: 1, comments: 2, replies: 1, changed: 0, nothing: false });
    const after = applyImport(ours, theirs, ["d1"], opts());
    const d = after.drafts[0];
    expect(d.script).toEqual(ours.drafts[0].script); // the text here, as it is here
    expect(d.notes.map((x) => [x.id, x.from, x.to])).toEqual([["n_len", at(2, 0), at(2, 27)]]);
    expect(d.comments.map((c) => c.id)).toEqual(["k_mine", "k_len", "k_len2"]);
    expect(d.comments[0].replies.map((r) => r.id)).toEqual(["r_len"]);
    expect(d.comments[2]).toMatchObject({ from: at(2, 4), to: at(2, 14) }); // on "vault door", where it is here
    expect(after.people).toEqual({ p_me: { name: "Guest" }, p_len: { name: "Guest" } });
  });

  it("into a draft locked here: only the comments come in (none on its new notes), and its notes stay as they are", () => {
    const ours = project(draft({ locked: true, notes: [note("n_mine")] }));
    const theirs = project(draft({ notes: [note("n_mine", { body: textBody("Changed."), changed: T2 }), note("n_len")], comments: [comment("k_len"), comment("k_on_note", { note: "n_len" })] }));
    const [plan] = planImport(ours, theirs, "Len");
    expect(plan).toMatchObject({ kind: "same", notes: 0, comments: 1, changed: 0 });
    const d = applyImport(ours, theirs, ["d1"], opts()).drafts[0];
    expect(d.notes).toEqual(ours.drafts[0].notes);
    expect(d.comments.map((c) => c.id)).toEqual(["k_len"]);
    expect(d.locked).toBe(true);
  });

  it("takes what was changed there since it was here: what a comment or note says, a comment resolved", () => {
    const ours = project(draft({ notes: [note("n")], comments: [comment("k"), comment("k_here_later", { changed: T2 })] }));
    const theirs = project(
      draft({
        notes: [note("n", { body: textBody("Changed there"), changed: T2 })],
        comments: [comment("k", { status: "resolved", changed: T2 }), comment("k_here_later", { body: textBody("Older there"), changed: T1 })],
      }),
    );
    expect(planImport(ours, theirs, "Len")[0]).toMatchObject({ kind: "same", changed: 2, nothing: false });
    const d = applyImport(ours, theirs, ["d1"], opts()).drafts[0];
    expect(d.notes[0].body).toEqual(textBody("Changed there"));
    expect(d.comments.map((c) => c.status)).toEqual(["resolved", "open"]);
    expect(d.comments[1].body).toEqual(textBody("k_here_later")); // changed here more recently: kept
  });

  it("says when there's nothing new, and changes nothing", () => {
    const ours = project(draft({ notes: [note("n")], comments: [comment("k", { replies: [reply("r", "Yes")] })] }));
    expect(planImport(ours, ours, "Len")).toEqual([expect.objectContaining({ kind: "same", nothing: true })]);
    expect(applyImport(ours, ours, ["d1"], opts())).toBe(ours);
  });

  it("leaves out what was deleted here: notes, comments, replies, and comments on a note deleted", () => {
    const ours = { ...project(draft({ comments: [comment("k")] })), deleted: ["n_gone", "k_gone", "r_gone"] };
    const theirs = project(draft({ notes: [note("n_gone")], comments: [comment("k", { replies: [reply("r_gone", "No")] }), comment("k_gone"), comment("k_on_gone", { note: "n_gone" })] }));
    expect(planImport(ours, theirs, "Len")[0]).toMatchObject({ kind: "same", nothing: true });
  });

  it("is found by its text, if it's another draft there with the same script", () => {
    const ours = project(draft({ id: "d_here", name: "Draft 3" }));
    const theirs = project(draft({ id: "d_there", name: "Ruth's", comments: [comment("k_len")] }));
    expect(planImport(ours, theirs, "Len")[0]).toMatchObject({ kind: "same", into: "d_here", as: "Draft 3", comments: 1 });
  });
});

describe("importing a draft that isn't here", () => {
  it("takes another project's first draft, or one from a file from before drafts, as new: the same id isn't the same draft", () => {
    const ours = project(draft({ script: [line("Ours.")], edits: { c_me: 4 } }));
    const another = project(draft({ made: T2, script: [line("Theirs.")], edits: {} }));
    expect(planImport(ours, another, "Len")[0]).toMatchObject({ kind: "new", as: "Draft 1 (Len)", nothing: false });
    const old = project(firstDraft([line("A wholly other script.")]));
    expect(planImport({ ...ours, drafts: [{ ...ours.drafts[0], made: "" }] }, old, "Old")[0]).toMatchObject({ kind: "new", nothing: false });
    // From before drafts, but the same text: the same draft.
    expect(planImport(ours, project(firstDraft([line("Ours.")])), "Old")[0]).toMatchObject({ kind: "same", into: "d1", nothing: true });
  });

  it("brings it in as a new draft with its notes and comments, just after the draft it was here; named for where it's from if the name's taken", () => {
    const ours = project(draft(), draft({ id: "d_2", name: "Draft 2", script: [line("Other.")] }));
    // Changed there: its text and its count of changes in that copy.
    const theirs = project(draft({ script: [...script, line("They leave.")], edits: { c_me: 2, c_len: 5 }, notes: [note("n_len")], comments: [comment("k_len")] }));
    const [plan] = planImport(ours, theirs, "Len");
    expect(plan).toMatchObject({ kind: "new", as: "Draft 1 (Len)", notes: 1, comments: 1, nothing: false, deleted: false });
    const after = applyImport(ours, theirs, ["d1"], opts());
    expect(after.drafts.map((d) => d.name)).toEqual(["Draft 1", "Draft 1 (Len)", "Draft 2"]);
    expect(after.drafts[1]).toMatchObject({ id: "d_1", script: theirs.drafts[0].script });
    expect(after.drafts[1].comments.map((c) => c.id)).toEqual(["k_len"]);
    expect(after.drafts[0]).toBe(ours.drafts[0]); // nothing here written over
  });

  it("puts a draft that was never here at the end, under its own name and id", () => {
    const ours = project(draft());
    const theirs = project(draft({ id: "d_len", name: "Len's pass", script: [line("Len's.")] }));
    expect(planImport(ours, theirs, "Len")[0]).toMatchObject({ kind: "new", as: "Len's pass" });
    expect(applyImport(ours, theirs, ["d_len"], opts()).drafts.map((d) => [d.id, d.name])).toEqual([
      ["d1", "Draft 1"],
      ["d_len", "Len's pass"],
    ]);
  });

  it("brings in a draft deleted here only if asked, with an id of its own (the old one stays deleted)", () => {
    const ours = { ...project(draft()), deleted: ["d_gone"] };
    const theirs = project(draft({ id: "d_gone", name: "Old", script: [line("Old.")] }));
    expect(planImport(ours, theirs, "Len")[0]).toMatchObject({ kind: "new", as: "Old", deleted: true });
    expect(applyImport(ours, theirs, [], opts())).toBe(ours);
    const after = applyImport(ours, theirs, ["d_gone"], opts());
    expect(after.drafts.map((d) => [d.id, d.name])).toEqual([
      ["d1", "Draft 1"],
      ["d_1", "Old"],
    ]);
  });
});
