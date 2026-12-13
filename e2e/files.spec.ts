import type { Page } from "@playwright/test";
import { test, expect, controls, getControls, openSampleBoard, readBoard, readFile, writeFile } from "./fakeFiles";
import { APP, addSceneAtEnd as addScene } from "./fixtures";
import { serialize } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

const status = (page: Page) => page.locator(".file-status");
/** The file's name is in the top bar and everything is written to it. */
async function saved(page: Page, name: string) {
  await expect(status(page)).toHaveText(name);
  await expect(status(page)).toHaveAttribute("data-state", "saved");
}
const autoSave = (page: Page) => page.getByRole("switch", { name: "Auto save" });
const unsavedDot = (page: Page) => page.getByRole("img", { name: "Not saved" });

async function newBoard(page: Page, name: string) {
  await controls(page, { save: name });
  await page.getByRole("button", { name: "New board…" }).click();
  await saved(page, name);
}

async function openFile(page: Page, name: string) {
  await controls(page, { open: name });
  await page.getByRole("button", { name: "Open board…" }).click();
}

const fare = (title = "The Last Fare") => serialize({ ...sampleBoard(), title }, { split: 0.5, pan: { x: 30, y: 50 }, zoom: 0.8 });

test("on the page opened from disk: just the name, New board and Open board", async ({ page }) => {
  await page.goto(APP);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveText(["New board…", "Open board…"]);
  await expect(page.getByText(/sample|asks where to save/i)).toHaveCount(0);
  await page.screenshot({ path: "test-results/start-screen.png" });
  // There's no hidden way into a sample board either.
  await page.goto(APP + "#sample");
  await expect(page.getByRole("button")).toHaveText(["New board…", "Open board…"]);
});

test("New board asks where to save it, then every change saves itself", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  expect((await getControls(page)).suggested).toBe("Untitled.scenes.json");
  await expect(page.locator(".board-title")).toHaveText("Heist");
  await expect(page.locator(".card")).toHaveCount(0);
  expect(await readBoard(page, "Heist.scenes.json")).toMatchObject({ format: "scene-cards", title: "Heist", cards: {}, timeline: [] });

  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenes.json");
  const file = await readBoard(page, "Heist.scenes.json");
  expect(Object.values(file.cards)).toEqual([{ heading: "INT. BANK - DAY", summary: "", color: null }]);
  expect(file.timeline).toHaveLength(1);
});

