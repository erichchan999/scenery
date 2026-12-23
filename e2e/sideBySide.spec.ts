import type { Page } from "@playwright/test";
import { test, expect, box, twice } from "./fixtures";
import { SAMPLE_FILE, controls, expectOpened, needsClipboard, readBoard, readFile, savesToFiles, test as servedTest, writeFile } from "./fakeFiles";
import { sampleScript } from "../src/sample";

// The tabs, one at a time over the whole window or side by side, arranged
// by dragging them about. See SCOPE.md, "Tabs".

const tab = (page: Page, name: "Cards" | "Script") => page.getByRole("tab", { name });
const side = (page: Page, which: "cards" | "script") => page.locator(`.side[data-side="${which}"]`);
const editor = (page: Page) => page.locator(".script-text");
const line = (page: Page, i: number) => page.locator(".script-text .ln").nth(i);
const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const types = (page: Page) => page.locator(".script-text .ln").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.type));
/** Each tab bar's tabs, left to right. */
const bars = (page: Page) =>
  page.getByRole("tablist").evaluateAll((lists) => lists.map((l) => [...l.querySelectorAll('[role="tab"]')].map((t) => t.textContent)));
/** The left side's share of the width, as drawn. */
const leftShare = async (page: Page) => (await box(page, '.view > .side[data-group="0"]')).width / (await box(page, ".view")).width;

/** Press on a tab and move it to `to` (a fraction across and down the area under the tab bars), letting go unless told not to. */
async function dragTab(page: Page, name: "Cards" | "Script", to: { x: number; y: number }, letGo = true) {
  const from = (await tab(page, name).boundingBox())!;
  const view = await box(page, ".view");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * to.x, view.y + 40 + (view.height - 40) * to.y, { steps: 6 });
  if (letGo) await page.mouse.up();
}

async function sideBySide(page: Page) {
  await page.getByRole("button", { name: "Side by side" }).click();
  await expect(side(page, "cards")).toBeVisible();
  await expect(side(page, "script")).toBeVisible();
}

test("a tab dragged to the right of the page: the two side by side; dragged back onto the other's tabs: one at a time", async ({ app: page }) => {
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await dragTab(page, "Script", { x: 0.9, y: 0.5 }, false);
  // While it's dragged: the tab under the pointer, and the half of the page it would take.
  await expect(page.locator(".tab-ghost")).toHaveText("Script");
  const zone = await box(page, ".tab-drop-zone");
  const view = await box(page, ".view");
  expect(zone.x).toBeCloseTo(view.x + view.width / 2, -1);
  await page.mouse.up();
  await expect(page.locator(".tab-ghost")).toHaveCount(0);

  expect(await bars(page)).toEqual([["Cards"], ["Script"]]);
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".script-text .ln")).toHaveCount(sampleScript().length);
  await expect(tab(page, "Script")).toHaveAttribute("data-active", "true"); // the one moved is the one worked in
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  expect(await leftShare(page)).toBeCloseTo(0.5, 1);

  // Onto the cards' tab bar, after Cards.
  const cards = (await tab(page, "Cards").boundingBox())!;
  const from = (await tab(page, "Script").boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(cards.x + cards.width + 20, cards.y + cards.height / 2, { steps: 6 });
  await expect(page.locator(".tab-drop-marker")).toBeVisible();
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "cards")).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
});

test("dragged to the left, it's on the left; to the right of the other, they change places", async ({ app: page }) => {
  await dragTab(page, "Script", { x: 0.1, y: 0.5 });
  expect(await bars(page)).toEqual([["Script"], ["Cards"]]);
  expect((await box(page, `.side[data-side="script"]`)).x).toBeLessThan((await box(page, `.side[data-side="cards"]`)).x);

  await dragTab(page, "Script", { x: 0.95, y: 0.5 });
  expect(await bars(page)).toEqual([["Cards"], ["Script"]]);
});

