// BUG-030: an imported script's title page with no blank line between the
// title and "Written by" comes in with all of it as the title. All but the
// control fail while the bug is there.

import { expect, it } from "vitest";
import { zip } from "../../../src/docx";
import { parseDocx } from "../../../src/importDocx";
import { parseScriptFile, type Imported } from "../../../src/importScript";

const SCRIPT = `INT. TAXI - NIGHT

Rain.

                      RUTH
          Where to?

                      LEN
          Home.
`;
const text = (between: string) =>
  parseScriptFile("Fare.txt", ["                    THE LAST FARE", "                      Written by", "                     Ruth Okafor"].join(`\n${between}`) + `\n\n\n${SCRIPT}`);

const expectRead = (r: Imported) => expect({ title: r.title, authors: r.titlePage.authors }).toEqual({ title: "THE LAST FARE", authors: "Ruth Okafor" });

it("text, a blank line between them (a control: this passes)", () => expectRead(text("\n")));

it("text, straight under each other", () => expectRead(text("")));

it("Final Draft", () => {
  const p = (t: string) => `<Paragraph Alignment="Center"><Text>${t}</Text></Paragraph>`;
  expectRead(
    parseScriptFile(
      "Fare.fdx",
      `<FinalDraft><Content><Paragraph Type="Scene Heading"><Text>INT. TAXI - NIGHT</Text></Paragraph></Content>` +
        `<TitlePage><Content>${p("THE LAST FARE")}${p("Written by")}${p("Ruth Okafor")}</Content></TitlePage></FinalDraft>`,
    ),
  );
});

it("Word", async () => {
  const centred = (t: string) => `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
  const body = `${centred("THE LAST FARE")}${centred("Written by")}${centred("Ruth Okafor")}<w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>INT. TAXI - NIGHT</w:t></w:r></w:p>`;
  const document = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  expectRead(await parseDocx(zip([{ name: "word/document.xml", data: new TextEncoder().encode(document) }])));
});
