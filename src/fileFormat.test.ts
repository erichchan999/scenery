import { describe, expect, it } from "vitest";
import { BoardFileError, DEFAULT_VIEW, emptyBoard, fileNameFromTitle, parseBoardFile, serialize, titleFromFileName } from "./fileFormat";
import { sampleBoard } from "./sample";

const file = (patch: Record<string, unknown>) => JSON.stringify({ format: "scenery", version: 2, title: "T", cards: {}, timeline: [], scratch: {}, ...patch });

describe("serialize / parseBoardFile", () => {
  it("round-trips a board and its view", () => {
    const board = sampleBoard();
    const view = { split: 0.6, pan: { x: -120.5, y: 33 }, zoom: 0.75, timelineZoom: 1.5 };
    const back = parseBoardFile(serialize(board, view));
    expect(back.board).toEqual(board);
    expect(back.view).toEqual(view);
  });

  it("writes readable JSON with the format marker first", () => {
    const text = serialize(emptyBoard("Heist"), DEFAULT_VIEW);
    expect(text.startsWith('{\n  "format": "scenery",\n  "version": 2,\n  "title": "Heist"')).toBe(true);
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
    expect(view).toEqual({ split: 0.5, pan: { x: 1, y: 2 }, zoom: 0.8, timelineZoom: 1 });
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
