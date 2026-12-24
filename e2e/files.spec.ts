import type { Page } from "@playwright/test";
import { SAMPLE_FILE, test, expect, controls, getControls, openSampleBoard, readBoard, writeFile } from "./fakeFiles";
import { APP, addSceneAtEnd as addScene, answer } from "./fixtures";
import { serialize } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

const status = (page: Page) => page.locator(".file-status");
/** The file's name is in the top bar and everything is written to it. */
async function saved(page: Page, name: string) {
  await expect(status(page)).toHaveText(name);
  await expect(status(page)).toHaveAttribute("data-state", "saved");
}
/** Everything is kept in the browser. */
const kept = (page: Page) => expect(status(page)).toHaveAttribute("data-kept", "kept");
const autoSave = (page: Page) => page.getByRole("switch", { name: "Auto save" });
const unsavedDot = (page: Page) => page.getByRole("img", { name: "Not saved" });
const titleInput = (page: Page) => page.getByRole("textbox", { name: "Project title" });
/** Click the project's title, and type another in its place; not finished with Enter yet. */
async function retitle(page: Page, title: string) {
  await page.locator(".board-title").click();
  await expect(titleInput(page)).toBeFocused();
  await page.keyboard.type(title);
}

/** New project, titled, on its cards; no file yet. */
async function untitledBoard(page: Page, title: string) {
  await page.getByRole("button", { name: "New project" }).click();
  await retitle(page, title);
  await page.keyboard.press("Enter");
  await expect(page.locator(".board-title")).toHaveText(title);
  await page.getByRole("tab", { name: "Cards" }).click();
}

/** New project, titled after `name` and saved to that file with Ctrl+S. */
async function newBoard(page: Page, name: string) {
  await untitledBoard(page, name.replace(/\.scenery$/, ""));
  await controls(page, { save: name });
  await page.keyboard.press("Control+s");
  await saved(page, name);
}

async function openFile(page: Page, name: string) {
  await controls(page, { open: name });
  await page.getByRole("button", { name: "Open project…" }).click();
}

/** File → Open project…, with a project open. */
async function openProject(page: Page) {
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /Open project/ }).click();
}

const appName = (page: Page) => page.getByRole("button", { name: "Scenery", exact: true });
/** The start screen's list of boards; its first row is the last one opened. */
const boardList = (page: Page) => page.getByRole("region", { name: "Your projects" });
const boardNames = (page: Page) => boardList(page).locator(".start-board-name");
const boardFiles = (page: Page) => boardList(page).locator(".start-board-file");
const reopenButton = (page: Page) => boardList(page).getByRole("button", { name: /^Last opened/ });

/** Would closing the tab now warn? */
const wouldWarn = (page: Page) =>
  page.evaluate(() => {
    const e = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });

/** Errors in a page the fixture doesn't watch (a second tab), to check at the end. */
function errorsIn(p: Page) {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) errors.push(m.text());
  });
  return errors;
}

/** Slow enough to hold a read or a write till the test lets go of it (`slowRead: 0`, say). */
const HELD = 60_000;

