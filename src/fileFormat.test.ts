import { describe, expect, it } from "vitest";
import { BoardFileError, DEFAULT_VIEW, emptyBoard, fileNameFromTitle, parseBoardFile, serialize, titleFromFileName } from "./fileFormat";
import { sampleBoard } from "./sample";
import { firstDraft } from "./drafts";
import { emptyTitlePage, type Board, type Comment, type Draft, type Note } from "./model";
import { textBlock, textBody } from "./blocks";
import type { ScriptLine } from "./script";

const file = (patch: Record<string, unknown>) => JSON.stringify({ format: "scenery", version: 3, title: "T", cards: {}, timeline: [], scratch: {}, ...patch });

describe("serialize / parseBoardFile", () => {
  it("round-trips a board and its view", () => {
    const board = sampleBoard();
    const view = { split: 0.6, pan: { x: -120.5, y: 33 }, zoom: 0.75, timelineZoom: 1.5, tab: "script" as const, groups: [["script"], ["cards"]] as const, sideSplit: 0.35, scriptZoom: 1.25, draft: "d1" };
    const back = parseBoardFile(serialize(board, view));
    expect(back.board).toEqual(board);
    expect(back.view).toEqual(view);
  });

  it("writes readable JSON with the format marker first", () => {
    const text = serialize(emptyBoard("Heist"), DEFAULT_VIEW);
    expect(text.startsWith('{\n  "format": "scenery",\n  "version": 5,\n  "title": "Heist"')).toBe(true);
  });
});

describe("parseBoardFile refuses what isn't a board", () => {
  it.each([
    ["not JSON", "{ nope"],
    ["some other JSON", '{"name": "package"}'],
    ["a JSON array", "[]"],
    ["a newer version", file({ version: 99 })],
  ])("%s", (_, text) => {
    expect(() => parseBoardFile(text)).toThrow(BoardFileError);
  });

  it("says a file with no usable version has none, not that it's newer", () => {
    expect(() => parseBoardFile(file({ version: undefined }))).toThrow("it has no version number");
    expect(() => parseBoardFile(file({ version: "1" }))).toThrow("it has no version number");
    expect(() => parseBoardFile(file({ version: 99 }))).toThrow("newer version");
  });
});

