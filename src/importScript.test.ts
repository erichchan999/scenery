import { describe, expect, it } from "vitest";
import { ImportError, decodeText, looksLaidOut, parseFdx, parseFountain, parseLaidOut, parseScriptFile } from "./importScript";
import { toFdx, toFountain } from "./exportScript";
import { ELEMENT, PAGE, atLeft, inParens, shown, type ElementType, type ScriptLine } from "./script";
import { paginate } from "./paginate";
import { sampleScript } from "./sample";
import { emptyTitlePage } from "./model";

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });

/**
 * Lines as they print: capitals, brackets, and no (CONT'D) (the script adds
 * its own); a transition at the left margin as action (as it comes back).
 */
const printed = (lines: ScriptLine[]) => {
  const left = atLeft(lines);
  return lines.flatMap((l, i) =>
    l.text.trim() ? [[left.has(i) ? "action" : l.type, (l.type === "parenthetical" ? inParens(l.text) : shown(l)).replace(/ \(CONT'D\)$/, "")]] : [],
  );
};

describe("Fountain", () => {
  const fountain = [
    "Title: _**BRICK & STEEL**_",
    "Credit: Written by",
    "Author: Stu Maschwitz",
    "Source: Story by KTM",
    "Draft date: 1/20/2012",
    "Contact:",
    "    Next Level Productions",
    "    1588 Mission Dr.",
    "",
    "EXT. BRICK'S PATIO - DAY #1#",
    "",
    "A gorgeous day.  The sun is *shining*.",
    "",
    "STEEL",
    "Beer's ready!",
    "",
    "BRICK",
    "(skeptical)",
    "Are they",
    "cold?",
    "  ",
    "And another thing.",
    "",
    "Steel sits.",
    "They laugh. [[a note]]",
    "",
    "CUT TO:",
    "",
    ".SNIPER SCOPE POV",
    "",
    "> FADE OUT.",
    "",
    "@McCLANE",
    "Yippee ki-yay.",
    "",
    "!SCREAMING",
    "",
    "/* boneyard",
    "INT. GONE - DAY",
    "*/",
    "# Act One",
    "= A synopsis",
    "===",
    ">THE END<",
    "",
  ].join("\n");

  it("reads its elements: by their place and capitals, or marked", () => {
    expect(parseFountain(fountain).lines).toEqual([
      L("scene", "EXT. BRICK'S PATIO - DAY"),
      { type: "action", text: "A gorgeous day. The sun is shining.", style: "00000000000000000000000000022222220" },
      L("character", "STEEL"),
      L("dialogue", "Beer's ready!"),
      L("character", "BRICK"),
      L("parenthetical", "(skeptical)"),
      L("dialogue", "Are they cold?"),
      L("dialogue", "And another thing."),
      L("action", "Steel sits. They laugh."),
      L("transition", "CUT TO:"),
      L("scene", "SNIPER SCOPE POV"),
      L("transition", "FADE OUT."),
      L("character", "McCLANE"),
      L("dialogue", "Yippee ki-yay."),
      L("action", "SCREAMING"),
      L("action", "THE END"),
    ]);
  });

  it("reads its title page", () => {
    const { title, titlePage } = parseFountain(fountain);
    expect(title).toBe("BRICK & STEEL");
    expect(titlePage).toEqual({ credit: "", authors: "Stu Maschwitz", source: "Story by KTM", draft: "1/20/2012", contact: "Next Level Productions\n1588 Mission Dr." });
  });

  it("keeps numbers that are part of a heading, taking off only a #scene number#", () => {
    const r = parseFountain("EXT. HIGHWAY 101 - NIGHT\n\nINT. APARTMENT 4B - DAY #12#\n\n.2 WEEKS LATER");
    expect(r.lines).toEqual([L("scene", "EXT. HIGHWAY 101 - NIGHT"), L("scene", "INT. APARTMENT 4B - DAY"), L("scene", "2 WEEKS LATER")]);
  });

  it("doesn't take FADE IN: at the top for a title page", () => {
    const r = parseFountain("FADE IN:\n\nINT. A - DAY\n\nHi.");
    expect(r.title).toBe("");
    expect(r.lines).toEqual([L("action", "FADE IN:"), L("scene", "INT. A - DAY"), L("action", "Hi.")]);
  });

  it("keeps emphasis where it is after an emoji, and before a backslash", () => {
    expect(parseFountain("Hi 😀 **you** there").lines).toEqual([{ type: "action", text: "Hi 😀 you there", style: "000000111000000" }]);
    expect(parseFountain("**C:\\\\** is full").lines).toEqual([{ type: "action", text: "C:\\ is full", style: "11100000000" }]);
  });

  it("reads lines ended with soft returns, and leaves out what can't be seen", () => {
    const r = parseFountain("INT. A - DAY\u2028\u2028She reads a **maga\u00adzine**.\u2028\u2028MAYA\vHi.");
    expect(r.lines).toEqual([L("scene", "INT. A - DAY"), { type: "action", text: "She reads a magazine.", style: "000000000000111111110" }, L("character", "MAYA"), L("dialogue", "Hi.")]);
  });

  it("knows a name that ends in a full stop, but not a caption that does", () => {
    const r = parseFountain("JOHN JR.\nHello.\n\nMR. T.\nFool.\n\nBOOM.\nThe door goes.");
    expect(r.lines).toEqual([L("character", "JOHN JR."), L("dialogue", "Hello."), L("character", "MR. T."), L("dialogue", "Fool."), L("action", "BOOM. The door goes.")]);
  });

  it("keeps a speech together round a note, and paragraphs either side of a section apart", () => {
    const r = parseFountain("MAYA\n[[Too much?]]\nHello.\n/* Or:\n\nHi. */\nIt's me.\n\nShe waits.\n\n# Act Two\nNight falls. [[Dusk?]]\n\nCUT TO:\n===\nMAYA\nHere.");
    expect(r.lines).toEqual([
      L("character", "MAYA"),
      L("dialogue", "Hello. It's me."),
      L("action", "She waits."),
      L("action", "Night falls."),
      L("transition", "CUT TO:"),
      L("character", "MAYA"),
      L("dialogue", "Here."),
    ]);
  });

  it("leaves out notes and the boneyard, and nothing that's between two of them", () => {
    const r = parseFountain("[[One]] He walks in.\n\nShe waits. [[Two]]\n\n/* Three */ Night falls. /* Four */\n\n[[Five]] [[Six]]\nDawn.\n");
    expect(r.lines).toEqual([L("action", "He walks in."), L("action", "She waits."), L("action", "Night falls."), L("action", "Dawn.")]);
  });

  it("takes notes and a boneyard begun and never ended for text, at once however many there are", () => {
    const text = "[[ /* ".repeat(50_000);
    expect(parseFountain(`INT. A - DAY\n\n${text}`).lines[1].text).toBe(text.trim());
    const notes = "[[ ".repeat(100_000);
    expect(parseFountain(`${notes}\n\n]]`).lines.map((l) => l.text)).toEqual([notes.trim(), "]]"]);
  });

  it("doesn't lose what's between a note that's never ended and the next one: a note has no empty line in it, only ones of two spaces", () => {
    const r = parseFountain("She waits. [[Too slow?\n\nINT. BANK - NIGHT\n\nHe runs. [[Or\n  \nwalks?]]\n");
    expect(r.lines).toEqual([L("action", "She waits. [[Too slow?"), L("scene", "INT. BANK - NIGHT"), L("action", "He runs.")]);
  });

  it("gets back what it exports with Fountain's own marks in it, or that Fountain would take for something else", () => {
    const lines = [
      L("character", "AUTHOR: BOB"),
      L("dialogue", "*Hi*."),
      L("scene", "INT. M*A*S*H TENT - _DAY_"),
      L("scene", "THE #1 DINER"),
      L("character", "*NSYNC* FAN"),
      L("dialogue", "Two."),
      L("character", "#2 GUARD"),
      L("dialogue", "#1 fan!"),
      L("dialogue", "= mc squared."),
      L("character", "JOHN JR."),
      L("dialogue", "What?"),
      L("character", "WHO?"),
      L("dialogue", "You."),
      L("character", "EXT. VOICE"),
      L("dialogue", "Me?"),
      L("action", "INT/EXT. isn't a heading here."),
      { ...L("action", "She flips the red/green/blue switch."), style: "000000000000000001111110000000000000" },
      L("transition", "CUT *HARD* TO:"),
      L("transition", "#3 CUTS TO:"),
      L("transition", "INT. CUTS TO:"),
    ];
    expect(parseFountain(toFountain(lines)).lines).toEqual(lines);
    const page = { ...emptyTitlePage(), credit: "A _film_ by", authors: "B*b", contact: "The Agency\n\nLondon" };
    const r = parseFountain(toFountain(lines, { title: "M*A*S*H", page }));
    expect(r.title).toBe("M*A*S*H");
    expect(r.titlePage).toEqual({ ...page, contact: "The Agency\nLondon" });
    expect(r.lines).toEqual(lines);
  });

  it("gets back the script it exports, title page and all", () => {
    const front = { title: "The Last Fare", page: { ...emptyTitlePage(), authors: "Ruth Okafor", contact: "ruth@example.com" } };
    const r = parseFountain(toFountain(sampleScript(), front));
    expect(printed(r.lines)).toEqual(printed(sampleScript()));
    expect(r.title).toBe("The Last Fare");
    expect(r.titlePage).toEqual(front.page);
  });
});

describe("Final Draft", () => {
  const fdx = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
    <Paragraph Number="12" Type="Scene Heading">
      <SceneProperties Length="1" Page="1" Title=""/>
      <Text>INT. DINER - NIGHT</Text>
    </Paragraph>
    <Paragraph Type="Action">
      <Text Style="Bold">Tom &amp; &quot;Jerry&quot; </Text><Text>sit&#160;down.</Text>
    </Paragraph>
    <Paragraph Type="Action"><Text/></Paragraph>
    <Paragraph>
      <DualDialogue>
        <Paragraph Type="Character"><Text>TOM</Text></Paragraph>
        <Paragraph Type="Dialogue"><Text>Coffee.</Text></Paragraph>
        <Paragraph Type="Character"><Text>JERRY</Text></Paragraph>
        <Paragraph Type="Parenthetical"><Text>(at once)</Text></Paragraph>
        <Paragraph Type="Dialogue"><Text>Tea.</Text></Paragraph>
      </DualDialogue>
    </Paragraph>
    <Paragraph Type="New Act"><Text>ACT TWO</Text></Paragraph>
    <Paragraph Type="Shot"><Text>Close on the cups</Text></Paragraph>
    <Paragraph Type="Transition"><Text>CUT TO:</Text></Paragraph>
  </Content>
  <TitlePage>
    <Content>
      <Paragraph Alignment="Center"><Text>Tom and Jerry</Text></Paragraph>
      <Paragraph Alignment="Center"><Text></Text></Paragraph>
      <Paragraph Alignment="Center"><Text>Screenplay by</Text></Paragraph>
      <Paragraph Alignment="Center"><Text/></Paragraph>
      <Paragraph Alignment="Center"><Text>Hanna Barbera</Text></Paragraph>
      <Paragraph Alignment="Center"><Text/></Paragraph>
      <Paragraph Alignment="Center"><Text>Based on the cartoons</Text></Paragraph>
      <Paragraph Alignment="Center"><Text/></Paragraph>
      <Paragraph Alignment="Right"><Text>Draft 2</Text></Paragraph>
      <Paragraph Alignment="Left"><Text/></Paragraph>
      <Paragraph Alignment="Left"><Text>MGM</Text></Paragraph>
      <Paragraph Alignment="Left"><Text>Culver City</Text></Paragraph>
    </Content>
  </TitlePage>
  <ElementSettings Type="Action"><FontSpec Font="Courier Final Draft"/></ElementSettings>
</FinalDraft>`;

  it("reads each paragraph as a line of its element, dual dialogue one speech after the other", () => {
    expect(parseFdx(fdx).lines).toEqual([
      L("scene", "INT. DINER - NIGHT"),
      { type: "action", text: 'Tom & "Jerry" sit down.', style: "11111111111111000000000" },
      L("character", "TOM"),
      L("dialogue", "Coffee."),
      L("character", "JERRY"),
      L("parenthetical", "(at once)"),
      L("dialogue", "Tea."),
      L("action", "ACT TWO"),
      L("shot", "Close on the cups"),
      L("transition", "CUT TO:"),
    ]);
  });

  it("reads text a run's style puts in capitals in capitals", () => {
    const r = parseFdx('<FinalDraft><Content><Paragraph Type="Action"><Text>A </Text><Text Style="Bold+AllCaps">bang</Text><Text>.</Text></Paragraph></Content></FinalDraft>');
    expect(r.lines).toEqual([{ type: "action", text: "A BANG.", style: "0011110" }]);
  });

  it("reads its title page by where each line is", () => {
    const r = parseFdx(fdx);
    expect(r.title).toBe("Tom and Jerry");
    expect(r.titlePage).toEqual({ credit: "Screenplay by", authors: "Hanna Barbera", source: "Based on the cartoons", draft: "Draft 2", contact: "MGM\nCulver City" });
  });

  it("gets back the script it exports, title page and all", () => {
    const page = { ...emptyTitlePage(), authors: "Ruth Okafor\nLen Hale", source: "Based on a true story", draft: "First draft", contact: "ruth@example.com\n555 0100" };
    const r = parseFdx(toFdx(sampleScript(), { title: "The Last Fare", page }));
    expect(r.lines.map((l) => [l.type, l.text])).toEqual(printed(sampleScript()));
    expect(r.title).toBe("THE LAST FARE");
    expect(r.titlePage).toEqual(page);
  });

  it("keeps a heading's own numbers (its scene number is kept apart)", () => {
    const r = parseFdx(toFdx([L("scene", "INT. APARTMENT 4B - DAY"), L("scene", "EXT. HIGHWAY 101")]));
    expect(r.lines).toEqual([L("scene", "INT. APARTMENT 4B - DAY"), L("scene", "EXT. HIGHWAY 101")]);
  });

  it("takes elements it doesn't know for action, and leaves entities it doesn't as they are, whatever they're called", () => {
    const text = (type: string, t: string) => `<Paragraph Type="${type}"><Text>${t}</Text></Paragraph>`;
    const r = parseFdx(`<FinalDraft><Content>${text("End of Act", "Rain.")}${text("constructor", "More rain.")}${text("__proto__", "&hearts; &constructor;")}</Content></FinalDraft>`);
    expect(r.lines).toEqual([L("action", "Rain."), L("action", "More rain."), L("action", "&hearts; &constructor;")]);
  });

  it("gives up at once on a file of things begun and never ended", () => {
    for (const begun of ["<!--", "<![CDATA[", "<?x", "<a b='", "<a>", "<a></b>"])
      expect(() => parseFdx("<FinalDraft><Content>" + begun.repeat(50_000))).toThrow("There's no script in it");
  });

  it("says so when it isn't one", () => {
    expect(() => parseFdx("<html><body>Hi</body></html>")).toThrow(ImportError);
    expect(() => parseFdx("<FinalDraft><Content></Content></FinalDraft>")).toThrow("There's no script in it");
  });
});

describe("text laid out as a screenplay", () => {
  const pad = (n: number, t: string) => " ".repeat(n) + t;
  const text = [
    pad(30, "THE LAST FARE"),
    "",
    pad(31, "Written by"),
    "",
    pad(31, "Ruth Okafor"),
    "",
    "",
    "Ruth Okafor",
    "ruth@example.com",
    "",
    "",
    "FADE IN:",
    "",
    "INT. TAXI - NIGHT",
    "",
    "Ruth drives the empty city, listening to voice notes on the",
    "car's speaker.",
    "",
    pad(22, "RUTH"),
    pad(16, "(to herself)"),
    pad(10, "One more fare, then home."),
    "",
    pad(22, "AMA (O.S.)"),
    pad(10, "Wait! Please wait. I need to get"),
    pad(10, "to the coast tonight."),
    pad(22, "(MORE)"),
    "",
    pad(59, "2."),
    "",
    pad(22, "AMA (CONT'D)"),
    pad(10, "I can pay."),
    "",
    pad(53, "CUT TO:"),
    "",
    "12   EXT. MOTORWAY SERVICES - NIGHT   12",
    "",
    "CLOSE ON THE PUMP",
    "",
    "Petrol runs.",
  ].join("\n");

  it("is told from Fountain by its indents", () => {
    expect(looksLaidOut(text)).toBe(true);
    expect(looksLaidOut("INT. A - DAY\n\nHi.\n\nMAYA\nHello.")).toBe(false);
  });

  it("reads each element by how far in it starts, joining the lines it was wrapped onto, over page breaks too", () => {
    expect(parseLaidOut(text).lines).toEqual([
      L("action", "FADE IN:"),
      L("scene", "INT. TAXI - NIGHT"),
      L("action", "Ruth drives the empty city, listening to voice notes on the car's speaker."),
      L("character", "RUTH"),
      L("parenthetical", "(to herself)"),
      L("dialogue", "One more fare, then home."),
      L("character", "AMA (O.S.)"),
      L("dialogue", "Wait! Please wait. I need to get to the coast tonight. I can pay."),
      L("transition", "CUT TO:"),
      L("scene", "EXT. MOTORWAY SERVICES - NIGHT"),
      L("shot", "CLOSE ON THE PUMP"),
      L("action", "Petrol runs."),
    ]);
  });

  it("reads a title page at the top", () => {
    const r = parseLaidOut(text);
    expect(r.title).toBe("THE LAST FARE");
    expect(r.titlePage).toEqual({ ...emptyTitlePage(), authors: "Ruth Okafor", contact: "Ruth Okafor\nruth@example.com" });
  });

  it("tells a page's number from one that's said, or that a line was wrapped at", () => {
    const rows = [pad(59, "2."), "", "She stops at the door of room", "42.", "", pad(22, "JOE"), pad(10, "42."), "", pad(22, "MAYA"), pad(10, "So the answer all along was"), pad(10, "42."), pad(27, "3."), "", "She goes in."];
    expect(parseLaidOut(rows.join("\n")).lines).toEqual([
      L("action", "She stops at the door of room 42."),
      L("character", "JOE"),
      L("dialogue", "42."),
      L("character", "MAYA"),
      L("dialogue", "So the answer all along was 42."),
      L("action", "She goes in."),
    ]);
  });

  it("reads a title that's a number, and an address that ends in one", () => {
    const rows = [pad(29, "1917"), "", pad(27, "Written by"), "", pad(27, "Ruth Okafor"), "", "1 Main Street", "90210", "", pad(59, "1."), "", "INT. A - DAY"];
    const r = parseLaidOut(rows.join("\n"));
    expect(r.title).toBe("1917");
    expect(r.titlePage).toEqual({ ...emptyTitlePage(), authors: "Ruth Okafor", contact: "1 Main Street\n90210" });
  });

  it("gets back the script from its printed pages, as copied out of a PDF", () => {
    // Each printed row where it is on the page, page numbers and all.
    const pages = paginate(sampleScript());
    const rows = pages.flatMap((p, i) => [
      ...(i > 0 ? [pad(PAGE.right - PAGE.left - `${i + 1}.`.length, `${i + 1}.`), ""] : []),
      ...p.rows.map((r) => {
        if (r.kind === "blank") return "";
        const left = r.kind === "more" ? ELEMENT.character.left : ELEMENT[r.kind].left;
        return r.kind === "transition" ? pad(PAGE.right - PAGE.left - r.text.length, r.text) : pad(left - PAGE.left, r.text);
      }),
      "",
    ]);
    const r = parseScriptFile("The Last Fare.txt", rows.join("\n"));
    expect(printed(r.lines)).toEqual(printed(sampleScript()));
  });
});

describe("any file", () => {
  it("is read by its name, or what's in it", () => {
    expect(parseScriptFile("a.fountain", "INT. A - DAY").lines).toEqual([L("scene", "INT. A - DAY")]);
    expect(parseScriptFile("a.txt", '<?xml version="1.0"?>\n<FinalDraft><Content><Paragraph Type="Action"><Text>Hi.</Text></Paragraph></Content></FinalDraft>').lines).toEqual([
      L("action", "Hi."),
    ]);
    expect(parseScriptFile("notes.txt", "INT. A - DAY\n\nMAYA\nHello.").lines).toEqual([L("scene", "INT. A - DAY"), L("character", "MAYA"), L("dialogue", "Hello.")]);
  });

  it("says what to do with files it can't read", () => {
    expect(() => parseScriptFile("script.pdf", "%PDF-1.7")).toThrow(/PDFs can't be imported/);
    expect(() => parseScriptFile("a.txt", "a\u0000b")).toThrow(ImportError);
    expect(() => parseScriptFile("a.txt", "  \n\n")).toThrow("There's no script in it");
  });

  it("decodes UTF-8, UTF-16 and Windows text", () => {
    expect(decodeText(new TextEncoder().encode("Café"))).toBe("Café");
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00]))).toBe("Hi");
    expect(decodeText(new Uint8Array([0x43, 0x61, 0x66, 0xe9]))).toBe("Café");
  });
});