test("onto the middle of the other side's page, back in with it; Esc leaves it be; a click is still a click", async ({ app: page }) => {
  await sideBySide(page);
  await dragTab(page, "Script", { x: 0.25, y: 0.6 }, false);
  const zone = await box(page, ".tab-drop-zone");
  expect(zone.width).toBeCloseTo((await box(page, `.side[data-side="cards"]`)).width, -1); // the whole of the cards' page
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");

  await dragTab(page, "Script", { x: 0.9, y: 0.5 }, false);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tab-ghost")).toHaveCount(0);
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);

  await tab(page, "Cards").click();
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  // Let go where it already is: nothing happens.
  await dragTab(page, "Cards", { x: 0.5, y: 0.5 }, false);
  await expect(page.locator(".tab-drop-zone")).toHaveCount(0);
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
});

test("along its own tab bar, a tab changes places, and splitting keeps that order", async ({ app: page }) => {
  const script = (await tab(page, "Script").boundingBox())!;
  const cards = (await tab(page, "Cards").boundingBox())!;
  await page.mouse.move(cards.x + 10, cards.y + 10);
  await page.mouse.down();
  await page.mouse.move(script.x + script.width - 4, script.y + script.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Script", "Cards"]]);
  await page.keyboard.press("Control+Backslash");
  expect(await bars(page)).toEqual([["Script"], ["Cards"]]);
  await page.keyboard.press("Control+Backslash");
  expect(await bars(page)).toEqual([["Script", "Cards"]]);
});

test("the button and Ctrl+\\ split the tabs and put them back", async ({ app: page }) => {
  await sideBySide(page);
  expect(await bars(page)).toEqual([["Cards"], ["Script"]]);
  // The cards were being worked in: they still are, and the script waits for a click.
  await expect(tab(page, "Cards")).toHaveAttribute("data-active", "true");
  await expect(editor(page)).not.toBeFocused();

  await page.getByRole("button", { name: "One at a time" }).click();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await expect(side(page, "script")).toHaveCount(0);

  await page.keyboard.press("Control+Backslash");
  await line(page, 1).click();
  await expect(tab(page, "Script")).toHaveAttribute("data-active", "true");
  await page.keyboard.press("Control+Backslash"); // back together, on the side being worked in
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "cards")).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
});

test("side by side, the page fits its half, and the toolbar goes on to a second row, then says less", async ({ app: page }) => {
  await sideBySide(page);
  const zoom = page.locator(".script-toolbar .pct");
  await expect(zoom).not.toHaveText("100%");
  const scroller = await box(page, ".script-scroll");
  const sheet = await box(page, ".script-sheet");
  expect(sheet.width).toBeLessThanOrEqual(scroller.width);
  await expect(page.locator(".script-toolbar .elements button").first()).toHaveAccessibleName("Scene");
  // The elements on a row of their own, where there's room for their names in full.
  const long = page.locator(".script-toolbar .elements .long").nth(2);
  const short = page.locator(".script-toolbar .elements .short").nth(2); // "Char."
  const drafts = await box(page, ".draft-switcher");
  expect((await box(page, ".script-toolbar .elements")).y).toBeGreaterThan(drafts.y + drafts.height);
  await expect(long).toBeVisible();
  await expect(short).toBeHidden();

  // Less room: their names are shortened, then left out, and it's no more than two rows still.
  await page.locator(".side-divider").focus();
  const { height } = await box(page, ".script-toolbar");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(short).toBeVisible();
  await expect(long).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(short).toBeHidden();
  await expect(long).toBeHidden();
  await expect(page.locator(".script-toolbar .elements button").nth(2)).toHaveAccessibleName("Character");
  expect((await box(page, ".script-toolbar")).height).toBe(height);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");

  // More room: it grows with it, but never past the zoom it had.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(zoom).toHaveText("100%");
  // Room for the drafts, every element's name and the comments in one row: the names in full.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(zoom).toHaveText("100%");
  await expect(long).toBeVisible();
  expect((await box(page, ".script-toolbar")).height).toBeLessThan(48); // one row
});

