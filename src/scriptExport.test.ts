import { describe, expect, it } from "vitest";
import { toFdx, toFountain } from "./scriptExport";
import type { ElementType, ScriptLine } from "./script";

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });

describe("Final Draft (.fdx)", () => {
  it("writes each line as a paragraph of its element, in capitals where they print in capitals", () => {
    const fdx = toFdx([
      L("scene", "int. diner - night"),
      L("action", "Rain."),
      L("character", "maya"),
      L("parenthetical", "quietly"),
      L("dialogue", "Hello."),
      L("transition", "cut to:"),
      L("shot", "close on the cup"),
    ]);
    expect(fdx).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
        '<FinalDraft DocumentType="Script" Template="No" Version="1">',
        "  <Content>",
        '    <Paragraph Type="Scene Heading">\n      <Text>INT. DINER - NIGHT</Text>\n    </Paragraph>',
        '    <Paragraph Type="Action">\n      <Text>Rain.</Text>\n    </Paragraph>',
        '    <Paragraph Type="Character">\n      <Text>MAYA</Text>\n    </Paragraph>',
        '    <Paragraph Type="Parenthetical">\n      <Text>(quietly)</Text>\n    </Paragraph>',
        '    <Paragraph Type="Dialogue">\n      <Text>Hello.</Text>\n    </Paragraph>',
        '    <Paragraph Type="Transition">\n      <Text>CUT TO:</Text>\n    </Paragraph>',
        '    <Paragraph Type="Shot">\n      <Text>CLOSE ON THE CUP</Text>\n    </Paragraph>',
        "  </Content>",
        "</FinalDraft>",
        "",
      ].join("\n"),
    );
  });

  it("escapes what XML needs escaped, leaves out what it can't hold, and skips empty lines", () => {
    const fdx = toFdx([L("action", 'Tom & "Jerry" <3\u0007'), L("action", "  ")]);
    expect(fdx).toContain("<Text>Tom &amp; &quot;Jerry&quot; &lt;3</Text>");
    expect(fdx.match(/<Paragraph/g)).toHaveLength(1);
  });

  it("leaves the automatic (CONT'D) to Final Draft", () => {
    expect(toFdx([L("character", "MAYA"), L("dialogue", "A."), L("character", "MAYA"), L("dialogue", "B.")])).not.toContain("CONT");
  });
});

describe("Fountain (.fountain)", () => {
  it("writes a script Fountain reads back the same: blank lines between elements, none inside a speech", () => {
    const text = toFountain([
      L("scene", "int. diner - night"),
      L("action", "Rain against the glass."),
      L("character", "maya"),
      L("parenthetical", "quietly"),
      L("dialogue", "Hello."),
      L("transition", "cut to:"),
      L("scene", "EXT. STREET - DAY"),
    ]);
    expect(text).toBe("INT. DINER - NIGHT\n\nRain against the glass.\n\nMAYA\n(quietly)\nHello.\n\nCUT TO:\n\nEXT. STREET - DAY\n");
  });

  it("marks what Fountain wouldn't otherwise know: a heading without INT. or EXT., a transition not ending in TO:", () => {
    const text = toFountain([L("scene", "the diner"), L("transition", "fade out."), L("scene", ".already marked")]);
    expect(text).toBe(".THE DINER\n\n> FADE OUT.\n\n.ALREADY MARKED\n");
  });

  it("marks action that Fountain would read as something else", () => {
    const text = toFountain([L("action", "Title: not a title page"), L("action", "INT. looks like a heading"), L("action", "WE HEAR IT. CUT TO:"), L("action", "> not a transition"), L("action", "Fine as it is.")]);
    expect(text).toBe("!Title: not a title page\n\n!INT. looks like a heading\n\n!WE HEAR IT. CUT TO:\n\n!> not a transition\n\nFine as it is.\n");
  });

  it("writes markup characters as themselves", () => {
    expect(toFountain([L("action", "A *bold* claim_ \\o/")])).toBe("A \\*bold\\* claim\\_ \\\\o/\n");
  });

  it("writes in the automatic (CONT'D), which Fountain doesn't add", () => {
    const text = toFountain([L("character", "MAYA"), L("dialogue", "A."), L("action", "Beat."), L("character", "MAYA"), L("dialogue", "B.")]);
    expect(text).toBe("MAYA\nA.\n\nBeat.\n\nMAYA (CONT'D)\nB.\n");
  });

  it("marks a character name Fountain wouldn't know as one: no letters, or nothing said", () => {
    expect(toFountain([L("character", "23"), L("dialogue", "Hi.")])).toBe("@23\nHi.\n");
    expect(toFountain([L("character", "MAYA"), L("action", "She leaves.")])).toBe("@MAYA\n\nShe leaves.\n");
  });

  it("keeps a second paragraph of dialogue in the speech with a line of two spaces", () => {
    expect(toFountain([L("character", "MAYA"), L("dialogue", "One."), L("dialogue", "Two.")])).toBe("MAYA\nOne.\n  \nTwo.\n");
  });

  it("writes dialogue with no one to say it as action", () => {
    expect(toFountain([L("dialogue", "Hello?"), L("parenthetical", "beat")])).toBe("Hello?\n\n(beat)\n");
  });

  it("writes shots as action in capitals", () => {
    expect(toFountain([L("shot", "close on maya")])).toBe("CLOSE ON MAYA\n");
  });

  it("an empty script is an empty file", () => {
    expect(toFountain([L("scene", "")])).toBe("\n");
  });
});