const fare = (title = "The Last Fare") => serialize({ ...sampleBoard(), title }, { split: 0.5, pan: { x: 30, y: 50 }, zoom: 0.8, timelineZoom: 0.6, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" });

test("on the page opened from disk: just the name, New project and Open project", async ({ page }) => {
  await page.goto(APP);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveText(["New project", "Open project…"]);
});

test("New project starts Untitled with no file; Ctrl+S asks where to save it, then every change saves itself", async ({ served: page }) => {
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.locator(".board-title")).toHaveText("Untitled");
  await expect(titleInput(page)).toHaveCount(0); // it isn't being renamed until it's clicked
  await expect(status(page)).toHaveText("No file yet");
  await expect(unsavedDot(page)).toHaveCount(0);
  await expect(autoSave(page)).toHaveAttribute("aria-disabled", "true");
  expect((await getControls(page)).suggested).toBeUndefined(); // no Save dialog yet

  await retitle(page, "Heist");
  await page.keyboard.press("Enter");
  await page.getByRole("tab", { name: "Cards" }).click();
  await addScene(page, "INT. BANK - DAY");
  await kept(page);
  await expect(unsavedDot(page)).toBeVisible();

  await controls(page, { save: "Heist.scenery" });
  await page.keyboard.press("Control+s");
  await saved(page, "Heist.scenery");
  expect((await getControls(page)).suggested).toBe("Heist.scenery");
  await expect(unsavedDot(page)).toHaveCount(0);
  await expect(autoSave(page)).not.toHaveAttribute("aria-disabled", "true");
  expect(await readBoard(page, "Heist.scenery")).toMatchObject({ format: "scenery", title: "Heist" });

  await addScene(page, "EXT. ALLEY - NIGHT");
  await saved(page, "Heist.scenery");
  const file = await readBoard(page, "Heist.scenery");
  expect(Object.values(file.cards)).toEqual([
    { text: "INT. BANK - DAY", color: null },
    { text: "EXT. ALLEY - NIGHT", color: null },
  ]);
  expect(file.timeline).toHaveLength(2);
});

test("Ctrl+S straight after typing a new board's title uses that title", async ({ served: page }) => {
  await page.getByRole("button", { name: "New project" }).click();
  await retitle(page, "Heist");
  await controls(page, { save: "Heist.scenery" });
  await page.keyboard.press("Control+s");
  await saved(page, "Heist.scenery");
  expect((await getControls(page)).suggested).toBe("Heist.scenery");
  await expect(page.locator(".board-title")).toHaveText("Heist");
  expect((await readBoard(page, "Heist.scenery")).title).toBe("Heist");
});

test("File → Save is Ctrl+S", async ({ served: page }) => {
  await untitledBoard(page, "Heist");
  await controls(page, { save: "Heist.scenery" });
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /^Save/ }).first().click();
  await saved(page, "Heist.scenery");
});