test("saving shows no text and moves nothing in the top bar", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenes.json");
  await page.locator(".timeline .card").first().click();
  const bar = page.locator(".selbar");
  await expect(bar).toBeVisible();
  const before = await bar.boundingBox();

  await bar.getByRole("button", { name: "red", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-state", /pending|saving/);
  expect(await bar.boundingBox()).toEqual(before);
  await expect(unsavedDot(page)).toHaveCount(0);
  await saved(page, "Heist.scenes.json");
  expect(await bar.boundingBox()).toEqual(before);
  await expect(page.locator(".topbar")).not.toContainText(/Saving|Saved/);
  expect(Object.values((await readBoard(page, "Heist.scenes.json")).cards)).toEqual([expect.objectContaining({ color: "red" })]);
});

test.describe("Auto save", () => {
  /** Long enough for an autosave to have happened, if one were going to. */
  const AFTER_AUTOSAVE = 1500;

  test("is on to begin with", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "true");
  });

  test("off: changes wait for Ctrl+S, with a dot; turning it back on saves them", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    const where = async () => [await page.locator(".file-name").boundingBox(), await autoSave(page).boundingBox()];
    await autoSave(page).click();
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");
    await expect(unsavedDot(page)).toHaveCount(0);
    const before = await where();
    // A click doesn't leave it focused, so Enter (edit the selected card) can't flip it back.
    await expect(autoSave(page)).not.toBeFocused();
    await page.keyboard.press("Enter");
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");

    await addScene(page, "INT. BANK - DAY");
    await expect(unsavedDot(page)).toBeVisible();
    await page.waitForTimeout(AFTER_AUTOSAVE);
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);
    expect(await where()).toEqual(before);

    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenes.json");
    await expect(unsavedDot(page)).toHaveCount(0);
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(1);

    // Scrolling and zooming alone don't count as unsaved, and Ctrl+S saves
    // them without showing as saving.
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(unsavedDot(page)).toHaveCount(0);
    const states: string[] = [];
    await page.exposeFunction("noteState", (s: string) => states.push(s));
    await page.evaluate(() => {
      const el = document.querySelector(".file-status")!;
      new MutationObserver(() => (window as unknown as { noteState: (s: string) => void }).noteState(el.getAttribute("data-state")!)).observe(el, { attributes: true });
    });
    await page.keyboard.press("Control+s");
    // (Reading the file mid-write can fail: retry until it's written.)
    const zoom = () => readBoard(page, "Heist.scenes.json").then((b) => b.view.zoom, () => 0);
    await expect.poll(zoom).toBeGreaterThan(1);
    expect(states).toEqual([]);

    await addScene(page, "EXT. ALLEY - NIGHT");
    await expect(unsavedDot(page)).toBeVisible();
    await autoSave(page).click();
    await saved(page, "Heist.scenes.json");
    await expect(unsavedDot(page)).toHaveCount(0);
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(2);
  });

  test("off: leaving with changes not saved asks first, and closing the tab warns without saving", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");

    const wouldWarn = () =>
      page.evaluate(() => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      });
    expect(await wouldWarn()).toBe(true);
    await page.waitForTimeout(AFTER_AUTOSAVE);
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);

    const asked: string[] = [];
    page.once("dialog", (d) => {
      asked.push(d.message());
      void d.dismiss();
    });
    const appName = page.getByRole("button", { name: "Scenery", exact: true });
    await appName.click();
    await expect.poll(() => asked).toEqual(["Your changes to Heist.scenes.json aren't saved (Auto save is off) and will be lost. Continue anyway?"]);
    await expect(page.locator(".timeline .card")).toHaveCount(1);

    page.once("dialog", (d) => void d.accept());
    await appName.click();
    await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);
  });

  test("off: Allow saving fixes the permission but leaves the changes waiting for Ctrl+S", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");
    await controls(page, { failWrite: "NotAllowedError" });
    await page.keyboard.press("Control+s");
    const banner = page.locator(".banner");
    await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenes.json");

    await addScene(page, "EXT. ALLEY - NIGHT");
    await controls(page, { failWrite: undefined, permission: "prompt" });
    await banner.getByRole("button", { name: "Allow saving" }).click();
    await expect(banner).toHaveCount(0);
    await expect(status(page)).toHaveAttribute("data-state", "pending");
    await expect(unsavedDot(page)).toBeVisible();
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);

    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenes.json");
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(2);
  });

  test("off: a slow answer to the question costs one more click, not a second question", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");

    const asked: string[] = [];
    page.on("dialog", async (d) => {
      asked.push(d.message());
      // Longer than Chrome lets a click count for showing a file dialog.
      await new Promise((r) => setTimeout(r, 5500));
      await d.accept();
    });
    await controls(page, { open: "Fare.scenes.json" });
    const openBoard = async () => {
      await page.getByRole("button", { name: "File" }).click();
      await page.getByRole("menuitem", { name: /Open board/ }).click();
    };
    await openBoard();
    await expect(page.locator(".banner")).toContainText("The browser only shows the file dialog straight after a click", { timeout: 10_000 });
    expect(asked).toHaveLength(1);
    await expect(page.locator(".board-title")).toHaveText("Heist");

    await openBoard();
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
    expect(asked).toHaveLength(1);
  });

  test("is remembered after the page is reloaded", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await page.reload();
    await page.getByRole("button", { name: /Reopen/ }).click();
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");
    await autoSave(page).click();
    await page.reload();
    await page.getByRole("button", { name: /Reopen/ }).click();
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "true");
  });
});

