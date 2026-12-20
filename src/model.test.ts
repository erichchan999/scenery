import { describe, expect, it } from "vitest";
import { UNTITLED_DIVIDER, sceneNumbers, dividerName, type TimelineItem } from "./model";
import { sampleBoard } from "./sample";

describe("sceneNumbers", () => {
  it("numbers scenes 1..N straight through act dividers", () => {
    const timeline: TimelineItem[] = [
      { type: "divider", id: "d1", label: "Act I" },
      { type: "card", id: "a" },
      { type: "card", id: "b" },
      { type: "divider", id: "d2", label: "Act II" },
      { type: "card", id: "c" },
    ];
    expect([...sceneNumbers(timeline)]).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
  });
});

describe("sample board", () => {
  it("has every card in exactly one place", () => {
    const b = sampleBoard();
    const inTimeline = b.timeline.flatMap((i) => (i.type === "card" ? [i.id] : []));
    const inScratch = Object.keys(b.scratch);
    const placed = [...inTimeline, ...inScratch];
    expect(new Set(placed).size).toBe(placed.length);
    expect(new Set(placed)).toEqual(new Set(Object.keys(b.cards)));
  });
});

describe("dividerName", () => {
  it("is the label, unless that's empty or only spaces", () => {
    expect(dividerName("Act II")).toBe("Act II");
    expect(dividerName("")).toBe(UNTITLED_DIVIDER);
    expect(dividerName("   ")).toBe(UNTITLED_DIVIDER);
  });
});
