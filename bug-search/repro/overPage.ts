// For BUG-020, BUG-021 and BUG-022: a script with a paragraph of action that
// goes over from page 1 to page 2.

import { expect, type Page } from "@playwright/test";
import { editor } from "../../e2e/fixtures";
import { controls, expectOpened, writeFile } from "../../e2e/fakeFiles";
import { firstDraft } from "../../src/drafts";
import { DEFAULT_VIEW, serialize } from "../../src/fileFormat";
import { sampleBoard } from "../../src/sample";
import { lineOf } from "../../src/script";

export const PARAGRAPH = Array.from({ length: 30 }, (_, i) => `Thing ${i + 1} that happens here now.`).join(" ");
/** The paragraph's line in the script. */
export const AT = 21;

/** Open it, the keyboard in the script. */
export async function openOverPage(page: Page) {
  const script = [...Array.from({ length: AT }, (_, i) => lineOf("action", `Line ${i + 1}.`)), lineOf("action", PARAGRAPH), lineOf("action", "The end.")];
  await writeFile(page, "Over.scenery", serialize({ ...sampleBoard(), drafts: [firstDraft(script)] }, { ...DEFAULT_VIEW, tab: "script" }));
  await controls(page, { open: "Over.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Over.scenery");
  await editor(page).focus();
  await expect(page.locator(".page-turn")).toHaveCount(1);
}

/** Put the caret `before` characters before where the paragraph goes over to page 2; that place, in its text. */
export const caretBeforeTurn = (page: Page, before: number) =>
  page.evaluate((n) => {
    const turn = document.querySelector(".page-turn")!;
    turn.scrollIntoView({ block: "center" });
    const text = turn.previousSibling as Text;
    getSelection()!.collapse(text, text.length - n);
    return text.length;
  }, before);

/** Where the middle of the word starting `before` characters before the turn is, in the window. */
export const spotBeforeTurn = (page: Page, before: number) =>
  page.evaluate((n) => {
    const text = document.querySelector(".page-turn")!.previousSibling as Text;
    const r = document.createRange();
    r.setStart(text, text.length - n);
    r.setEnd(text, text.length - n + 3);
    const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }, before);

/** The caret's (or the selection's moving end's) place in the text of the line it's in. */
export const offsetInLine = (page: Page) =>
  page.evaluate(() => {
    const s = getSelection()!;
    const n = s.focusNode!;
    const line = (n instanceof Element ? n : n.parentElement!).closest(".ln")!;
    const r = document.createRange();
    r.setStart(line, 0);
    r.setEnd(n, s.focusOffset);
    return r.toString().length;
  });