/** The line of the script the caret is on. */
const caretLine = (page: Page) =>
  page.evaluate(() => {
    const n = getSelection()?.focusNode;
    const ln = (n instanceof Element ? n : n?.parentElement)?.closest(".ln");
    return [...document.querySelectorAll(".script-text .ln")].indexOf(ln as Element);
  });

test("in a narrow side the cards' bar goes on in a second row, all of it in reach", async ({ app: page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  const oneRow = (await box(page, ".cards-toolbar")).height;
  await sideBySide(page);
  const divider = await box(page, ".side-divider");
  await page.mouse.move(divider.x + divider.width / 2, divider.y + 300);
  await page.mouse.down();
  await page.mouse.move(290, divider.y + 300, { steps: 6 });
  await page.mouse.up();
  const bar = await box(page, ".cards-toolbar");
  expect(bar.width).toBeLessThan(300);
  expect(bar.height).toBeGreaterThan(oneRow + 20);
  for (const button of await page.locator(".cards-toolbar button").all()) {
    const b = (await button.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(bar.x);
    expect(b.x + b.width).toBeLessThanOrEqual(bar.x + bar.width);
    expect(b.y + b.height).toBeLessThanOrEqual(bar.y + bar.height);
  }
});

test("the script takes the keyboard when it's chosen, not after an old undo, nor while going from tab to tab", async ({ app: page }) => {
  await tab(page, "Script").click();
  await line(page, 1).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" X");
  await page.keyboard.press("Control+z");
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
  await line(page, 4).click();
  await tab(page, "Cards").click();

  // Side by side, working in the cards: the script waits for a click, the undo long done with.
  await page.keyboard.press("Control+Backslash");
  await expect(side(page, "script")).toBeVisible();
  await expect(tab(page, "Cards")).toHaveAttribute("data-active", "true");
  await expect(editor(page)).not.toBeFocused();

  // Back on the script alone: the caret where it was left, not where that undo put it.
  await page.keyboard.press("Control+Backslash");
  await tab(page, "Script").click();
  await expect(editor(page)).toBeFocused();
  expect(await caretLine(page)).toBe(4);
  // Its tab clicked again, or twice, it still has it.
  await tab(page, "Script").click();
  await expect(editor(page)).toBeFocused();
  await tab(page, "Cards").click();
  await twice(page, tab(page, "Script"), () => expect(editor(page)).toBeFocused());
  await expect(editor(page)).toBeFocused();
  expect(await caretLine(page)).toBe(4);

  // ← → go from tab to tab, the keyboard staying on the tabs.
  await tab(page, "Cards").click();
  await tab(page, "Cards").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "Script")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "Cards")).toBeFocused();
});

