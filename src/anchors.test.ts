import { describe, expect, it } from "vitest";
import { bracketed, changeBetween, elementAt, flatOffset, flatPos, likeness, mapAnchors, rangeAt, reanchor, similarLines, textBetween, wholeElement, type Anchored } from "./anchors";
import type { Pos, ScriptLine } from "./script";

const line = (text: string, type: ScriptLine["type"] = "action"): ScriptLine => ({ type, text });
const at = (l: number, offset: number): Pos => ({ line: l, offset });
/** A comment (or a note on some of the text) from one place to another. */
const comment = (from: Pos, to: Pos, patch: Partial<Anchored> = {}): Anchored => ({ from, to, ...patch });

const script = [line("INT. BANK - NIGHT", "scene"), line("The vault door stands open."), line("RUTH", "character"), line("Too easy.", "dialogue")];
/** The comment on "vault door". */
const onDoor = comment(at(1, 4), at(1, 14));
/** `script` with line 1 as `text`. */
const withLine1 = (text: string) => script.map((l, i) => (i === 1 ? line(text) : l));
/** Where the comment is after the script changes to `next`; the text it's on. */
function moved(next: ScriptLine[], c = onDoor, near?: number) {
  const [m] = mapAnchors([c], script, next, near);
  return { from: m.from, to: m.to, text: textBetween(next, m.from, m.to) };
}

describe("places in the script as one run of text", () => {
  it("counts each line break as a character", () => {
    expect(flatOffset(script, at(1, 4))).toBe(18 + 4);
    expect(flatPos(script, 22)).toEqual(at(1, 4));
    expect(flatPos(script, 17)).toEqual(at(0, 17)); // the end of the first line
    expect(flatPos(script, 18)).toEqual(at(1, 0));
    expect(flatPos(script, 9999)).toEqual(at(3, 9));
    expect(textBetween(script, at(1, 22), at(2, 4))).toBe("open.\nRUTH");
    expect(textBetween(script, at(2, 0), at(1, 3))).toBe("");
  });
});

describe("comments move with the text round them", () => {
  it("stay on their text as text is typed before them, on their line or above it", () => {
    expect(moved(withLine1("The big vault door stands open."))).toMatchObject({ from: at(1, 8), to: at(1, 18), text: "vault door" });
    const above = [script[0], line("Rain."), ...script.slice(1)];
    expect(moved(above)).toMatchObject({ from: at(2, 4), to: at(2, 14), text: "vault door" });
  });

  it("take in what's typed inside them, but not what's typed just before or after them", () => {
    expect(moved(withLine1("The vault steel door stands open."))).toMatchObject({ text: "vault steel door" });
    expect(moved(withLine1("The old vault door stands open."))).toMatchObject({ text: "vault door" });
    expect(moved(withLine1("The vault doors stand open."))).toMatchObject({ text: "vault door" });
  });

  it("take in text typed over their start or end", () => {
    expect(moved(withLine1("The steel door stands open."))).toMatchObject({ text: "steel door" });
    expect(moved(withLine1("The vault gate stands open."))).toMatchObject({ text: "vault gate" });
  });

  it("are on nothing once all their text is gone, where it was; and stay so", () => {
    const gone = moved(withLine1("The  stands open."));
    expect(gone).toMatchObject({ from: at(1, 4), to: at(1, 4), text: "" });
    const [k] = mapAnchors([comment(at(1, 4), at(1, 4))], withLine1("The  stands open."), withLine1("The new stands open."));
    expect(k.from).toEqual(k.to);
  });

  it("go where the edit was, if that's known, when a letter's typed beside the same letter", () => {
    // "soon" → "sooon": the new o could be any of them; typed after the second, it's inside a comment on "oo".
    const a = [line("soon")];
    const b = [line("sooon")];
    const onOo = comment(at(0, 1), at(0, 3));
    expect(textBetween(b, ...ends(mapAnchors([onOo], a, b, 3)[0]))).toBe("oo");
    expect(textBetween(b, ...ends(mapAnchors([onOo], a, b, 2)[0]))).toBe("ooo");
  });

  it("leave the list as it was if nothing moved", () => {
    const list = [onDoor];
    expect(mapAnchors(list, script, withLine1("The vault door stands open!"))).toBe(list);
    expect(mapAnchors(list, script, script.map((l, i) => (i === 3 ? line(l.text, "action") : l)))).toBe(list); // an element changed, no text
  });

  it("leave a comment on a note where it is: it's on the note, not the text", () => {
    const onNote = comment(at(1, 4), at(1, 4), { note: "n_1" });
    expect(mapAnchors([onNote], script, [script[0], line("Rain."), ...script.slice(1)])[0]).toBe(onNote);
  });

  it("stay on their words as a line is made a parenthetical, brackets put round it, and back", () => {
    const said = [line("RUTH", "character"), line("beat then smiles", "dialogue"), line("Go.", "dialogue")];
    const bracketedSaid = said.map((l, i) => (i === 1 ? line("(beat then smiles)", "parenthetical") : l));
    const onThen = comment(at(1, 5), at(1, 9));
    const whole = comment(at(1, 0), at(1, 16));
    const note: Anchored = { ...elementAt(said, 1), element: true };
    const [a, b, n] = mapAnchors([onThen, whole, note], said, bracketedSaid);
    expect(textBetween(bracketedSaid, a.from, a.to)).toBe("then");
    expect(textBetween(bracketedSaid, b.from, b.to)).toBe("beat then smiles");
    expect([n.from, n.to]).toEqual([at(1, 0), at(1, 18)]);
    const [c, d] = mapAnchors([a, comment(at(1, 0), at(1, 18))], bracketedSaid, said);
    expect(textBetween(said, c.from, c.to)).toBe("then");
    expect([d.from, d.to]).toEqual([at(1, 0), at(1, 16)]);
    expect(bracketed(said, said.map((l, i) => (i === 1 ? line("(beat then smiles!)", "parenthetical") : l)))).toBeNull(); // something else changed too
  });

  it("finds what changed between two scripts", () => {
    expect(changeBetween(script, script.slice())).toBeNull();
    expect(changeBetween(script, withLine1("The vault door stood open."))).toEqual({ start: 18 + 17, oldEnd: 18 + 21, newEnd: 18 + 20 });
  });
});