test("saving shows no text and moves nothing in the top bar", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenery");
  await page.locator(".timeline .card").first().click();
  const bar = page.locator(".selbar");
  await expect(bar).toBeVisible();
  const before = await bar.boundingBox();

  await bar.getByRole("button", { name: "red", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-state", /pending|saving/);
  expect(await bar.boundingBox()).toEqual(before);
  await expect(unsavedDot(page)).toHaveCount(0);
  await saved(page, "Heist.scenery");
  expect(await bar.boundingBox()).toEqual(before);
  await expect(page.locator(".topbar")).not.toContainText(/Saving|Saved/);
  expect(Object.values((await readBoard(page, "Heist.scenery")).cards)).toEqual([expect.objectContaining({ color: "red" })]);
});

test.describe("Auto save", () => {
  /** Long enough for an autosave to have happened, if one were going to. */
  const AFTER_AUTOSAVE = 1500;

  test("is on to begin with", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "true");
  });

  test("is greyed out until the board has a file, and clicking it changes nothing", async ({ served: page }) => {
    await untitledBoard(page, "Heist");
    await expect(autoSave(page)).toHaveAttribute("aria-disabled", "true");
    await expect(autoSave(page)).toHaveAttribute("title", /Save to a file first/);
    await autoSave(page).click({ force: true });
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "true");
  });

  test("off: changes wait for Ctrl+S, with a dot; turning it back on saves them", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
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
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(0);
    expect(await where()).toEqual(before);
    await kept(page);

    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenery");
    await expect(unsavedDot(page)).toHaveCount(0);
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(1);

    // Scrolling and zooming alone don't count as unsaved, and Ctrl+S saves
    // them without showing as saving.
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(unsavedDot(page)).toHaveCount(0);
    const states: string[] = [];
    await page.exposeFunction("noteState", (s: string) => states.push(s));
    await page.evaluate(() => {
      const el = document.querySelector(".file-status")!;
      new MutationObserver(() => (window as unknown as { noteState: (s: string) => void }).noteState(el.getAttribute("data-state")!)).observe(el, {
        attributeFilter: ["data-state"],
      });
    });
    await page.keyboard.press("Control+s");
    // (Reading the file mid-write can fail: retry until it's written.)
    const zoom = () => readBoard(page, "Heist.scenery").then((b) => b.view.zoom, () => 0);
    await expect.poll(zoom).toBeGreaterThan(1);
    expect(states).toEqual([]);

    await addScene(page, "EXT. ALLEY - NIGHT");
    await expect(unsavedDot(page)).toBeVisible();
    await autoSave(page).click();
    await saved(page, "Heist.scenery");
    await expect(unsavedDot(page)).toHaveCount(0);
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(2);
  });

  test("off: changes not saved to the file are kept in the browser, so leaving doesn't ask and opening it again brings them back", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");
    await kept(page);
    expect(await wouldWarn(page)).toBe(false);

    await appName(page).click();
    await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(0);

    await page.reload();
    await reopenButton(page).click();
    await expect(page.locator(".timeline .card")).toHaveCount(1);
    await expect(unsavedDot(page)).toBeVisible();
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(0);
    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenery");
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(1);
  });

  test("off: Revert to saved drops the changes the file doesn't have; Ctrl+Z brings them back", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
    await addScene(page, "INT. BANK - DAY");
    await saved(page, "Heist.scenery");
    await autoSave(page).click();
    await addScene(page, "EXT. ALLEY - NIGHT");
    await expect(unsavedDot(page)).toBeVisible();

    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /Revert to saved/ }).click();
    await expect(page.locator(".timeline .card")).toHaveCount(1);
    await saved(page, "Heist.scenery");
    await expect(unsavedDot(page)).toHaveCount(0);
    await page.getByRole("button", { name: "File" }).click();
    await expect(page.getByRole("menuitem", { name: /Revert to saved/ })).toBeDisabled();
    await page.keyboard.press("Escape");

    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(2);
    await expect(unsavedDot(page)).toBeVisible();
  });

  test("off: Allow saving fixes the permission but leaves the changes waiting for Ctrl+S", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");
    await controls(page, { failWrite: "NotAllowedError" });
    await page.keyboard.press("Control+s");
    const banner = page.locator(".banner");
    await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenery");
    await expect(banner).toContainText("Your changes are kept in this browser meanwhile.");

    await addScene(page, "EXT. ALLEY - NIGHT");
    await controls(page, { failWrite: undefined, permission: "prompt" });
    await banner.getByRole("button", { name: "Allow saving" }).click();
    await expect(banner).toHaveCount(0);
    await expect(status(page)).toHaveAttribute("data-state", "pending");
    await expect(unsavedDot(page)).toBeVisible();
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(0);

    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenery");
    expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(2);
  });

  test("is remembered after the page is reloaded", async ({ served: page }) => {
    await newBoard(page, "Heist.scenery");
    await autoSave(page).click();
    await page.reload();
    await reopenButton(page).click();
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");
    await autoSave(page).click();
    await page.reload();
    await reopenButton(page).click();
    await expect(autoSave(page)).toHaveAttribute("aria-checked", "true");
  });
});

/**
 * Milliseconds after which a click no longer lets the page show a file
 * dialog. (Nothing's looked up in the page while waiting for it: to Chrome,
 * that's as good as a click.)
 */
const LONG_AGO = 5500;

