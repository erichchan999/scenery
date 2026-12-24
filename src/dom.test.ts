import { afterEach, describe, expect, it, vi } from "vitest";
import { elementKey, shortcutKey } from "./dom";

/** A key press on the digit row: `n` the digit's key, `typed` what it types (the digit, unless said). */
const press = (n: number, mods: Partial<KeyboardEvent> = {}, typed = String(n)) =>
  ({ code: `Digit${n}`, key: typed, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods }) as KeyboardEvent;

describe("a shortcut's key", () => {
  it("is what it types, or where it is if that isn't a letter or a digit", () => {
    expect(shortcutKey({ key: "S", code: "KeyS", ctrlKey: true } as KeyboardEvent)).toBe("s");
    expect(shortcutKey({ key: "ы", code: "KeyS", ctrlKey: true } as KeyboardEvent)).toBe("s");
    expect(shortcutKey({ key: "ś", code: "KeyS", ctrlKey: true, altKey: true } as KeyboardEvent)).toBe("ś");
  });

  it("is none, for the key press Chrome makes up when something it offers to fill in is chosen, which has no key", () => {
    expect(shortcutKey(new Event("keydown") as KeyboardEvent)).toBe("");
  });
});

describe("Ctrl+1 … Ctrl+7: the script's elements", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Ctrl (or Cmd) and a digit is that element, by its place in the toolbar", () => {
    vi.stubGlobal("navigator", { platform: "Win32" });
    expect(elementKey(press(1, { ctrlKey: true }))).toBe(0);
    expect(elementKey(press(7, { metaKey: true }))).toBe(6);
    expect(elementKey(press(3, { altKey: true }))).toBe(2);
    // Not 8 or 9, nor with Shift, nor AltGr (Ctrl+Alt on Windows).
    expect(elementKey(press(8, { ctrlKey: true }))).toBeNull();
    expect(elementKey(press(2, { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(elementKey(press(2, { ctrlKey: true, altKey: true }))).toBeNull();
    expect(elementKey(press(2))).toBeNull();
  });

  it("on a Mac, Option and a digit types a character, so it's left to type it", () => {
    vi.stubGlobal("navigator", { platform: "MacIntel" });
    expect(elementKey(press(3, { altKey: true }, "#"))).toBeNull(); // # on a UK keyboard
    expect(elementKey(press(3, { ctrlKey: true }))).toBe(2);
    expect(elementKey(press(3, { metaKey: true }))).toBe(2);
  });
});
