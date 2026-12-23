import type { Page } from "@playwright/test";
import { test, expect, box, firstLines } from "./fixtures";
import { loadSample, needsClipboard } from "./fakeFiles";

const card = (page: Page, id: string) => page.locator(`[data-card-id="${id}"]`);
const scratchCards = (page: Page) => page.locator(".scratch .card");
/** Bottom right of the scratch area: empty in the sample board. */
async function emptyScratchSpot(page: Page) {
  const vp = await box(page, ".viewport");
  return { x: vp.x + vp.width - 300, y: vp.y + vp.height - 130 };
}

test("copy a scene, select another, paste: the copy goes right after it", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await card(page, "c2").click();
  await page.keyboard.press("Control+c");
  await card(page, "c5").click();
  await page.keyboard.press("Control+v");

  const h = await firstLines(page);
  expect(h).toHaveLength(13);
  expect(h[5]).toBe("EXT. 24-HOUR LAUNDROMAT - NIGHT");
  const copy = page.locator(".timeline .card.selected");
  await expect(copy).toHaveCount(1);
  await expect(copy.locator(".num")).toHaveText("6");

  // Paste again: goes after the copy just pasted.
  await page.keyboard.press("Control+v");
  expect((await firstLines(page)).slice(5, 7)).toEqual(["EXT. 24-HOUR LAUNDROMAT - NIGHT", "EXT. 24-HOUR LAUNDROMAT - NIGHT"]);

  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
});

test("paste with the pointer over the scratch area: the copy lands under the pointer", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await card(page, "c3").click();
  await page.keyboard.press("Control+c");
  const spot = await emptyScratchSpot(page);
  await page.mouse.move(spot.x, spot.y);
  await page.keyboard.press("Control+v");

  await expect(scratchCards(page)).toHaveCount(6);
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  const copy = page.locator(".scratch .card.selected");
  await expect(copy.locator(".text")).toHaveText("INT. TAXI - CONTINUOUS\nDestination: the coast. Cash up front. Far too much cash.");
  const b = (await copy.boundingBox())!;
  expect(b.x + b.width / 2).toBeCloseTo(spot.x, 0);
  expect(b.y + b.height / 2).toBeCloseTo(spot.y, 0);

  // Again at the same spot: a second copy, offset so both show.
  await page.keyboard.press("Control+v");
  await expect(scratchCards(page)).toHaveCount(7);
  const b2 = (await page.locator(".scratch .card.selected").boundingBox())!;
  expect(b2.x - b.x).toBeCloseTo(24, 0);
});

test("Ctrl+X cuts: paste moves the card somewhere else", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await card(page, "s1").click();
  await page.keyboard.press("Control+x");
  await expect(scratchCards(page)).toHaveCount(4);
  await card(page, "c1").click();
  await page.keyboard.press("Control+v");
  expect((await firstLines(page))[1]).toBe("Flashback?");
  await expect(page.locator(".timeline .card")).toHaveCount(13);
});

test("several cards and a divider copy and paste together, in story order", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await page.locator(".divider-label").getByText("Act II", { exact: true }).click();
  await card(page, "c5").click({ modifiers: ["Shift"] });
  await card(page, "c6").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  await card(page, "c12").click();
  await page.keyboard.press("Control+v");
  await expect(page.locator(".divider-label")).toHaveText(["Act I", "Act II", "Act III", "Act II"]);
  const h = await firstLines(page);
  expect(h).toHaveLength(14);
  expect(h.slice(12)).toEqual(["EXT. MOTORWAY SERVICES - NIGHT", "INT. TAXI - NIGHT"]);
  await expect(page.locator(".timeline .selected")).toHaveCount(3);
});

test("copies paste into other programs as plain text", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await card(page, "c3").click();
  await card(page, "c4").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  // Stand-in for another program: a plain text box.
  await page.evaluate(() => {
    const t = document.createElement("textarea");
    t.id = "elsewhere";
    t.style.cssText = "position:fixed;left:0;bottom:0;z-index:999";
    document.body.append(t);
  });
  await page.locator("#elsewhere").focus();
  await page.keyboard.press("Control+v");
  await expect(page.locator("#elsewhere")).toHaveValue(
    "INT. TAXI - CONTINUOUS\nDestination: the coast. Cash up front. Far too much cash.\n\nINT. DISPATCH OFFICE - NIGHT\nLen notices Ruth's GPS has gone dark.\n",
  );
  await expect(page.locator(".timeline .card")).toHaveCount(12); // pasted into the text box, not the board
});

test("text copied from elsewhere pastes as new cards", async ({ app: page }) => {
  await card(page, "c12").click();
  // As if pasting text copied from a notes app.
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "EXT. LIGHTHOUSE - DAWN\nRuth climbs.\n\nINT. LAMP ROOM - CONTINUOUS");
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
  });
  const h = await firstLines(page);
  expect(h.slice(-2)).toEqual(["EXT. LIGHTHOUSE - DAWN", "INT. LAMP ROOM - CONTINUOUS"]);
});

test("while typing in a card, Ctrl+C and Ctrl+V work on the text", async ({ app: page }) => {
  needsClipboard(page, { text: true });
  await card(page, "c1").locator(".text").dblclick();
  const input = card(page, "c1").locator("textarea.edit");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" / ");
  await page.keyboard.press("Control+v");
  const c1 = "INT. TAXI - NIGHT\nRuth drives the empty city, listening to her late husband's voice notes.";
  await expect(input).toHaveValue(`${c1} / ${c1}`);
  await page.keyboard.press("Escape");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
});

test("copy from one board, paste into another", async ({ app: page, context }) => {
  needsClipboard(page);
  await card(page, "c3").click();
  await page.keyboard.press("Control+c");

  const other = await context.newPage();
  await loadSample(other, "Another board.scenery");
  await card(other, "c1").click();
  await other.keyboard.press("Control+v");
  const copy = other.locator(".timeline .card.selected");
  await expect(copy.locator(".text")).toHaveText("INT. TAXI - CONTINUOUS\nDestination: the coast. Cash up front. Far too much cash.");
  // Colour comes along too.
  const colour = (l: ReturnType<Page["locator"]>) => l.evaluate((el) => getComputedStyle(el).getPropertyValue("--c"));
  expect(await colour(card(page, "c3"))).not.toBe("");
  expect(await colour(copy)).toBe(await colour(card(page, "c3")));
});

test("a middle-click never pastes the last selected text as cards (Linux pastes on middle-button release)", async ({ app: page }) => {
  // Select some text, which on Linux is what a middle-click pastes.
  await page.locator('.timeline [data-card-id="c1"] .text').dblclick();
  await expect(page.locator(".timeline textarea.edit")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Escape");
  await expect(page.locator("textarea")).toHaveCount(0);

  // Middle-click empty timeline space, the top bar and the scratch area.
  const pane = await box(page, ".pane.timeline");
  const top = await box(page, ".topbar");
  const spot = await emptyScratchSpot(page);
  for (const at of [
    { x: pane.x + pane.width - 40, y: pane.y + pane.height - 20 },
    { x: top.x + top.width / 2, y: top.y + top.height / 2 },
    spot,
  ]) {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down({ button: "middle" });
    await page.mouse.up({ button: "middle" });
  }
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(scratchCards(page)).toHaveCount(5);
  await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
});