test.describe("when the browser can't keep changes", () => {
  test("says so; leaving asks first, and once you've said to, it doesn't ask about the same changes again", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await untitledBoard(page, "Heist");
    await kept(page);
    await controls(page, { failKeep: "QuotaExceededError" });
    await addScene(page, "INT. BANK - DAY");
    const banner = page.locator(".banner").first();
    await expect(banner).toContainText("Couldn't keep Heist: this browser's storage for Scenery is full.");
    await expect(status(page)).toHaveAttribute("data-kept", "stopped");
    expect(await wouldWarn(page)).toBe(true);

    const asks = ["Leave without your latest changes?", "They couldn't be kept in this browser: leave Heist now and they're lost."] as const;
    await openProject(page);
    await answer(page, ...asks, "Cancel");
    await expect(page.locator(".board-title")).toHaveText("Heist");

    await controls(page, { cancel: true });
    await openProject(page);
    // A slow answer: longer than Chrome lets a click count for showing a file dialog. The click that answers counts itself.
    const yes = (await page.getByRole("alertdialog").getByRole("button", { name: "Leave anyway" }).boundingBox())!;
    await page.waitForTimeout(LONG_AGO);
    await page.mouse.click(yes.x + yes.width / 2, yes.y + yes.height / 2);
    await expect.poll(async () => (await getControls(page)).cancel).toBe(false); // shown, and cancelled
    await expect(page.locator(".board-title")).toHaveText("Heist");

    await controls(page, { failKeep: undefined, open: "Fare.scenery" });
    await openProject(page);
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  });

  test("a file dialog the browser won't show, as saving first took too long, says to try again", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await newBoard(page, "Heist.scenery");
    await controls(page, { slowWrite: LONG_AGO, open: "Fare.scenery" });
    await addScene(page, "INT. BANK - DAY");
    await openProject(page);
    await page.waitForTimeout(LONG_AGO + 2500); // till it's surely written
    await expect(page.getByRole("status")).toHaveText("The browser only shows the file dialog straight after a click, and saving took longer than that. Try again.");
    await expect(page.locator(".board-title")).toHaveText("Heist");
    await openProject(page);
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  });

  test("Try again keeps them once the browser lets it", async ({ served: page }) => {
    await untitledBoard(page, "Heist");
    await controls(page, { failKeep: "UnknownError" });
    await addScene(page, "INT. BANK - DAY");
    const banner = page.locator(".banner");
    await expect(banner).toContainText("Couldn't keep Heist in this browser.");
    await controls(page, { failKeep: undefined });
    await banner.getByRole("button", { name: "Try again" }).click();
    await expect(banner).toHaveCount(0);
    await kept(page);
    expect(await wouldWarn(page)).toBe(false);
  });
});

test("reopening after the page was closed: one permission click, then carry on", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenery");

  await page.reload();
  await expect(reopenButton(page)).toContainText("Heist.scenery");
  await reopenButton(page).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
  await expect(page.locator(".timeline .card .text")).toContainText("INT. BANK - DAY");
  expect((await getControls(page)).requests).toBe(1);

  await addScene(page, "EXT. ALLEY - NIGHT");
  await saved(page, "Heist.scenery");
  expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(2);
});

test("if Chrome's permission is refused, the board still opens, and Allow saving asks again", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await page.reload();
  await controls(page, { grant: false });
  await reopenButton(page).click();
  await expect(page.locator(".board-title")).toHaveText("Heist");
  const banner = page.getByRole("alert");
  await expect(banner).toContainText("Scenery needs your permission to save changes to Heist.scenery.");
  await addScene(page, "INT. BANK - DAY");
  await kept(page);
  await controls(page, { grant: true });
  await banner.getByRole("button", { name: "Allow saving" }).click();
  await saved(page, "Heist.scenery");
  expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(1);
});

test("a file changed outside Scenery while the page was closed: opening it again picks up the change", async ({ served: page }) => {
  await writeFile(page, "Fare.scenery", fare());
  await openFile(page, "Fare.scenery");
  await saved(page, "Fare.scenery");
  await page.reload();
  await writeFile(page, "Fare.scenery", fare("Edited elsewhere"));
  await reopenButton(page).click();
  await expect(page.locator(".board-title")).toHaveText("Edited elsewhere");
  await expect(page.locator(".banner")).toHaveCount(0);
});

test("Open project… loads a board with its view", async ({ served: page }) => {
  await writeFile(page, "Fare.scenery", fare());
  await openFile(page, "Fare.scenery");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  await expect(page.locator(".scratch .zoom-controls .pct")).toHaveText("80%");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).toHaveText("60%");
  await saved(page, "Fare.scenery");
});