test("the tabs put back together mid-drag: the drag's over, and Esc is the app's again", async ({ app: page }) => {
  await sideBySide(page);
  await dragTab(page, "Script", { x: 0.25, y: 0.5 }, false);
  await expect(page.locator(".tab-ghost")).toBeVisible();
  await page.keyboard.press("Control+Backslash");
  await expect(page.locator(".tab-ghost")).toHaveCount(0);
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await card(page, "c1").click();
  await expect(card(page, "c1")).toHaveClass(/\bselected\b/);
  await page.keyboard.press("Escape");
  await expect(card(page, "c1")).not.toHaveClass(/\bselected\b/);

  // The divider, the same: dragged to the left edge, the cards would hide; together again, they don't say so.
  await sideBySide(page);
  const view = await box(page, ".view");
  const bar = await box(page, ".side-divider");
  const y = bar.y + bar.height / 2;
  await page.mouse.move(bar.x + bar.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(view.x + 10, y, { steps: 4 });
  await expect(side(page, "cards")).toHaveAttribute("data-hiding", "Let go to hide the cards");
  await page.keyboard.press("Control+Backslash");
  await page.mouse.up();
  await expect(page.locator(".side[data-hiding]")).toHaveCount(0);
  await sideBySide(page);
  expect(await leftShare(page)).toBeCloseTo(0.5, 1);
});

test("a project opens at its own script zoom, whatever the last was fitted to", async ({ app: page }) => {
  await sideBySide(page); // the page fitted to its half
  await expect(page.locator(".script-toolbar .pct")).not.toHaveText("100%");
  const file = await readBoard(page, SAMPLE_FILE);
  file.view = { ...file.view, tab: "script", groups: [["cards", "script"]], scriptZoom: 1.5 };
  await writeFile(page, "Zoomed.scenery", JSON.stringify(file));
  await controls(page, { open: "Zoomed.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Zoomed.scenery");
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await expect(page.locator(".script-toolbar .pct")).toHaveText("150%");

  // Opened while side by side, one saved side by side, its page fitting its half: given less room,
  // it still follows the divider.
  await page.keyboard.press("Control+Backslash");
  await expect(page.locator(".script-toolbar .pct")).not.toHaveText("150%");
  file.view = { ...file.view, tab: "script", groups: [["cards"], ["script"]], sideSplit: 0.5, scriptZoom: 0.6 };
  await writeFile(page, "Beside.scenery", JSON.stringify(file));
  await controls(page, { open: "Beside.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Beside.scenery");
  await expect(page.locator(".script-toolbar .pct")).toHaveText("60%");
  await page.locator(".side-divider").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect.poll(async () => parseInt((await page.locator(".script-toolbar .pct").textContent()) ?? "")).toBeLessThan(60);
  expect((await box(page, ".script-sheet")).width).toBeLessThanOrEqual((await box(page, ".script-scroll")).width);
});

test("keys go to the side clicked last", async ({ app: page }) => {
  await sideBySide(page);
  await line(page, 1).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" X");
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT X");

  // A click on a card: the script lets go of the keyboard, and Delete deletes the card.
  await card(page, "c1").click();
  await expect(tab(page, "Cards")).toHaveAttribute("data-active", "true");
  await expect(editor(page)).not.toBeFocused();
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline .card")).toHaveCount(11);
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT X");

  // Each side's Ctrl+Z takes back its own.
  await line(page, 3).click();
  await page.keyboard.press("Control+z");
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
  await expect(page.locator(".timeline .card")).toHaveCount(11);
  await page.locator(".pane.scratch").click({ position: { x: 300, y: 60 } });
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
});

test("words left selected in the script don't take Ctrl+C, Ctrl+X or Ctrl+V from a card clicked", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await sideBySide(page);
  const text = sampleScript()[2].text;
  await line(page, 2).dblclick();
  await card(page, "c1").click();
  await page.keyboard.press("Control+c");
  await line(page, 2).dblclick();
  await card(page, "c2").click();
  await page.keyboard.press("Control+v");
  await expect(page.locator(".timeline .card")).toHaveCount(13);
  await line(page, 2).dblclick();
  await card(page, "c3").click();
  await page.keyboard.press("Control+x");
  await expect(card(page, "c3")).toHaveCount(0);
  await expect(line(page, 2)).toHaveText(text);
});

test("the divider shares out the width, and hides a side dragged to the edge", async ({ app: page }) => {
  await sideBySide(page);
  const view = await box(page, ".view");
  const bar = await box(page, ".side-divider");
  const y = bar.y + bar.height / 2;
  await page.mouse.move(bar.x + bar.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * 0.35, y, { steps: 4 });
  await page.mouse.up();
  expect(await leftShare(page)).toBeCloseTo(0.35, 1);

  await page.locator(".side-divider").dblclick();
  expect(await leftShare(page)).toBeCloseTo(0.5, 1);

  await page.locator(".side-divider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".side-divider")).toHaveAttribute("aria-valuenow", "55");

  // Right up to the right edge: the script would go, and letting go there shows the cards alone.
  const from = await box(page, ".side-divider");
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width - 10, y, { steps: 4 });
  await expect(side(page, "script")).toHaveAttribute("data-hiding", "Let go to hide the script");
  await page.mouse.up();
  expect(await bars(page)).toEqual([["Cards", "Script"]]);
  await expect(tab(page, "Cards")).toHaveAttribute("aria-selected", "true");
  await expect(side(page, "script")).toHaveCount(0);

  // Side by side again: as it was before the drag.
  await sideBySide(page);
  expect(await leftShare(page)).toBeCloseTo(0.55, 1);
});

test("how the tabs are arranged is saved with the project, and kept for new ones", async ({ app: page }) => {
  await dragTab(page, "Script", { x: 0.1, y: 0.5 });
  await page.locator(".side-divider").focus();
  await page.keyboard.press("ArrowLeft");
  await expect
    .poll(async () => (await readBoard(page, SAMPLE_FILE)).view)
    .toMatchObject({ tab: "script", groups: [["script"], ["cards"]], sideSplit: 0.45 });
  const saved = await readFile(page, SAMPLE_FILE);
  expect(saved).toContain(`"groups": [["script"], ["cards"]],`); // on one line

  // Opened again, it's as it was left.
  await page.keyboard.press("Control+Backslash");
  await writeFile(page, "Arranged.scenery", saved);
  await controls(page, { open: "Arranged.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Arranged.scenery");
  expect(await bars(page)).toEqual([["Script"], ["Cards"]]);
  expect(await leftShare(page)).toBeCloseTo(0.45, 1);

  await page.getByRole("button", { name: "File" }).click();
  // A new project: as the last one opened was left (not as it was before that, joined by Ctrl+\).
  await page.getByRole("menuitem", { name: "New project" }).click();
  await expect(page.locator(".board-title-input")).toBeFocused();
  await page.keyboard.press("Enter"); // keep the name it's given
  await expect(page.locator(".file-status")).toHaveText(savesToFiles(page) ? "No file yet" : "In this browser");
  expect(await bars(page)).toEqual([["Script"], ["Cards"]]);
});

servedTest("a new project has the script first, and shows it alone, whatever this browser kept from when the cards came first", async ({ served: page }) => {
  await page.evaluate(() => {
    localStorage.setItem("scenery.tab", "cards");
    localStorage.setItem("scenery.tabGroups", JSON.stringify([["cards"], ["script"]]));
  });
  await page.reload();
  await page.getByRole("button", { name: "New project" }).click();
  await page.keyboard.press("Enter"); // keep the name it's given
  await expect.poll(() => bars(page)).toEqual([["Script", "Cards"]]);
  await expect(tab(page, "Script")).toHaveAttribute("aria-selected", "true");
  await expect(editor(page)).toBeVisible();
  await expect(side(page, "cards")).toHaveCount(0);
});

test("Ctrl+1 … Ctrl+7 make the line an element, from the script or its toolbar", async ({ app: page }) => {
  await tab(page, "Script").click();
  await line(page, 2).click();
  await page.keyboard.press("Control+3");
  expect((await types(page))[2]).toBe("character");
  await page.keyboard.press("Control+1");
  expect((await types(page))[2]).toBe("scene");
  await page.keyboard.press("Alt+2"); // as before
  expect((await types(page))[2]).toBe("action");
  await expect(page.locator(".script-toolbar .elements button").nth(3)).toHaveAttribute("title", "Parenthetical (Ctrl+4)");

  // The keyboard on a toolbar button: the line the caret was on.
  await page.locator(".script-toolbar .elements button").first().focus();
  await page.keyboard.press("Control+5");
  expect((await types(page))[2]).toBe("dialogue");
});
