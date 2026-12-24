import { describe, expect, it } from "vitest";
import { toFdx, toFountain } from "./exportScript";
import type { ElementType, ScriptLine } from "./script";
import { emptyTitlePage } from "./model";

const front = { title: "The Last Fare", page: { ...emptyTitlePage(), authors: "Ruth Okafor\nLen Hale", source: "Based on a true story", draft: "First draft", contact: "ruth@example.com\n555 0100" } };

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

  it("writes the opening transition as General, which Final Draft puts at the left margin", () => {
    const fdx = toFdx([L("transition", "open in:"), L("scene", "INT. DINER - DAY"), L("transition", "cut to:")]);
    expect(fdx).toContain('<Paragraph Type="General">\n      <Text>OPEN IN:</Text>');
    expect(fdx).toContain('<Paragraph Type="Transition">\n      <Text>CUT TO:</Text>');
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

  it("writes the opening transition as action, at the left margin", () => {
    expect(toFountain([L("transition", "fade in:"), L("scene", "INT. DINER - DAY"), L("transition", "cut to:")])).toBe("FADE IN:\n\nINT. DINER - DAY\n\nCUT TO:\n");
  });

  it("writes markup characters as themselves", () => {
    expect(toFountain([L("action", "A *bold* claim_ \\o/")])).toBe("A \\*bold\\* claim\\_ \\\\o/\n");
    expect(toFountain([L("scene", "int. m*a*s*h"), L("character", "b_b"), L("dialogue", "Hi."), L("transition", "cut *hard* to:")])).toBe("INT. M\\*A\\*S\\*H\n\nB\\_B\nHi.\n\nCUT \\*HARD\\* TO:\n");
  });

  it("keeps a slash off the stars beside it, which would have what's after them left out", () => {
    const marked = (text: string, style: string) => toFountain([{ type: "action", text, style }]);
    expect(marked("Red/green/blue.", "000011111000000")).toBe("Red**/green**/blue.\n");
    expect(marked("And/or so.", "2222000000")).toBe("*And*/or so.\n");
    expect(marked("And/or so.", "2222110000")).toBe("*And***/or** so.\n");
    expect(marked("He said 1/2/", "000000000022")).toBe("He said 1*/2*/\n");
    expect(marked("And/ or so.", "11111000000")).toBe("**And**/ or so.\n");
    expect(marked("Red/green/blue.", "000044444000000")).toBe("Red/_green_/blue.\n"); // nothing in its way
  });

  it("writes in the automatic (CONT'D), which Fountain doesn't add", () => {
    const text = toFountain([L("character", "MAYA"), L("dialogue", "A."), L("action", "Beat."), L("character", "MAYA"), L("dialogue", "B.")]);
    expect(text).toBe("MAYA\nA.\n\nBeat.\n\nMAYA (CONT'D)\nB.\n");
  });

  it("marks a character name Fountain wouldn't know as one: no letters, or nothing said", () => {
    expect(toFountain([L("character", "23"), L("dialogue", "Hi.")])).toBe("@23\nHi.\n");
    expect(toFountain([L("character", "MAYA"), L("action", "She leaves.")])).toBe("@MAYA\n\nShe leaves.\n");
    expect(toFountain([L("character", "ext. voice"), L("dialogue", "Hi.")])).toBe("@EXT. VOICE\nHi.\n");
    expect(toFountain([L("character", "#2"), L("dialogue", "Hi.")])).toBe("@#2\nHi.\n");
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

describe("the title page", () => {
  it("goes into a Final Draft file after the script, placed as it prints", () => {
    const fdx = toFdx([L("scene", "int. a")], front);
    const page = fdx.slice(fdx.indexOf("<TitlePage>"), fdx.indexOf("</TitlePage>"));
    expect(fdx.indexOf("</Content>\n  <TitlePage>")).toBeGreaterThan(0);
    const texts = [...page.matchAll(/<Paragraph Alignment="(\w+)"[^>]*>\s*<Text>(.*?)<\/Text>/g)].map((m) => [m[1], m[2]]);
    // 54 lines, the title on the 17th (a third of the way down the page, under its 1in margin).
    expect(texts).toHaveLength(54);
    expect(texts[16]).toEqual(["Center", "THE LAST FARE"]);
    expect(texts.slice(17, 26)).toEqual([["Center", ""], ["Center", "Written by"], ["Center", ""], ["Center", "Ruth Okafor"], ["Center", "Len Hale"], ["Center", ""], ["Center", ""], ["Center", ""], ["Center", "Based on a true story"]]);
    expect(texts.slice(-4)).toEqual([["Right", "First draft"], ["Left", ""], ["Left", "ruth@example.com"], ["Left", "555 0100"]]);
  });

  it("starts a Fountain file as its title page keys", () => {
    expect(toFountain([L("action", "Title: not a key here")], front)).toBe(
      [
        "Title: The Last Fare",
        "Credit: Written by",
        "Authors:",
        "    Ruth Okafor",
        "    Len Hale",
        "Source: Based on a true story",
        "Draft date: First draft",
        "Contact:",
        "    ruth@example.com",
        "    555 0100",
        "",
        "Title: not a key here",
        "",
      ].join("\n"),
    );
  });

  it("goes with nothing on it but the title", () => {
    const bare = { title: "The Last Fare", page: emptyTitlePage() };
    expect(toFdx([L("action", "Hi.")], bare)).toContain("<Text>THE LAST FARE</Text>");
    expect(toFountain([L("action", "Hi.")], bare)).toBe("Title: The Last Fare\n\nHi.\n");
  });
});