test("reopening after the page was closed: one permission click, then carry on", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenes.json");

  await page.reload();
  const reopen = page.getByRole("button", { name: /Reopen/ });
  await expect(reopen).toContainText("Heist.scenes.json");
  await reopen.click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
  await expect(page.locator(".timeline .card .heading")).toContainText("INT. BANK - DAY");
  expect((await getControls(page)).requests).toBe(1);

  await addScene(page, "EXT. ALLEY - NIGHT");
  await saved(page, "Heist.scenes.json");
  expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(2);
});

test("if Chrome's permission is refused, Reopen says so and can be tried again", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await page.reload();
  await controls(page, { grant: false });
  await page.getByRole("button", { name: /Reopen/ }).click();
  await expect(page.getByRole("alert")).toContainText("didn't give Scenery permission to edit Heist.scenes.json");
  await controls(page, { grant: true });
  await page.getByRole("button", { name: /Reopen/ }).click();
  await saved(page, "Heist.scenes.json");
});

test("Open board… loads a board with its view", async ({ served: page }) => {
  await writeFile(page, "Fare.scenes.json", fare());
  await openFile(page, "Fare.scenes.json");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  await expect(page.locator(".zoom-controls .pct")).toHaveText("80%");
  await saved(page, "Fare.scenes.json");
});

test("a file that isn't a board is refused with a message", async ({ served: page }) => {
  await writeFile(page, "notes.json", '{"shopping": ["milk"]}');
  await openFile(page, "notes.json");
  await expect(page.getByRole("alert")).toContainText("Couldn't open notes.json. This file isn't a Scenery board.");
  await expect(page.getByRole("button", { name: "New board…" })).toBeVisible();
});

test("cancelling a file dialog does nothing", async ({ served: page }) => {
  await controls(page, { cancel: true });
  await page.getByRole("button", { name: "New board…" }).click();
  await expect(page.getByRole("button", { name: "New board…" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("Save As, then again: each copy keeps its own version", async ({ served: page }) => {
  await openSampleBoard(page);
  await controls(page, { save: "Fare.scenes.json" });
  await page.keyboard.press("Control+Shift+s");
  await saved(page, "Fare.scenes.json");
  expect((await readBoard(page, "Fare.scenes.json")).timeline).toHaveLength(15);
  expect((await getControls(page)).suggested).toBe("The Last Fare.scenes.json");

  await controls(page, { save: "Fare draft2.scenes.json" });
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /Save As/ }).click();
  await saved(page, "Fare draft2.scenes.json");
  expect((await getControls(page)).suggested).toBe("Fare.scenes.json");

  await addScene(page, "EXT. PIER - DAWN");
  await saved(page, "Fare draft2.scenes.json");
  expect((await readBoard(page, "Fare draft2.scenes.json")).timeline).toHaveLength(16);
  expect((await readBoard(page, "Fare.scenes.json")).timeline).toHaveLength(15);
});

test("renaming the board is saved", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await page.locator(".board-title").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("The Heist");
  await page.keyboard.press("Enter");
  await expect(page.locator(".board-title")).toHaveText("The Heist");
  await saved(page, "Heist.scenes.json");
  expect((await readBoard(page, "Heist.scenes.json")).title).toBe("The Heist");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".board-title")).toHaveText("Heist");
});

