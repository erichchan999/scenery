import { describe, expect, it } from "vitest";
import { baseName, unusedName } from "./words";

describe("unusedName", () => {
  it("is the name itself when it's free", () => {
    expect(unusedName("Untitled", ["Heist"])).toBe("Untitled");
  });

  it("numbers it from 2 when it's taken, ignoring case and spaces round it", () => {
    expect(unusedName("Untitled", ["untitled "])).toBe("Untitled 2");
    expect(unusedName("Untitled", ["Untitled", "Untitled 2", "Untitled 4"])).toBe("Untitled 3");
  });
});

describe("baseName", () => {
  it("takes off the extension, and only that", () => {
    expect(["Big Fish.fdx", "Draft 2.1.fountain", "Notes", " Rain .jpg"].map(baseName)).toEqual(["Big Fish", "Draft 2.1", "Notes", "Rain"]);
  });
});
