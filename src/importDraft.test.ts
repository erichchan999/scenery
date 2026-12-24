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
const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({
  id,
  by: "p_len",
  at: T1,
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
  element: true,
  from: at(1, 0),
  to: at(1, 27),
  quote: "The vault door stands open.",
  body: textBody(id),
  ...patch,
});
const reply = (id: string, text: string): Reply => ({ id, by: "p_len", at: T1, body: textBody(text) });
const draft = (patch: Partial<Draft> = {}): Draft => ({ ...firstDraft(script), made: T1, ...patch });
const project = (...drafts: Draft[]): Board => ({ ...emptyBoard("Heist"), drafts, people: { p_me: { name: "Guest" } } });
const opts = () => {
  let n = 0;
  return { newId: (p: string) => `${p}${++n}`, from: "Len" };
};

describe("importing a project's drafts", () => {
  it("brings even one that looks the same as a draft here as a new draft at the end, named for where it's from; nothing here changes", () => {
    const ours = project(draft({ comments: [comment("k_mine")] }), draft({ id: "d_2", name: "Draft 2", script: [line("Other.")] }));
    // A copy of this project sent back: the same draft, with a note, a comment and a reply on it there.
    const theirs = { ...project(draft({ notes: [note("n_len")], comments: [comment("k_mine", { replies: [reply("r_len", "Agreed.")] }), comment("k_len", { note: "n_len" })] })), people: { p_len: { name: "Guest" } } };
    expect(planImport(ours, theirs, "Len")).toEqual([{ id: "d1", name: "Draft 1", as: "Draft 1 (Len)", notes: 1, comments: 2 }]);
    const after = applyImport(ours, theirs, ["d1"], opts());
    expect(after.drafts.map((d) => d.name)).toEqual(["Draft 1", "Draft 2", "Draft 1 (Len)"]);
    expect(after.drafts[0]).toBe(ours.drafts[0]);
    expect(after.drafts[1]).toBe(ours.drafts[1]);
    const d = after.drafts[2];
    expect(d.script).toEqual(script);
    expect(after.people).toEqual({ p_me: { name: "Guest" }, p_len: { name: "Guest" } });
    // Ids of its own, for it and all that's on it, a comment on a note still on that note.
    expect(d.id).not.toBe("d1");
    expect(d.notes.map((x) => x.id)).toEqual(["n_1"]);
    expect(d.comments.map((c) => [c.id, c.note])).toEqual([
      ["k_2", null],
      ["k_4", "n_1"],
    ]);
    expect(d.comments[0].replies.map((r) => [r.id, r.body])).toEqual([["r_3", textBody("Agreed.")]]);
  });

  it("keeps a name no draft here has; gives each of several the name it'd have if all came in, and that's the name it comes in as, whichever are asked for", () => {
    const ours = project(draft());
    const theirs = project(draft({ id: "d_len", name: "Len's pass" }), draft({ id: "d_a" }), draft({ id: "d_b" }));
    expect(planImport(ours, theirs, "Len").map((p) => p.as)).toEqual(["Len's pass", "Draft 1 (Len)", "Draft 1 (Len) 2"]);
    expect(applyImport(ours, theirs, ["d_len", "d_b"], opts()).drafts.map((d) => d.name)).toEqual(["Draft 1", "Len's pass", "Draft 1 (Len) 2"]);
  });

  it("names one that was exported by itself, and has its name in its file's already, as its file is", () => {
    const ours = project(draft({ id: "d_2", name: "Draft 2" }));
    const as = (from: string, title = "Heist") => planImport(ours, { ...project(draft({ id: "d_2", name: "Draft 2" })), title }, from)[0].as;
    expect(as("Heist - Draft 2")).toBe("Heist - Draft 2");
    expect(as("Heist - Draft 2 LEN")).toBe("Heist - Draft 2 LEN");
    expect(as("Back from Len")).toBe("Draft 2 (Back from Len)");
    // As a file's name has the title: without what one can't have.
    expect(as("Who - Draft 2 (1)", "Who?")).toBe("Who - Draft 2 (1)");
    // Not if there's no need: no draft here has its name.
    expect(planImport(project(draft()), project(draft({ id: "d_2", name: "Draft 2" })), "Heist - Draft 2")[0].as).toBe("Draft 2");
  });

  it("asked for none, changes nothing", () => {
    const ours = project(draft());
    expect(applyImport(ours, project(draft()), [], opts())).toBe(ours);
  });
});
