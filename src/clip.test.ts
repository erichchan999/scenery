import { describe, expect, it } from "vitest";
import type { Board } from "./model";
import { firstDraft } from "./drafts";
import { SCRATCH_CARD } from "./model";
import { CASCADE_STEP } from "./ops";
import { clipToText, copyItems, parseClip, pasteIntoScratch, pasteIntoTimeline, serializeClip, textToClip, type ClipItem } from "./clip";

const board = (): Board => ({
  title: "T",
  cards: {
    a: { text: "INT. A\nSum A", color: "red" },
    b: { text: "INT. B", color: null },
    s: { text: "Idea S", color: "blue" },
    t: { text: "Idea T", color: null },
  },
  timeline: [
    { type: "divider", id: "d1", label: "Act I" },
    { type: "card", id: "a" },
    { type: "card", id: "b" },
  ],
  scratch: { s: { x: 100, y: 50 }, t: { x: 300, y: 250 } },
  drafts: [firstDraft()],
  people: {},
  deleted: [],
});
let n = 0;
const newId = (kind: "card" | "divider") => `${kind === "card" ? "c" : "d"}_new${++n}`;

describe("copyItems", () => {
  it("copies in story order, with scratch positions", () => {
    expect(copyItems(board(), ["t", "a", "d1"])).toEqual([
      { type: "divider", label: "Act I" },
      { type: "card", card: { text: "INT. A\nSum A", color: "red" } },
      { type: "card", card: { text: "Idea T", color: null }, at: { x: 300, y: 250 } },
    ]);
  });
});

describe("clipboard formats", () => {
  const items = copyItems(board(), ["d1", "a", "b", "s"]);

  it("our format round-trips", () => {
    expect(parseClip(serializeClip(items))).toEqual(items);
  });

  it("reads a copy made before cards were one text: heading, then summary", () => {
    const old = '{"format":"scenery-clip","version":1,"items":[{"type":"card","card":{"heading":"INT. A","summary":"Sum A","color":"red"}}]}';
    expect(parseClip(old)).toEqual([{ type: "card", card: { text: "INT. A\nSum A", color: "red" } }]);
  });

  it("ignores anything else, and repairs damaged items", () => {
    expect(parseClip("")).toBeNull();
    expect(parseClip("hello")).toBeNull();
    expect(parseClip('{"format":"other"}')).toBeNull();
    expect(parseClip('{"format":"scenery-clip","items":[{"type":"card","card":{"text":3,"color":"mauve"},"at":{"x":"no"}},{"type":"x"}]}')).toEqual([
      { type: "card", card: { text: "", color: null } },
    ]);
  });

  it("plain text: a paragraph per card, act breaks as # lines", () => {
    expect(clipToText(items)).toBe("# Act I\n\nINT. A\nSum A\n\nINT. B\n\nIdea S\n");
  });

  it("plain text pastes back as the same cards and act breaks (without colours)", () => {
    expect(textToClip(clipToText(items))).toEqual([
      { type: "divider", label: "Act I" },
      { type: "card", card: { text: "INT. A\nSum A", color: null } },
      { type: "card", card: { text: "INT. B", color: null } },
      { type: "card", card: { text: "Idea S", color: null } },
    ]);
  });

  it("plain text keeps a card with blank lines in it as one card, and an unnamed act break", () => {
    const tricky: ClipItem[] = [
      { type: "divider", label: "" },
      { type: "card", card: { text: "INT. A\nOne\n\n  \nTwo\n", color: null } },
    ];
    expect(textToClip(clipToText(tricky))).toEqual([
      { type: "divider", label: "" },
      { type: "card", card: { text: "INT. A\nOne\nTwo", color: null } },
    ]);
  });

  it("text from elsewhere: Windows line ends, extra blank lines, a single line", () => {
    expect(textToClip("EXT. ROOF - NIGHT\r\nThey argue.\r\n\r\n\r\n  INT. CAR - LATER  \r\n")).toEqual([
      { type: "card", card: { text: "EXT. ROOF - NIGHT\nThey argue.", color: null } },
      { type: "card", card: { text: "INT. CAR - LATER", color: null } },
    ]);
    expect(textToClip("   \n\n ")).toEqual([]);
  });
});

describe("pasteIntoTimeline", () => {
  it("inserts copies as a block, with new ids", () => {
    const items = copyItems(board(), ["d1", "s"]);
    const { board: b, created } = pasteIntoTimeline(board(), items, 2, newId);
    expect(created).toHaveLength(2);
    expect(b.timeline.map((i) => i.id)).toEqual(["d1", "a", ...created, "b"]);
    expect(b.timeline[2]).toMatchObject({ type: "divider", label: "Act I" });
    expect(b.cards[created[1]]).toEqual({ text: "Idea S", color: "blue" });
    expect(b.scratch[created[1]]).toBeUndefined();
    expect(b.cards.s).toBeDefined(); // the original stays
  });
});

describe("pasteIntoScratch", () => {
  it("centres the first card on the point, keeping the copied arrangement", () => {
    const items = copyItems(board(), ["s", "t"]);
    const { board: b, created } = pasteIntoScratch(board(), items, { x: 1000, y: 1000 }, newId);
    const [s, t] = created.map((id) => b.scratch[id]);
    expect(s).toEqual({ x: 1000 - SCRATCH_CARD.w / 2, y: 1000 - SCRATCH_CARD.h / 2 });
    expect({ x: t.x - s.x, y: t.y - s.y }).toEqual({ x: 200, y: 200 });
  });

  it("with no point, scratch copies land just beside the originals", () => {
    const { board: b, created } = pasteIntoScratch(board(), copyItems(board(), ["s"]), null, newId);
    expect(b.scratch[created[0]]).toEqual({ x: 100 + CASCADE_STEP, y: 50 + CASCADE_STEP });
  });

  it("never lands exactly on top of a card already there", () => {
    const items = copyItems(board(), ["s"]);
    const once = pasteIntoScratch(board(), items, null, newId);
    const twice = pasteIntoScratch(once.board, items, null, newId);
    expect(twice.board.scratch[twice.created[0]]).toEqual({ x: 100 + 2 * CASCADE_STEP, y: 50 + 2 * CASCADE_STEP });
  });

  it("fans out timeline cards and leaves act breaks out", () => {
    const items: ClipItem[] = copyItems(board(), ["d1", "a", "b"]);
    const { board: b, created } = pasteIntoScratch(board(), items, { x: 500, y: 500 }, newId);
    expect(created).toHaveLength(2);
    const [pa, pb] = created.map((id) => b.scratch[id]);
    expect({ x: pb.x - pa.x, y: pb.y - pa.y }).toEqual({ x: CASCADE_STEP, y: CASCADE_STEP });
    expect(b.timeline).toEqual(board().timeline);
  });

  it("with no cards to paste, changes nothing", () => {
    const b = board();
    expect(pasteIntoScratch(b, [{ type: "divider", label: "X" }], null, newId).board).toBe(b);
  });
});
