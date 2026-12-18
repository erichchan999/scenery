import { describe, expect, it } from "vitest";
import { BoardFileError, DEFAULT_VIEW, emptyBoard, fileNameFromTitle, parseBoardFile, serialize, titleFromFileName } from "./fileFormat";
import { sampleBoard } from "./sample";

const file = (patch: Record<string, unknown>) => JSON.stringify({ format: "scenery", version: 3, title: "T", cards: {}, timeline: [], scratch: {}, ...patch });

describe("serialize / parseBoardFile", () => {
  it("round-trips a board and its view", () => {
    const board = sampleBoard();
    const view = { split: 0.6, pan: { x: -120.5, y: 33 }, zoom: 0.75, timelineZoom: 1.5, tab: "script" as const, groups: [["script"], ["cards"]] as const, sideSplit: 0.35, scriptZoom: 1.25 };
    const back = parseBoardFile(serialize(board, view));
    expect(back.board).toEqual(board);
    expect(back.view).toEqual(view);
  });

  it("writes readable JSON with the format marker first", () => {
    const text = serialize(emptyBoard("Heist"), DEFAULT_VIEW);
    expect(text.startsWith('{\n  "format": "scenery",\n  "version": 4,\n  "title": "Heist"')).toBe(true);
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
    expect(view).toEqual({ split: 0.5, pan: { x: 1, y: 2 }, zoom: 0.8, timelineZoom: 1, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1 });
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

describe("the script in the file (version 3)", () => {
  it("writes the script one line of the file per line of the script, so it reads like one", () => {
    const text = serialize({ ...emptyBoard("Heist"), script: [{ type: "scene", text: 'INT. "BANK"' }, { type: "action", text: "Quiet." }] }, DEFAULT_VIEW);
    expect(text).toContain('  "script": [\n    { "type": "scene", "text": "INT. \\"BANK\\"" },\n    { "type": "action", "text": "Quiet." }\n  ],\n');
    expect(JSON.parse(text).script).toHaveLength(2);
  });

  it("opens a file from before the script with an empty one, on the Cards tab", () => {
    const { board, view } = parseBoardFile(file({ version: 2 }));
    expect(board.script).toEqual([{ type: "scene", text: "" }]);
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
    expect(board.script).toEqual([
      { type: "dialogue", text: "Hi. There." },
      { type: "action", text: "La." },
    ]);
    expect(parseBoardFile(file({ script: "not a list" })).board.script).toEqual([{ type: "scene", text: "" }]);
  });
});

describe("the title page in the file (version 4)", () => {
  it("writes it after the script, and reads it back", () => {
    const titlePage = { credit: "", authors: "Ruth Okafor\nLen Hale", source: "", draft: "First draft", contact: "ruth@example.com" };
    const text = serialize({ ...emptyBoard("Heist"), titlePage }, DEFAULT_VIEW);
    expect(text).toContain('  ],\n  "titlePage": {\n    "credit": "",\n    "authors": "Ruth Okafor\\nLen Hale",');
    expect(parseBoardFile(text).board.titlePage).toEqual(titlePage);
  });

  it("opens a file from before the title page with an empty one, and repairs one it can't read", () => {
    const empty = { credit: "", authors: "", source: "", draft: "", contact: "" };
    expect(parseBoardFile(file({ version: 3 })).board.titlePage).toEqual(empty);
    expect(parseBoardFile(file({ version: 4, titlePage: "Me" })).board.titlePage).toEqual(empty);
    expect(parseBoardFile(file({ version: 4, titlePage: { authors: 7, contact: "a\r\nb" } })).board.titlePage).toEqual({ ...empty, contact: "a\nb" });
  });
});