test("opening a file that's already in the list opens that board", async ({ served: page }) => {
  await writeFile(page, "Fare.scenery", fare());
  await openFile(page, "Fare.scenery");
  await saved(page, "Fare.scenery");
  await appName(page).click();
  await untitledBoard(page, "Heist");
  await appName(page).click();
  await openFile(page, "Fare.scenery");
  await saved(page, "Fare.scenery");
  await appName(page).click();
  // Fare was opened last; Heist is still there too, once.
  await expect(boardNames(page)).toHaveText(["The Last Fare", "Heist"]);
  await expect(boardFiles(page)).toHaveText(["17 cards · 3 pages · Fare.scenery", "Empty · No file yet"]);
  await expect(reopenButton(page)).toContainText("Fare.scenery");
});

test("the start screen lists the boards in this browser; × takes one off the list, leaving its file", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await appName(page).click();
  await untitledBoard(page, "Sketch");
  await appName(page).click();
  // Each board by its title, with its file (or that it has none) underneath.
  await expect(boardNames(page)).toHaveText(["Sketch", "Heist"]);
  await expect(boardFiles(page)).toHaveText(["Empty · No file yet", "Empty · Heist.scenery"]);
  await expect(reopenButton(page)).toContainText("Sketch");
  const list = boardList(page);

  await list.getByRole("button", { name: "Remove Heist.scenery from this list" }).click();
  await answer(page, "Remove “Heist.scenery” from this list?", "The file itself stays where it is.", "Remove");
  await expect(boardNames(page)).toHaveText(["Sketch"]);
  expect((await readBoard(page, "Heist.scenery")).title).toBe("Heist");
});

test("a file that isn't a board is refused with a message", async ({ served: page }) => {
  await writeFile(page, "notes.json", '{"shopping": ["milk"]}');
  await openFile(page, "notes.json");
  await expect(page.getByRole("alert")).toContainText("Couldn't open notes.json. This file isn't a Scenery project.");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
});

test("cancelling a file dialog does nothing", async ({ served: page }) => {
  await controls(page, { cancel: true });
  await page.getByRole("button", { name: "Open project…" }).click();
  await expect(page.getByRole("button", { name: "Open project…" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await untitledBoard(page, "Heist");
  await controls(page, { cancel: true });
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText("No file yet");
  await expect(page.locator(".banner")).toHaveCount(0);
});

test("a file dialog asked for twice (a double-click, say) comes up once, and nothing complains", async ({ served: page }) => {
  const answered = () => expect.poll(() => getControls(page).then((c) => c.cancel)).toBe(false);
  await controls(page, { cancel: true, slowDialog: 300 });
  await page.getByRole("button", { name: "Open project…" }).dblclick();
  await answered();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await untitledBoard(page, "Heist");
  await controls(page, { cancel: true });
  await page.keyboard.press("Control+s");
  await page.keyboard.press("Control+s");
  await answered();
  await expect(page.locator(".banner")).toHaveCount(0);
});

test("Save As, then again: each copy keeps its own version", async ({ served: page }) => {
  await openSampleBoard(page);
  await controls(page, { save: "Fare.scenery" });
  await page.keyboard.press("Control+Shift+s");
  await saved(page, "Fare.scenery");
  expect((await readBoard(page, "Fare.scenery")).timeline).toHaveLength(15);
  expect((await getControls(page)).suggested).toBe("The Last Fare.scenery");

  await controls(page, { save: "Fare draft2.scenery" });
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /Save As/ }).click();
  await saved(page, "Fare draft2.scenery");
  expect((await getControls(page)).suggested).toBe("Fare.scenery");

  await addScene(page, "EXT. PIER - DAWN");
  await saved(page, "Fare draft2.scenery");
  expect((await readBoard(page, "Fare draft2.scenery")).timeline).toHaveLength(16);
  expect((await readBoard(page, "Fare.scenery")).timeline).toHaveLength(15);
});

test("Save As over the project's own file saves it there, though the Save dialog has emptied the file by the time the page is in front again", async ({ served: page }) => {
  await openSampleBoard(page);
  await controls(page, { save: SAMPLE_FILE, slowPick: 300 });
  await page.keyboard.press("Control+Shift+s");
  await expect.poll(async () => (await getControls(page)).slowPick).toBeUndefined();
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await saved(page, SAMPLE_FILE);
  expect((await readBoard(page, SAMPLE_FILE)).timeline).toHaveLength(15);
});

test("renaming the board is saved", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await page.locator(".board-title").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("The Heist");
  await page.keyboard.press("Enter");
  await expect(page.locator(".board-title")).toHaveText("The Heist");
  await saved(page, "Heist.scenery");
  expect((await readBoard(page, "Heist.scenery")).title).toBe("The Heist");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".board-title")).toHaveText("Heist");
});