test.describe("the file is changed somewhere else", () => {
  test("with changes here too: asks; Keep mine overwrites the file", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await openFile(page, "Fare.scenes.json");
    await saved(page, "Fare.scenes.json");
    await writeFile(page, "Fare.scenes.json", fare("Their title"));
    await addScene(page, "EXT. PIER - DAWN");

    const banner = page.locator(".banner");
    await expect(banner).toContainText("Fare.scenes.json was changed outside Scenery");
    await expect(status(page)).toHaveAttribute("data-state", "stopped");
    await expect(unsavedDot(page)).toBeVisible();
    expect((await readBoard(page, "Fare.scenes.json")).title).toBe("Their title");
    await page.screenshot({ path: "test-results/conflict.png" });

    await banner.getByRole("button", { name: /Keep mine/ }).click();
    await saved(page, "Fare.scenes.json");
    await expect(banner).toHaveCount(0);
    const file = await readBoard(page, "Fare.scenes.json");
    expect(file.title).toBe("The Last Fare");
    expect(file.timeline).toHaveLength(16);
  });

  test("Load the file's version replaces the board; Ctrl+Z brings yours back", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await openFile(page, "Fare.scenes.json");
    await saved(page, "Fare.scenes.json");
    await writeFile(page, "Fare.scenes.json", fare("Their title"));
    await addScene(page, "EXT. PIER - DAWN");

    await page.locator(".banner").getByRole("button", { name: "Load the file's version" }).click();
    await expect(page.locator(".board-title")).toHaveText("Their title");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await saved(page, "Fare.scenes.json");

    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    await saved(page, "Fare.scenes.json");
    expect((await readBoard(page, "Fare.scenes.json")).timeline).toHaveLength(16);
  });

  test("with nothing unsaved here: coming back to the page picks up the change", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await openFile(page, "Fare.scenes.json");
    await saved(page, "Fare.scenes.json");
    await writeFile(page, "Fare.scenes.json", fare("Edited in another tab"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".board-title")).toHaveText("Edited in another tab");
    await expect(page.locator(".banner")).toHaveCount(0);
  });
});

test("when Chrome stops allowing writes: saving waits, and Allow saving fixes it", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await controls(page, { failWrite: "NotAllowedError" });
  await addScene(page, "INT. BANK - DAY");
  const banner = page.locator(".banner");
  await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenes.json");
  await expect(status(page)).toHaveAttribute("data-state", "stopped");
  await expect(unsavedDot(page)).toBeVisible();

  await controls(page, { failWrite: undefined, permission: "prompt" });
  await banner.getByRole("button", { name: "Allow saving" }).click();
  await saved(page, "Heist.scenes.json");
  expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(1);
});

test("any other write error: Try again", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await controls(page, { failWrite: "QuotaExceededError" });
  await addScene(page, "INT. BANK - DAY");
  await expect(page.locator(".banner")).toContainText("Couldn't save to Heist.scenes.json");
  await controls(page, { failWrite: undefined });
  await page.locator(".banner").getByRole("button", { name: "Try again" }).click();
  await saved(page, "Heist.scenes.json");
});

test("closing the page right after a change warns until it's saved", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  const wouldWarn = () =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  expect(await wouldWarn()).toBe(false);
  await addScene(page, "INT. BANK - DAY");
  expect(await wouldWarn()).toBe(true);
  await saved(page, "Heist.scenes.json");
  expect(await wouldWarn()).toBe(false);
});

test("clicking the app's name closes the board, back to the start screen, offering to reopen it", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await addScene(page, "INT. BANK - DAY");
  await page.getByRole("button", { name: "Scenery", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Reopen/ })).toContainText("Heist.scenes.json");
  // Saved on the way out, without waiting for autosave.
  expect(JSON.parse(await readFile(page, "Heist.scenes.json")).timeline).toHaveLength(1);
  await page.getByRole("button", { name: /Reopen/ }).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
});

test("screenshot for review: a board with a file", async ({ served: page }) => {
  await writeFile(page, "The Last Fare.scenes.json", fare());
  await openFile(page, "The Last Fare.scenes.json");
  await saved(page, "The Last Fare.scenes.json");
  await page.getByRole("button", { name: "File" }).click();
  await page.screenshot({ path: "test-results/file-menu.png" });
});
