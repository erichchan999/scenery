// BUG-008: a character's name in bold, italic or underlined, whose speech
// goes over to the next page: the name again at the top of that page prints
// as it's marked, but shows plain on screen.
// The first test, a control, passes either way.

import { test, expect } from "../../../e2e/fixtures";
import { controls, expectOpened, writeFile } from "../../../e2e/fakeFiles";
import { firstDraft } from "../../../src/drafts";
import { DEFAULT_VIEW, serialize } from "../../../src/fileFormat";
import { sampleBoard } from "../../../src/sample";
import { lineOf } from "../../../src/script";
import type { Page } from "@playwright/test";

/** A script with a speech that goes over to page two, its character's name marked `style`. */
async function openSpeech(page: Page, style: string) {
  const speech = Array.from({ length: 10 }, (_, i) => `Line ${i + 1} of what she says.`).join(" ");
  const script = [...Array.from({ length: 25 }, (_, i) => lineOf("action", `Line ${i + 1}.`)), lineOf("character", "Maya", style), lineOf("dialogue", speech)];
  await writeFile(page, "Speech.scenery", serialize({ ...sampleBoard(), drafts: [firstDraft(script)] }, { ...DEFAULT_VIEW, tab: "script" }));
  await controls(page, { open: "Speech.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Speech.scenery");
}

/** Which marks the letters of the name are drawn with, wherever `row` is: "bold", "italic", "underline". */
const marksOf = (page: Page, row: string) =>
  page.locator(row, { hasText: "MAYA (CONT'D)" }).evaluate((el) => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
    const out: string[] = [];
    const style = getComputedStyle(text.parentElement!);
    if (Number(style.fontWeight) >= 600) out.push("bold");
    if (style.fontStyle === "italic") out.push("italic");
    if (style.textDecorationLine.includes("underline")) out.push("underline");
    return out;
  });

for (const [name, style, expected] of [
  ["plain (a control: this passes)", "0000", []],
  ["bold", "1111", ["bold"]],
  ["italic", "2222", ["italic"]],
  ["underlined", "4444", ["underline"]],
] as const) {
  test(`a name said again over the page shows as it prints: ${name}`, async ({ app: page }) => {
    await openSpeech(page, style);
    await expect(page.locator(".page-aside")).toHaveText(["(MORE)", "MAYA (CONT'D)"]);
    const onScreen = await marksOf(page, ".page-aside");
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    expect(await marksOf(page, "#print-root .script-page .row"), "in print").toEqual(expected);
    expect(onScreen, "on screen").toEqual(expected);
  });
}