test.describe("the file is changed somewhere else", () => {
  test("with changes here too: asks; Keep mine overwrites the file", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await openFile(page, "Fare.scenery");
    await saved(page, "Fare.scenery");
    await writeFile(page, "Fare.scenery", fare("Their title"));
    await addScene(page, "EXT. PIER - DAWN");

    const banner = page.locator(".banner");
    await expect(banner).toContainText("Fare.scenery was changed outside Scenery");
    await expect(status(page)).toHaveAttribute("data-state", "stopped");
    await expect(unsavedDot(page)).toBeVisible();
    await kept(page);
    expect((await readBoard(page, "Fare.scenery")).title).toBe("Their title");

    await banner.getByRole("button", { name: /Keep mine/ }).click();
    await saved(page, "Fare.scenery");
    await expect(banner).toHaveCount(0);
    const file = await readBoard(page, "Fare.scenery");
    expect(file.title).toBe("The Last Fare");
    expect(file.timeline).toHaveLength(16);
  });

  test("Load the file's version replaces the board; Ctrl+Z brings yours back", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await openFile(page, "Fare.scenery");
    await saved(page, "Fare.scenery");
    await writeFile(page, "Fare.scenery", fare("Their title"));
    await addScene(page, "EXT. PIER - DAWN");

    await page.locator(".banner").getByRole("button", { name: "Load the file's version" }).click();
    await expect(page.locator(".board-title")).toHaveText("Their title");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await saved(page, "Fare.scenery");

    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    await saved(page, "Fare.scenery");
    expect((await readBoard(page, "Fare.scenery")).timeline).toHaveLength(16);
  });

  test("with nothing unsaved here: coming back to the page picks up the change", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await openFile(page, "Fare.scenery");
    await saved(page, "Fare.scenery");
    await writeFile(page, "Fare.scenery", fare("Edited in another program"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".board-title")).toHaveText("Edited in another program");
    await expect(page.locator(".banner")).toHaveCount(0);
  });

  test("with something changed here while it's being read: asks, and leaves yours alone", async ({ served: page }) => {
    await writeFile(page, "Fare.scenery", fare());
    await openFile(page, "Fare.scenery");
    await saved(page, "Fare.scenery");
    await writeFile(page, "Fare.scenery", fare("Their title"));
    await controls(page, { slowRead: HELD });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await addScene(page, "EXT. PIER - DAWN");
    await controls(page, { slowRead: 0 }); // it's read now
    await expect(page.locator(".banner")).toContainText("Fare.scenery was changed outside Scenery");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  });
});

