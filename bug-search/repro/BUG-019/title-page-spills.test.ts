// BUG-019: exported to Word, a title page with a line too long for one row
// (over 60 characters: "Based on the novel..." easily is) runs on to a second
// page, as the space above the contact details is worked out as if every line
// took one row. Fails while the bug is there. (The page numbers are checked
// from the file's own XML, laid out as Word does: Courier 12pt, 60 characters
// to a row, 54 rows to a page.)

import { describe, expect, it } from "vitest";
import { toDocx } from "../../../src/docx";
import { emptyTitlePage, type TitlePage } from "../../../src/model";
import { wrap } from "../../../src/paginate";
import { lineOf } from "../../../src/script";

/** The title page's rows in the exported document, each line wrapped, with the blank ones above it. */
function titlePageRows(title: string, page: Partial<TitlePage>): number {
  const file = toDocx([lineOf("scene", "INT. DINER - NIGHT")], { title, page: { ...emptyTitlePage(), ...page } });
  // The zip's files are stored as they are, so the document can be read straight out of it.
  const text = new TextDecoder().decode(file);
  const upToBreak = text.slice(text.indexOf("<w:body>"), text.indexOf("<w:sectPr>"));
  const rest = text.slice(text.indexOf("<w:sectPr>"));
  const all = upToBreak + rest.slice(0, rest.indexOf("</w:p>"));
  return all.split('<w:pStyle w:val="TitlePage"/>').slice(1).reduce((rows, p) => {
    const before = Number(p.match(/<w:spacing w:before="(\d+)"/)?.[1] ?? 0) / 240;
    const line = (p.match(/<w:t [^>]*>([^<]*)</)?.[1] ?? "").replace(/&quot;/g, '"');
    return rows + before + wrap(line, 60).length;
  }, 0);
}

const page = { authors: "Maya Reyes", contact: "maya@example.com\n12 Example Street\nSydney", draft: "First draft" };

describe("the title page in a Word file takes no more than its page's 54 rows", () => {
  it("with short lines (a control: this passes)", () => {
    expect(titlePageRows("The Last Fare", { ...page, source: "Based on the novel by Len Hart" })).toBe(54);
  });

  it("with what it's based on over 60 characters", () => {
    expect(titlePageRows("The Last Fare", { ...page, source: 'Based on the novel "The Strange Case of the Night Taxi and Its Driver" by Len Hart' })).toBe(54);
  });

  it("with a title over 60 characters", () => {
    expect(titlePageRows("The Strange and Wonderful Adventures of the Last Night Taxi in the City", page)).toBe(54);
  });
});
