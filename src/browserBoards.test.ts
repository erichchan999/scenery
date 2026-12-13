import { describe, expect, it } from "vitest";
import { unusedTitle } from "./browserBoards";

describe("unusedTitle", () => {
  it("is the name itself when it's free", () => {
    expect(unusedTitle("Untitled", ["Heist"])).toBe("Untitled");
  });

  it("numbers it from 2 when it's taken, ignoring case", () => {
    expect(unusedTitle("Untitled", ["untitled"])).toBe("Untitled 2");
    expect(unusedTitle("Untitled", ["Untitled", "Untitled 2", "Untitled 4"])).toBe("Untitled 3");
  });
});