test.describe("the board is open in two tabs", () => {
  test("a change in one shows in the other when you come back to it", async ({ served: page, context }) => {
    await newBoard(page, "Heist.scenery");
    const other = await context.newPage();
    const otherErrors = errorsIn(other);
    await other.goto(page.url());
    await reopenButton(other).click();
    await addScene(other, "INT. BANK - DAY");
    await saved(other, "Heist.scenery");
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".timeline .card")).toHaveCount(1);
    await expect(page.locator(".banner")).toHaveCount(0);
    expect(otherErrors, "no errors in the other tab").toEqual([]);
  });

  test("changes in both: asks; Load the other tab's version, or Keep mine", async ({ served: page, context }) => {
    await untitledBoard(page, "Heist");
    await kept(page);
    const other = await context.newPage();
    const otherErrors = errorsIn(other);
    await other.goto(page.url());
    await reopenButton(other).click();
    await addScene(other, "INT. BANK - DAY");
    await kept(other);

    await addScene(page, "EXT. ALLEY - NIGHT");
    const banner = page.locator(".banner");
    await expect(banner).toContainText("Heist was changed in another tab");
    await expect(banner).toContainText("Changes here are on hold until you choose.");
    await banner.getByRole("button", { name: "Load the other tab's version" }).click();
    await expect(page.locator(".timeline .card .text")).toContainText(["INT. BANK - DAY"]);
    await expect(banner).toHaveCount(0);

    await addScene(other, "INT. VAULT - NIGHT");
    await kept(other);
    await page.keyboard.press("Control+z"); // back to mine: EXT. ALLEY
    await expect(banner).toContainText("changed in another tab");
    await banner.getByRole("button", { name: "Keep mine" }).click();
    await expect(banner).toHaveCount(0);
    await kept(page);
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(other.locator(".timeline .card .text")).toContainText(["EXT. ALLEY - NIGHT"]);
    expect(otherErrors, "no errors in the other tab").toEqual([]);
  });
});

test("when Chrome stops allowing writes: saving to the file waits, and Allow saving fixes it", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await controls(page, { failWrite: "NotAllowedError" });
  await addScene(page, "INT. BANK - DAY");
  const banner = page.locator(".banner");
  await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenery");
  await expect(status(page)).toHaveAttribute("data-state", "stopped");
  await expect(unsavedDot(page)).toBeVisible();
  await kept(page);
  expect(await wouldWarn(page)).toBe(false);

  await controls(page, { failWrite: undefined, permission: "prompt" });
  await banner.getByRole("button", { name: "Allow saving" }).click();
  await saved(page, "Heist.scenery");
  expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(1);
});

test("any other write error: Try again", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await controls(page, { failWrite: "QuotaExceededError" });
  await addScene(page, "INT. BANK - DAY");
  await expect(page.locator(".banner")).toContainText("Couldn't save to Heist.scenery");
  await controls(page, { failWrite: undefined });
  await page.locator(".banner").getByRole("button", { name: "Try again" }).click();
  await saved(page, "Heist.scenery");
});

test("a banner's button pressed, what's typed next still goes in the script", async ({ served: page }) => {
  await openSampleBoard(page);
  await page.getByRole("tab", { name: "Script" }).click();
  const line = page.locator(".script-text .ln").nth(2);
  await line.click();
  const banner = page.locator(".banner");
  for (const [failWrite, way] of [["NotAllowedError", "Allow saving"], ["QuotaExceededError", "Try again"]]) {
    await controls(page, { failWrite });
    await page.keyboard.type("a");
    await expect(banner).toBeVisible();
    await controls(page, { failWrite: undefined });
    await banner.getByRole("button", { name: way }).click();
    await expect(banner).toHaveCount(0);
    await page.keyboard.type("b");
  }
  // And something merely said, dismissed.
  await writeFile(page, "notes.txt", "Not a project");
  await controls(page, { open: "notes.txt" });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Open project…" }).click();
  await banner.getByRole("button", { name: "Dismiss" }).click();
  await expect(banner).toHaveCount(0);
  await page.keyboard.type("c");
  await expect(line).toContainText("ababc");
});

test("closing the page right after a change warns only until it's kept in the browser", async ({ served: page }) => {
  await untitledBoard(page, "Heist");
  await kept(page);
  expect(await wouldWarn(page)).toBe(false);
  await addScene(page, "INT. BANK - DAY");
  expect(await wouldWarn(page)).toBe(true);
  await kept(page);
  expect(await wouldWarn(page)).toBe(false);
});