describe("parseBoardFile repairs small problems without losing cards", () => {
  it("fills in missing card fields and drops unknown colours", () => {
    const { board } = parseBoardFile(file({ cards: { a: { text: 5, color: "chartreuse" } }, timeline: [{ type: "card", id: "a" }] }));
    expect(board.cards.a).toEqual({ text: "", color: null });
  });

  it("drops timeline entries for missing cards and duplicates", () => {
    const { board } = parseBoardFile(
      file({
        cards: { a: { text: "A" } },
        timeline: [{ type: "card", id: "a" }, { type: "card", id: "ghost" }, { type: "card", id: "a" }, { type: "divider", id: "d", label: "Act" }, "junk"],
      }),
    );
    expect(board.timeline).toEqual([
      { type: "card", id: "a" },
      { type: "divider", id: "d", label: "Act" },
    ]);
  });

  it("keeps a card that's in both places only in the timeline", () => {
    const { board } = parseBoardFile(file({ cards: { a: {} }, timeline: [{ type: "card", id: "a" }], scratch: { a: { x: 1, y: 2 } } }));
    expect(board.scratch).toEqual({});
  });

  it("puts a card that's nowhere into the scratch area", () => {
    const { board } = parseBoardFile(file({ cards: { a: {}, b: {} }, scratch: { a: { x: 100, y: 0 } } }));
    expect(board.scratch.b).toEqual({ x: 340, y: 40 });
  });

  it("falls back to defaults for a missing or silly view", () => {
    expect(parseBoardFile(file({})).view).toEqual(DEFAULT_VIEW);
    const { view } = parseBoardFile(file({ view: { split: 5, zoom: 0, pan: { x: "a" }, timelineZoom: 9 } }));
    expect(view.split).toBe(0.85);
    expect(view.zoom).toBe(0.2);
    expect(view.pan.x).toBe(DEFAULT_VIEW.pan.x);
    expect(view.timelineZoom).toBe(2);
  });

  it("opens a board saved before the timeline could zoom at 100%", () => {
    const { view } = parseBoardFile(file({ view: { split: 0.5, pan: { x: 1, y: 2 }, zoom: 0.8 } }));
    expect(view).toEqual({ split: 0.5, pan: { x: 1, y: 2 }, zoom: 0.8, timelineZoom: 1, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" });
  });

  it("loads ids that are names every object has, without mixing them up", () => {
    const { board } = parseBoardFile(
      file({
        cards: { ["__proto__"]: { text: "P" }, constructor: { text: "C" } },
        timeline: [{ type: "divider", id: "toString", label: "Act" }, { type: "card", id: "__proto__" }, { type: "card", id: "valueOf" }],
        scratch: { constructor: { x: 1, y: 2 } },
      }),
    );
    expect(board.timeline).toEqual([
      { type: "divider", id: "toString~", label: "Act" },
      { type: "card", id: "__proto__~" },
    ]);
    expect(Object.keys(board.cards).sort()).toEqual(["__proto__~", "constructor~"]);
    expect(board.cards["__proto__~"].text).toBe("P");
    expect(board.scratch).toEqual({ "constructor~": { x: 1, y: 2 } });
  });

  it("opens a version 1 board, its cards' headings and summaries as their text", () => {
    const { board } = parseBoardFile(
      file({
        version: 1,
        cards: { a: { heading: "INT. A", summary: "One\nTwo", color: "red" }, b: { heading: "Idea", summary: "" }, c: { heading: "  ", summary: "Note" } },
        scratch: { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, c: { x: 0, y: 0 } },
      }),
    );
    expect(board.cards).toEqual({ a: { text: "INT. A\nOne\nTwo", color: "red" }, b: { text: "Idea", color: null }, c: { text: "Note", color: null } });
  });

  it("names an untitled board", () => {
    expect(parseBoardFile(file({ title: "  " })).board.title).toBe("Untitled");
  });
});

describe("titleFromFileName", () => {
  it.each([
    ["Heist.scenery", "Heist"],
    ["The Last Fare.SCENERY", "The Last Fare"],

    [".scenery", "Untitled"],
  ])("%s → %s", (name, title) => expect(titleFromFileName(name)).toBe(title));
});

describe("fileNameFromTitle", () => {
  it("names a downloaded copy after the board", () => {
    expect(fileNameFromTitle("Heist")).toBe("Heist.scenery");
    expect(fileNameFromTitle("The Last Fare")).toBe("The Last Fare.scenery");
  });

  it("leaves out what a file name can't have, and round-trips the title where it can", () => {
    expect(fileNameFromTitle('Act 1: "Heist" / draft?')).toBe("Act 1 Heist draft.scenery");
    expect(fileNameFromTitle("  ..Hidden.  ")).toBe("Hidden.scenery");
    expect(titleFromFileName(fileNameFromTitle("Heist"))).toBe("Heist");
  });

  it("keeps a long name short without splitting a character in two", () => {
    expect(fileNameFromTitle("a".repeat(119) + "🎬🎬")).toBe("a".repeat(119) + "🎬.scenery");
  });

  it("is never empty", () => {
    expect(fileNameFromTitle("")).toBe("Untitled.scenery");
    expect(fileNameFromTitle("???")).toBe("Untitled.scenery");
  });
});

const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
const draftOne = (b: Board) => b.drafts[0];

describe("files from before drafts (versions 3 and 4)", () => {
  it("open with one draft, Draft 1, of the script they have", () => {
    const { board, view } = parseBoardFile(file({ version: 3, script: [{ type: "scene", text: "INT. BANK" }, { type: "action", text: "Quiet." }] }));
    expect(board.drafts).toEqual([firstDraft([line("INT. BANK", "scene"), line("Quiet.")])]);
    expect(board.drafts[0]).toMatchObject({ id: "d1", name: "Draft 1", comments: [] });
    expect(view.draft).toBe("d1");
    expect(board.people).toEqual({});
    expect(board.deleted).toEqual([]);
  });

  it("opens a file from before the script with an empty one, on the Cards tab", () => {
    const { board, view } = parseBoardFile(file({ version: 2 }));
    expect(draftOne(board).script).toEqual([{ type: "scene", text: "" }]);
    expect(view.tab).toBe("cards");
    expect(view.scriptZoom).toBe(1);
  });

  it("opens on the tab it was saved on, at its zoom", () => {
    const { view } = parseBoardFile(file({ version: 3, view: { tab: "script", scriptZoom: 1.5 } }));
    expect(view.tab).toBe("script");
    expect(view.scriptZoom).toBe(1.5);
    expect(parseBoardFile(file({ view: { tab: "mind map", scriptZoom: 40 } })).view).toMatchObject({ tab: "cards", groups: [["cards", "script"]], scriptZoom: 2 });
    // Side by side, either way round; tabs it can't make sense of are back in one group.
    const groups = (v: unknown) => parseBoardFile(file({ view: { groups: v, sideSplit: 0.99 } })).view;
    expect(groups([["script"], ["cards"]])).toMatchObject({ groups: [["script"], ["cards"]], sideSplit: 0.8 });
    expect(groups([["script", "cards"]]).groups).toEqual([["script", "cards"]]);
    for (const bad of [[["cards"]], [["cards", "cards"]], [["cards"], ["script"], []], [["cards", "script", "notes"]], "both", null])
      expect(groups(bad).groups).toEqual([["cards", "script"]]);
  });

  it("repairs a script without losing lines", () => {
    const { board } = parseBoardFile(file({ version: 3, script: [{ type: "dialogue", text: "Hi.\nThere." }, { type: "song", text: "La." }, 7] }));
    expect(draftOne(board).script).toEqual([
      { type: "dialogue", text: "Hi. There." },
      { type: "action", text: "La." },
    ]);
    expect(draftOne(parseBoardFile(file({ script: "not a list" })).board).script).toEqual([{ type: "scene", text: "" }]);
  });

  it("brings the title page into the draft, repairing one it can't read", () => {
    const empty = emptyTitlePage();
    const page = { credit: "", authors: "Ruth Okafor\nLen Hale", source: "", draft: "First draft", contact: "ruth@example.com" };
    expect(draftOne(parseBoardFile(file({ version: 4, titlePage: page })).board).titlePage).toEqual(page);
    expect(draftOne(parseBoardFile(file({ version: 3 })).board).titlePage).toEqual(empty);
    expect(draftOne(parseBoardFile(file({ version: 4, titlePage: "Me" })).board).titlePage).toEqual(empty);
    expect(draftOne(parseBoardFile(file({ version: 4, titlePage: { authors: 7, contact: "a\r\nb" } })).board).titlePage).toEqual({ ...empty, contact: "a\nb" });
  });
});

describe("drafts, notes and comments in the file (version 5)", () => {
  const script = [line("INT. BANK - NIGHT", "scene"), line("The vault door stands open."), line("RUTH", "character"), line("Too easy.", "dialogue")];
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const SONG = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
  const comment = (patch: Partial<Comment> = {}): Comment => ({
    id: "k_one",
    by: "p_ruth",
    at: "2026-12-20T10:00:00.000Z",
    changed: "2026-12-20T10:00:00.000Z",
    note: null,
    from: { line: 1, offset: 4 },
    to: { line: 1, offset: 14 },
    quote: "vault door",
    body: textBody("Why open?"),
    status: "open",
    replies: [],
    ...patch,
  });
  const note: Note = {
    id: "n_one",
    by: "p_ruth",
    at: "2026-12-20T09:00:00.000Z",
    changed: "2026-12-20T09:30:00.000Z",
    element: true,
    from: { line: 1, offset: 0 },
    to: { line: 1, offset: 27 },
    quote: "The vault door stands open.",
    body: [textBlock("The vault, as I see it:"), { type: "image", src: PNG, alt: "Vault", width: 1, height: 1 }, { type: "spotify", url: SONG }],
  };
  const draft = (patch: Partial<Draft> = {}): Draft => ({ ...firstDraft(script), made: "2026-12-01T09:00:00.000Z", by: "p_ruth", ...patch });
  const project = (): Board => ({
    ...emptyBoard("Heist"),
    drafts: [
      draft({ edits: { c1: 3 }, comments: [comment()] }),
      draft({
        id: "d_two",
        name: "Producer's pass",
        from: "d1",
        edits: { c1: 1, c2: 4 },
        titlePage: { ...emptyTitlePage(), draft: "Second draft" },
        notes: [note],
        comments: [
          comment({
            id: "k_two",
            from: { line: 2, offset: 0 },
            to: { line: 3, offset: 9 },
            quote: "RUTH\nToo easy.",
            body: [textBlock("Tighter. Like this?"), { type: "script", lines: [line("RUTH", "character"), line("Easy.", "dialogue")] }, textBlock("Or cut it.")],
            replies: [{ id: "r_1", by: "p_len", at: "2026-12-20T11:00:00.000Z", changed: "2026-12-20T11:05:00.000Z", body: textBody("Agreed.") }],
          }),
          comment({ id: "k_three", status: "resolved", body: textBody("Done") }),
          comment({ id: "k_four", note: "n_one", from: { line: 1, offset: 0 }, to: { line: 1, offset: 0 }, quote: "", body: textBody("Love the song.") }),
        ],
      }),
    ],
    people: { p_ruth: { name: "Guest" }, p_len: { name: "Guest" } },
    deleted: ["k_gone", "d_gone"],
  });

  it("round-trips drafts, notes, comments, replies, all they say, people and what was deleted", () => {
    const board = project();
    const view = { ...DEFAULT_VIEW, draft: "d_two" };
    const back = parseBoardFile(serialize(board, view));
    expect(back.board).toEqual(board);
    expect(back.view.draft).toBe("d_two");
  });

  it("writes each draft's script, and the script in a comment, one line of the file to a line", () => {
    const text = serialize(project(), DEFAULT_VIEW);
    expect(text).toContain('      "script": [\n        { "type": "scene", "text": "INT. BANK - NIGHT" },\n        { "type": "action", "text": "The vault door stands open." },');
    expect(text).toMatch(/"from": \[2, 0\],\n\s+"to": \[3, 9\],/);
    expect(text).toMatch(/\{ "type": "script", "lines": \[\n\s+\{ "type": "character", "text": "RUTH" \},\n\s+\{ "type": "dialogue", "text": "Easy." \}\n\s+\] \}/);
    expect(text).toContain(`{ "type": "spotify", "url": "${SONG}" }`);
    expect(text).toContain('"element": true,');
    expect(text).toContain('"note": "n_one",');
    expect(text).toContain('"edits": { "c1": 1, "c2": 4 },');
    expect(text).toContain('  "deleted": ["k_gone", "d_gone"],\n');
    expect(JSON.parse(text).drafts).toHaveLength(2);
  });

  it("opens on the newest draft if it doesn't say which, or names one that isn't there", () => {
    const text = serialize(project(), { ...DEFAULT_VIEW, draft: "d_nope" });
    expect(parseBoardFile(text).view.draft).toBe("d_two");
  });

  it("repairs drafts and comments without losing any", () => {
    const { board } = parseBoardFile(
      file({
        version: 5,
        drafts: [
          { script: [{ type: "action", text: "One." }], comments: [{ text: "Hm", from: [0, 9], to: [-3, 1], status: "maybe" }, { id: 5, from: "x", to: [9, 9] }] },
          { id: "d1", name: "  ", script: "nope", comments: "nope", notes: "nope" },
          {
            id: "d_s",
            script: [{ type: "action", text: "Two lines" }, { type: "action", text: "of it." }],
            notes: [{ id: "n_a", element: true, from: [0, 3], to: [0, 4], body: [{ type: "text", text: " A thought " }, { type: "image", src: "https://example.com/spy.png" }, { type: "spotify", url: "https://example.com/song" }, { type: "video" }, "junk"] }],
            comments: [
              { id: "k", at: "t", from: [0, 2], to: [1, 3], text: "Shorter?", suggestion: [{ type: "song", text: "x\ny" }], status: "accepted" },
              { id: "k_n", note: "n_a", body: [{ type: "text", text: "Yes" }], status: "rejected" },
              { id: "k_lost", note: "n_gone", from: [1, 1], to: [1, 4], body: [{ type: "text", text: "On a note deleted" }] },
            ],
          },
          "junk",
        ],
        deleted: ["a", 3, "a"],
        people: { p: { name: 4 }, q: "x" },
      }),
    );
    expect(board.drafts.map((d) => [d.id, d.name])).toEqual([
      ["d1", "Draft 1"],
      ["d1~", "Draft 2"],
      ["d_s", "Draft 3"],
    ]);
    const [a, b, s] = board.drafts;
    // Out of the script, back in it; the wrong way round, put the right way.
    expect(a.comments[0]).toMatchObject({ id: "k1", from: { line: 0, offset: 1 }, to: { line: 0, offset: 4 }, status: "open", note: null, body: [textBlock("Hm")] });
    expect(a.comments[1]).toMatchObject({ id: "k2", from: { line: 0, offset: 0 }, to: { line: 0, offset: 4 } });
    expect(b.script).toEqual([{ type: "scene", text: "" }]);
    expect(b.comments).toEqual([]);
    expect(b.notes).toEqual([]);
    // A note on an element is on all of it; it says only what can be read, and nothing from elsewhere.
    expect(s.notes[0]).toMatchObject({ id: "n_a", element: true, from: { line: 0, offset: 0 }, to: { line: 0, offset: 9 }, body: [textBlock("A thought")] });
    // A suggested edit, from before, is some script in what the comment says; taken or not, it's resolved.
    // When it was changed is when it was written, if it doesn't say.
    expect(s.comments[0]).toMatchObject({ from: { line: 0, offset: 2 }, to: { line: 1, offset: 3 }, changed: "t", status: "resolved", body: [textBlock("Shorter?"), { type: "script", lines: [{ type: "action", text: "x y" }] }] });
    expect(s.comments[1]).toMatchObject({ note: "n_a", status: "resolved", body: [textBlock("Yes")] });
    // On a note that isn't there: kept, on nothing.
    expect(s.comments[2]).toMatchObject({ note: null, from: { line: 1, offset: 1 }, to: { line: 1, offset: 1 } });
    expect(board.deleted).toEqual(["a"]);
    expect(board.people).toEqual({ p: { name: "" } });
  });

  it("opens a file whose drafts can't be read with one made of what it has", () => {
    const { board, view } = parseBoardFile(file({ version: 5, drafts: [], script: [{ type: "action", text: "Kept." }] }));
    expect(board.drafts).toEqual([firstDraft([line("Kept.")])]);
    expect(view.draft).toBe("d1");
  });
});