const ends = (c: Anchored): [Pos, Pos] => [c.from, c.to];

describe("a note on a whole element", () => {
  const note: Anchored = { ...elementAt(script, 1), element: true };

  it("is on all of it, however it changes", () => {
    let [m] = mapAnchors([note], script, withLine1("Now the vault door stands open."));
    expect([m.from, m.to]).toEqual([at(1, 0), at(1, 31)]);
    [m] = mapAnchors([note], script, withLine1("The vault door stands open. Wide open."));
    expect([m.from, m.to]).toEqual([at(1, 0), at(1, 38)]);
    expect(wholeElement({ from: at(1, 4), to: at(1, 9), element: true }, script)).toMatchObject({ from: at(1, 0), to: at(1, 27) });
    expect(wholeElement(onDoor, script)).toBe(onDoor); // some of the text, not an element
  });

  it("goes with its element as lines come and go round it, Enter at its start too", () => {
    let [m] = mapAnchors([note], script, [script[0], line("Rain."), ...script.slice(1)]);
    expect([m.from, m.to]).toEqual([at(2, 0), at(2, 27)]);
    [m] = mapAnchors([note], script, [script[0], line(""), ...script.slice(1)], 18);
    expect([m.from, m.to]).toEqual([at(2, 0), at(2, 27)]);
    [m] = mapAnchors([note], script, script.filter((_, i) => i !== 0));
    expect([m.from, m.to]).toEqual([at(0, 0), at(0, 27)]);
  });

  it("is on nothing once its element is gone", () => {
    const [m] = mapAnchors([note], script, script.filter((_, i) => i !== 1));
    expect(m.from).toEqual(m.to);
  });
});

describe("what a comment or note goes on, from a selection", () => {
  it("what's selected, without the start of a line it only reaches; with nothing selected, the line the caret's in", () => {
    expect(rangeAt(script, { anchor: at(1, 14), focus: at(1, 4) })).toEqual({ from: at(1, 4), to: at(1, 14) });
    expect(rangeAt(script, { anchor: at(1, 0), focus: at(2, 0) })).toEqual({ from: at(1, 0), to: at(1, 27) });
    expect(rangeAt(script, { anchor: at(2, 2), focus: at(2, 2) })).toEqual(elementAt(script, 2));
  });
});

describe("comments put on the same text in another script", () => {
  it("find their text where it is now, nearest where it was", () => {
    const next = [line("EXT. STREET - DAY", "scene"), line("Cars."), line("INT. BANK - NIGHT", "scene"), line("The vault door stands open.")];
    const [k] = reanchor([onDoor], script, next);
    expect([k.from, k.to]).toEqual([at(3, 4), at(3, 14)]);
  });

  it("are on nothing, near where they were, if their text is gone", () => {
    const [k] = reanchor([onDoor], script, [line("Something else entirely.")]);
    expect(k.from).toEqual(k.to);
  });

  it("are the same list if the text is", () => {
    const list = [onDoor];
    expect(reanchor(list, script, script.map((l) => ({ ...l })))).toBe(list);
  });
});

describe("a note on an element, put on another script whose lines have changed a little", () => {
  const note: Anchored = { ...elementAt(script, 1), element: true };

  it("goes on the line most like its own, nearest where it was", () => {
    const next = [script[0], line("Rain."), line("The vault door stands wide open."), script[2], script[3]];
    const [k] = reanchor([note], script, next);
    expect([k.from, k.to]).toEqual([at(2, 0), at(2, 32)]);
    expect(similarLines(script, 1, 1, next)).toEqual({ from: 2, to: 2 });
  });

  it("is on nothing if no line is much like its own any more", () => {
    const [k] = reanchor([note], script, [script[0], line("Something else entirely happens here."), script[2], script[3]]);
    expect(k.from).toEqual(k.to);
  });

  it("only a note on an element: a comment's own words have to be there", () => {
    const [k] = reanchor([onDoor], script, withLine1("The vault's door stands open."));
    expect(k.from).toEqual(k.to);
  });

  it("measures how alike two texts are, word for word", () => {
    expect(likeness("a b c", "a b c")).toBe(1);
    expect(likeness("abc", "xyz")).toBe(0);
    expect(likeness("Rain on the windows.", "Rain on the window.")).toBeGreaterThan(0.6);
  });
});
