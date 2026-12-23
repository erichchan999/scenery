import { describe, expect, it } from "vitest";
import { ONE_GROUP, isShowing, moveTab, readGroups, readTab, shownIn, toggleSplit, type Groups } from "./tabs";

const ONE: Groups = [["cards", "script"]];
const SPLIT: Groups = [["cards"], ["script"]];

describe("moving a tab", () => {
  it("to the left or right of a page: side by side", () => {
    expect(moveTab(ONE, "script", { beside: 0, side: "right" })).toEqual([["cards"], ["script"]]);
    expect(moveTab(ONE, "script", { beside: 0, side: "left" })).toEqual([["script"], ["cards"]]);
    expect(moveTab(ONE, "cards", { beside: 0, side: "right" })).toEqual([["script"], ["cards"]]);
    // To the other side of the other one: they change places.
    expect(moveTab(SPLIT, "script", { beside: 0, side: "left" })).toEqual([["script"], ["cards"]]);
    expect(moveTab(SPLIT, "cards", { beside: 1, side: "right" })).toEqual([["script"], ["cards"]]);
  });

  it("beside itself, or where it already is: nothing changes", () => {
    expect(moveTab(SPLIT, "script", { beside: 1, side: "left" })).toEqual(SPLIT);
    expect(moveTab(SPLIT, "script", { beside: 0, side: "right" })).toEqual(SPLIT);
    expect(moveTab(ONE, "cards", { into: 0, at: 0 })).toEqual(ONE);
    expect(moveTab(ONE, "cards", { into: 0, at: 1 })).toEqual(ONE);
  });

  it("onto a tab bar: in among its tabs, the side it left going if it's empty", () => {
    expect(moveTab(SPLIT, "script", { into: 0, at: 0 })).toEqual([["script", "cards"]]);
    expect(moveTab(SPLIT, "script", { into: 0, at: 1 })).toEqual([["cards", "script"]]);
    expect(moveTab(SPLIT, "cards", { into: 1, at: 1 })).toEqual([["script", "cards"]]);
    // Along its own bar.
    expect(moveTab(ONE, "cards", { into: 0, at: 2 })).toEqual([["script", "cards"]]);
    expect(moveTab(ONE, "script", { into: 0, at: 0 })).toEqual([["script", "cards"]]);
  });
});

describe("arrangements", () => {
  it("to begin with: the script and then the cards, one at a time, the script showing", () => {
    expect(ONE_GROUP).toEqual([["script", "cards"]]);
    expect(readTab(undefined)).toBe("script");
    expect(readTab("cards")).toBe("cards");
  });

  it("in one group, the tab worked in shows; side by side, both do", () => {
    expect(shownIn(["cards", "script"], "script")).toBe("script");
    expect(shownIn(["cards"], "script")).toBe("cards");
    expect(isShowing(ONE, "cards", "script")).toBe(false);
    expect(isShowing(SPLIT, "cards", "script")).toBe(true);
  });

  it("Ctrl+\\ splits them in their order, and puts them back the same", () => {
    expect(toggleSplit(ONE)).toEqual(SPLIT);
    expect(toggleSplit(SPLIT)).toEqual(ONE);
    expect(toggleSplit([["script"], ["cards"]])).toEqual([["script", "cards"]]);
  });

  it("from a file: only an arrangement of every tab once", () => {
    expect(readGroups([["script"], ["cards"]])).toEqual([["script"], ["cards"]]);
    expect(readGroups(ONE)).toEqual(ONE);
    expect(readGroups(undefined)).toEqual(ONE_GROUP);
    expect(readGroups([["cards", "script"], []])).toEqual(ONE_GROUP);
    expect(readGroups([["cards", "cards"]])).toEqual(ONE_GROUP);
  });
});