test("clicking the app's name closes the board, back to the start screen, offering to reopen it", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await addScene(page, "INT. BANK - DAY");
  await appName(page).click();
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(reopenButton(page)).toContainText("Heist.scenery");
  // Saved on the way out, without waiting for autosave.
  await expect.poll(() => readBoard(page, "Heist.scenery").then((b) => b.timeline.length, () => 0)).toBe(1);
  await reopenButton(page).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
});

test("clicking the app's name goes back at once, even while the file takes a while to write", async ({ served: page }) => {
  await newBoard(page, "Heist.scenery");
  await controls(page, { slowWrite: 2000 });
  await addScene(page, "INT. BANK - DAY");
  await appName(page).click();
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible({ timeout: 500 });
  await expect(reopenButton(page)).toContainText("Heist.scenery", { timeout: 500 });
  // The file gets the change behind the start screen. (A read can fail mid-write: that's not written yet too.)
  const scenesInFile = () => readBoard(page, "Heist.scenery").then((b) => b.timeline.length, () => 0);
  expect(await scenesInFile()).toBe(0);
  await expect.poll(scenesInFile, { timeout: 5000 }).toBe(1);
  await controls(page, { slowWrite: 0 });
  await reopenButton(page).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
  await saved(page, "Heist.scenery");
});

test("closed while it's first being saved to a file, it has that file all the same; Ctrl+S meanwhile doesn't ask for another", async ({ served: page }) => {
  await untitledBoard(page, "Heist");
  await controls(page, { save: "Heist.scenery", slowWrite: HELD });
  await page.keyboard.press("Control+s");
  await expect.poll(() => getControls(page).then((c) => c.save)).toBeUndefined(); // chosen, and being written
  await controls(page, { suggested: undefined });
  await page.keyboard.press("Control+s");
  await appName(page).click();
  await controls(page, { slowWrite: 0 }); // it's written now
  await expect(boardFiles(page)).toContainText("Heist.scenery");
  expect((await getControls(page)).suggested).toBeUndefined();
  await reopenButton(page).click();
  await saved(page, "Heist.scenery");
  expect((await readBoard(page, "Heist.scenery")).title).toBe("Heist");
});

test("a script still being read to import as its project's closed doesn't go into the next one", async ({ served: page }) => {
  await writeFile(page, "Fare.fountain", "INT. TAXI - NIGHT\n\nRain.\n");
  await untitledBoard(page, "Heist");
  await page.getByRole("tab", { name: "Script" }).click();
  await controls(page, { open: "Fare.fountain", slowRead: HELD });
  await page.locator(".draft-name").click();
  await page.getByRole("menuitem", { name: "Import new draft…" }).click();
  await expect.poll(() => getControls(page).then((c) => c.open)).toBeUndefined(); // chosen, and being read
  await appName(page).click();
  await untitledBoard(page, "Other");
  await controls(page, { slowRead: 0 });
  await page.waitForTimeout(300); // long enough to have read it
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(page.locator(".script-text .ln")).toHaveText([""]);
  await expect(page.locator(".draft-name")).toHaveText("Draft 1");
});

test("what's changed in a project while another is being opened is kept with it, without asking", async ({ served: page }) => {
  await writeFile(page, "Fare.scenery", fare());
  await newBoard(page, "Heist.scenery");
  await controls(page, { open: "Fare.scenery", slowWrite: HELD, slowRead: HELD });
  await addScene(page, "INT. BANK - DAY");
  await openProject(page);
  await addScene(page, "INT. VAULT - DAY");
  await controls(page, { slowWrite: 0 }); // the first is written now
  await expect.poll(() => getControls(page).then((c) => c.open)).toBeUndefined(); // chosen, and being read
  await addScene(page, "EXT. PIER - DAWN");
  await controls(page, { slowRead: 0 });
  await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  expect((await readBoard(page, "Heist.scenery")).timeline).toHaveLength(3);
});
