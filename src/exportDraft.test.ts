import { describe, expect, it } from "vitest";
import { draftFile, draftFileTitle } from "./exportDraft";
import { DEFAULT_VIEW, fileNameFromTitle, parseBoardFile } from "./fileFormat";
import { textBody } from "./blocks";
import { firstDraft } from "./drafts";
import { emptyTitlePage, type Board, type Comment, type Draft, type Note } from "./model";
import { sampleBoard } from "./sample";

const at = (line: number, offset: number) => ({ line, offset });
const AT = "2026-12-20T10:00:00.000Z";
const NOTE: Note = { id: "n_1", element: true, from: at(0, 0), to: at(0, 5), quote: "Rain.", body: textBody("Sodium light.") };
const COMMENT: Comment = {
  id: "k_1",
  by: "p_len",
  at: AT,
  note: "n_1",
  from: at(0, 0),
  to: at(0, 5),
  quote: "Rain.",
  body: textBody("How hard?"),
  status: "resolved",
  replies: [{ id: "r_1", by: "p_me", at: AT, body: textBody("Hard.") }],
};
const SECOND: Draft = {
  id: "d_2",
  name: "Draft 2",
  made: AT,
  locked: true,
  script: [{ type: "action", text: "Rain.", style: "11111" }],
  titlePage: { ...emptyTitlePage(), authors: "Ruth Okafor" },
  notes: [NOTE],
  comments: [COMMENT],
};
/** The sample project (its cards, its first draft), with a second draft, and someone who's only written on the first. */
const project = (): Board => {
  const b = sampleBoard();
  const first = { ...b.drafts[0], comments: [{ ...COMMENT, id: "k_0", by: "p_else", note: null, replies: [] }] };
  return { ...b, drafts: [first, SECOND], people: { p_len: { name: "Guest" }, p_me: { name: "Guest" }, p_else: { name: "Guest" } }, deleted: ["d_0"] };
};

describe("a draft exported by itself", () => {
  it("is a project with just that draft in it, as it is: its title page, notes, comments (resolved ones too) and lock; the project's title, the people on it, and nothing else of the project's", () => {
    const { board } = parseBoardFile(draftFile(project(), SECOND));
    expect(board).toEqual({
      title: "The Last Fare",
      cards: {},
      timeline: [],
      scratch: {},
      drafts: [SECOND],
      people: { p_len: { name: "Guest" }, p_me: { name: "Guest" } },
      deleted: [],
    });
  });

  it("opens on its script", () => {
    expect(parseBoardFile(draftFile(project(), SECOND)).view).toEqual({ ...DEFAULT_VIEW, tab: "script", draft: "d_2" });
  });

  it("is called after the project and the draft, so that it isn't taken for the project's own file", () => {
    const named = (title: string, name: string) => fileNameFromTitle(draftFileTitle({ title }, { ...firstDraft(), name }));
    expect(named("Heist", "Draft 2")).toBe("Heist - Draft 2.scenery");
    expect(named("Who?", "Len's / Ruth's")).toBe("Who - Len's Ruth's.scenery");
  });
});
