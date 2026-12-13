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
/** Everything is kept in the browser. */
const kept = (page: Page) => expect(status(page)).toHaveAttribute("data-kept", "kept");
const autoSave = (page: Page) => page.getByRole("switch", { name: "Auto save" });
const unsavedDot = (page: Page) => page.getByRole("img", { name: "Not saved" });
const titleInput = (page: Page) => page.getByRole("textbox", { name: "Board title" });

/** New board, titled; no file yet. */
async function untitledBoard(page: Page, title: string) {
  await page.getByRole("button", { name: "New board" }).click();
  await expect(titleInput(page)).toBeFocused();
  await page.keyboard.type(title);
  await page.keyboard.press("Enter");
  await expect(page.locator(".board-title")).toHaveText(title);
}

/** New board, titled after `name` and saved to that file with Ctrl+S. */
async function newBoard(page: Page, name: string) {
  await untitledBoard(page, name.replace(/\.scenes\.json$/, ""));
  await controls(page, { save: name });
  await page.keyboard.press("Control+s");
  await saved(page, name);
}

async function openFile(page: Page, name: string) {
  await controls(page, { open: name });
  await page.getByRole("button", { name: "Open board…" }).click();
}

const appName = (page: Page) => page.getByRole("button", { name: "Scenery", exact: true });
const reopenButton = (page: Page) => page.getByRole("button", { name: /Reopen/ });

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

const fare = (title = "The Last Fare") => serialize({ ...sampleBoard(), title }, { split: 0.5, pan: { x: 30, y: 50 }, zoom: 0.8 });

test("on the page opened from disk: just the name, New board and Open board", async ({ page }) => {
  await page.goto(APP);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveText(["New board", "Open board…"]);
  await expect(page.getByText(/sample|asks where to save/i)).toHaveCount(0);
  await page.screenshot({ path: "test-results/start-screen.png" });
  // There's no hidden way into a sample board either.
  await page.goto(APP + "#sample");
  await expect(page.getByRole("button")).toHaveText(["New board", "Open board…"]);
});

test("New board starts Untitled with no file; Ctrl+S asks where to save it, then every change saves itself", async ({ served: page }) => {
  await page.getByRole("button", { name: "New board" }).click();
  await expect(titleInput(page)).toHaveValue("Untitled");
  await expect(titleInput(page)).toBeFocused();
  await expect(status(page)).toHaveText("No file yet");
  await expect(unsavedDot(page)).toHaveCount(0);
  await expect(autoSave(page)).toHaveAttribute("aria-disabled", "true");
  expect((await getControls(page)).suggested).toBeUndefined(); // no Save dialog yet

  await page.keyboard.type("Heist");
  await page.keyboard.press("Enter");
  await addScene(page, "INT. BANK - DAY");
  await kept(page);
  await expect(unsavedDot(page)).toBeVisible();
  await page.screenshot({ path: "test-results/untitled-board.png" });

  await controls(page, { save: "Heist.scenes.json" });
  await page.keyboard.press("Control+s");
  await saved(page, "Heist.scenes.json");
  expect((await getControls(page)).suggested).toBe("Heist.scenes.json");
  await expect(unsavedDot(page)).toHaveCount(0);
  await expect(autoSave(page)).not.toHaveAttribute("aria-disabled", "true");
  expect(await readBoard(page, "Heist.scenes.json")).toMatchObject({ format: "scene-cards", title: "Heist" });

  await addScene(page, "EXT. ALLEY - NIGHT");
  await saved(page, "Heist.scenes.json");
  const file = await readBoard(page, "Heist.scenes.json");
  expect(Object.values(file.cards)).toEqual([
    { heading: "INT. BANK - DAY", summary: "", color: null },
    { heading: "EXT. ALLEY - NIGHT", summary: "", color: null },
  ]);
  expect(file.timeline).toHaveLength(2);
});

test("Ctrl+S straight after typing a new board's title uses that title", async ({ served: page }) => {
  await page.getByRole("button", { name: "New board" }).click();
  await expect(titleInput(page)).toBeFocused();
  await page.keyboard.type("Heist");
  await controls(page, { save: "Heist.scenes.json" });
  await page.keyboard.press("Control+s");
  await saved(page, "Heist.scenes.json");
  expect((await getControls(page)).suggested).toBe("Heist.scenes.json");
  await expect(page.locator(".board-title")).toHaveText("Heist");
  expect((await readBoard(page, "Heist.scenes.json")).title).toBe("Heist");
});

test("File → Save is Ctrl+S", async ({ served: page }) => {
  await untitledBoard(page, "Heist");
  await controls(page, { save: "Heist.scenes.json" });
  await page.getByRole("button", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /^Save/ }).first().click();
  await saved(page, "Heist.scenes.json");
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

  test("is greyed out until the board has a file, and clicking it changes nothing", async ({ served: page }) => {
    await untitledBoard(page, "Heist");
    await expect(autoSave(page)).toHaveAttribute("aria-disabled", "true");
    await expect(autoSave(page)).toHaveAttribute("title", /Save the board to a file first/);
    await autoSave(page).click({ force: true });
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
    await kept(page);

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
      new MutationObserver(() => (window as unknown as { noteState: (s: string) => void }).noteState(el.getAttribute("data-state")!)).observe(el, {
        attributeFilter: ["data-state"],
      });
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

  test("off: changes not saved to the file are kept in the browser, so leaving doesn't ask and Reopen brings them back", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");
    await kept(page);
    expect(await wouldWarn(page)).toBe(false);

    const asked: string[] = [];
    page.on("dialog", (d) => {
      asked.push(d.message());
      void d.dismiss();
    });
    await appName(page).click();
    await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
    expect(asked).toEqual([]);
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);

    await page.reload();
    await reopenButton(page).click();
    await expect(page.locator(".timeline .card")).toHaveCount(1);
    await expect(unsavedDot(page)).toBeVisible();
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(0);
    await page.keyboard.press("Control+s");
    await saved(page, "Heist.scenes.json");
    expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(1);
  });

  test("off: Revert to saved drops the changes the file doesn't have; Ctrl+Z brings them back", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await addScene(page, "INT. BANK - DAY");
    await saved(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "EXT. ALLEY - NIGHT");
    await expect(unsavedDot(page)).toBeVisible();

    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /Revert to saved/ }).click();
    await expect(page.locator(".timeline .card")).toHaveCount(1);
    await saved(page, "Heist.scenes.json");
    await expect(unsavedDot(page)).toHaveCount(0);
    await page.getByRole("button", { name: "File" }).click();
    await expect(page.getByRole("menuitem", { name: /Revert to saved/ })).toBeDisabled();
    await page.keyboard.press("Escape");

    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(2);
    await expect(unsavedDot(page)).toBeVisible();
  });

  test("off: Allow saving fixes the permission but leaves the changes waiting for Ctrl+S", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
    await autoSave(page).click();
    await addScene(page, "INT. BANK - DAY");
    await controls(page, { failWrite: "NotAllowedError" });
    await page.keyboard.press("Control+s");
    const banner = page.locator(".banner");
    await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenes.json");
    await expect(banner).toContainText("Your changes are kept in this browser meanwhile.");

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

  test("is remembered after the page is reloaded", async ({ served: page }) => {
    await newBoard(page, "Heist.scenes.json");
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

test.describe("when the browser can't keep changes", () => {
  test("says so; leaving asks first, and a slow answer costs one more click, not a second question", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await untitledBoard(page, "Heist");
    await kept(page);
    await controls(page, { failKeep: "QuotaExceededError" });
    await addScene(page, "INT. BANK - DAY");
    const banner = page.locator(".banner").first();
    await expect(banner).toContainText("Couldn't keep Heist: this browser's storage for Scenery is full.");
    await expect(status(page)).toHaveAttribute("data-kept", "stopped");
    expect(await wouldWarn(page)).toBe(true);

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
    await expect(page.getByRole("status")).toContainText("The browser only shows the file dialog straight after a click", { timeout: 10_000 });
    expect(asked).toEqual(["Your latest changes to Heist couldn't be kept in this browser and will be lost. Continue anyway?"]);
    await expect(page.locator(".board-title")).toHaveText("Heist");

    await controls(page, { failKeep: undefined });
    await openBoard();
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
    expect(asked).toHaveLength(1);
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
  await newBoard(page, "Heist.scenes.json");
  await addScene(page, "INT. BANK - DAY");
  await saved(page, "Heist.scenes.json");

  await page.reload();
  await expect(reopenButton(page)).toContainText("Heist.scenes.json");
  await reopenButton(page).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
  await expect(page.locator(".timeline .card .heading")).toContainText("INT. BANK - DAY");
  expect((await getControls(page)).requests).toBe(1);

  await addScene(page, "EXT. ALLEY - NIGHT");
  await saved(page, "Heist.scenes.json");
  expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(2);
});

test("if Chrome's permission is refused, the board still opens, and Allow saving asks again", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await page.reload();
  await controls(page, { grant: false });
  await reopenButton(page).click();
  await expect(page.locator(".board-title")).toHaveText("Heist");
  const banner = page.getByRole("alert");
  await expect(banner).toContainText("Scenery needs your permission to save changes to Heist.scenes.json.");
  await addScene(page, "INT. BANK - DAY");
  await kept(page);
  await controls(page, { grant: true });
  await banner.getByRole("button", { name: "Allow saving" }).click();
  await saved(page, "Heist.scenes.json");
  expect((await readBoard(page, "Heist.scenes.json")).timeline).toHaveLength(1);
});

test("a file changed outside Scenery while the page was closed: Reopen picks up the change", async ({ served: page }) => {
  await writeFile(page, "Fare.scenes.json", fare());
  await openFile(page, "Fare.scenes.json");
  await saved(page, "Fare.scenes.json");
  await page.reload();
  await writeFile(page, "Fare.scenes.json", fare("Edited elsewhere"));
  await reopenButton(page).click();
  await expect(page.locator(".board-title")).toHaveText("Edited elsewhere");
  await expect(page.locator(".banner")).toHaveCount(0);
});

test.describe("a file remembered by an earlier version of the app", () => {
  /** What an earlier version stored for Reopen: the file's handle itself. */
  const rememberAsBefore = (page: Page, name: string) =>
    page.evaluate(
      (name) =>
        new Promise<void>((resolve, reject) => {
          void navigator.storage.getDirectory().then(async (dir) => {
            const handle = await dir.getFileHandle(name);
            const req = indexedDB.open("scene-cards", 1);
            req.onupgradeneeded = () => req.result.createObjectStore("kv");
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const t = req.result.transaction("kv", "readwrite");
              t.objectStore("kv").put({ handle, name, title: "The Last Fare" }, "last");
              t.oncomplete = () => {
                req.result.close();
                resolve();
              };
              t.onerror = () => reject(t.error);
            };
          }, reject);
        }),
      name,
    );

  test("Reopen opens it, and it's kept in the browser from then on", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await rememberAsBefore(page, "Fare.scenes.json");
    await page.reload();
    await expect(reopenButton(page)).toContainText("Fare.scenes.json");
    await reopenButton(page).click();
    await saved(page, "Fare.scenes.json");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await appName(page).click();
    await page.reload();
    await expect(reopenButton(page)).toContainText("Fare.scenes.json");
  });

  test("once it's been moved or deleted, Reopen says so and stops offering it", async ({ served: page }) => {
    await writeFile(page, "Fare.scenes.json", fare());
    await rememberAsBefore(page, "Fare.scenes.json");
    await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("Fare.scenes.json"));
    await page.reload();
    await reopenButton(page).click();
    await expect(page.getByRole("alert")).toContainText("Couldn't find Fare.scenes.json");
    await expect(reopenButton(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "New board" })).toBeVisible();
    await expect(reopenButton(page)).toHaveCount(0);
  });
});

test("Open board… loads a board with its view", async ({ served: page }) => {
  await writeFile(page, "Fare.scenes.json", fare());
  await openFile(page, "Fare.scenes.json");
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".board-title")).toHaveText("The Last Fare");
  await expect(page.locator(".zoom-controls .pct")).toHaveText("80%");
  await saved(page, "Fare.scenes.json");
});

test("opening a file that's already in the list opens that board", async ({ served: page }) => {
  await writeFile(page, "Fare.scenes.json", fare());
  await openFile(page, "Fare.scenes.json");
  await saved(page, "Fare.scenes.json");
  await appName(page).click();
  await untitledBoard(page, "Heist");
  await appName(page).click();
  await openFile(page, "Fare.scenes.json");
  await saved(page, "Fare.scenes.json");
  await appName(page).click();
  // Reopen offers Fare; the list has only Heist.
  await expect(reopenButton(page)).toContainText("Fare.scenes.json");
  await expect(page.locator(".start-kept li")).toHaveText([/Heist/]);
});

test("the start screen lists the other boards in this browser; × takes one off the list, leaving its file", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await appName(page).click();
  await untitledBoard(page, "Sketch");
  await appName(page).click();
  await expect(reopenButton(page)).toContainText("Sketch");
  const list = page.locator(".start-kept li");
  await expect(list).toHaveText([/Heist\.scenes\.json/]);

  const asked: string[] = [];
  page.once("dialog", (d) => {
    asked.push(d.message());
    void d.accept();
  });
  await list.getByRole("button", { name: "Remove Heist.scenes.json from this list" }).click();
  await expect(list).toHaveCount(0);
  expect(asked).toEqual(["Remove “Heist.scenes.json” from this list? The file itself stays where it is."]);
  expect((await readBoard(page, "Heist.scenes.json")).title).toBe("Heist");
});

test("a file that isn't a board is refused with a message", async ({ served: page }) => {
  await writeFile(page, "notes.json", '{"shopping": ["milk"]}');
  await openFile(page, "notes.json");
  await expect(page.getByRole("alert")).toContainText("Couldn't open notes.json. This file isn't a Scenery board.");
  await expect(page.getByRole("button", { name: "New board" })).toBeVisible();
});

test("cancelling a file dialog does nothing", async ({ served: page }) => {
  await controls(page, { cancel: true });
  await page.getByRole("button", { name: "Open board…" }).click();
  await expect(page.getByRole("button", { name: "Open board…" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await untitledBoard(page, "Heist");
  await controls(page, { cancel: true });
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText("No file yet");
  await expect(page.locator(".banner")).toHaveCount(0);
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
    await kept(page);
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
    await writeFile(page, "Fare.scenes.json", fare("Edited in another program"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".board-title")).toHaveText("Edited in another program");
    await expect(page.locator(".banner")).toHaveCount(0);
  });
});

test.describe("the board is open in two tabs", () => {
  test("a change in one shows in the other when you come back to it", async ({ served: page, context }) => {
    await newBoard(page, "Heist.scenes.json");
    const other = await context.newPage();
    const otherErrors = errorsIn(other);
    await other.goto(page.url());
    await reopenButton(other).click();
    await addScene(other, "INT. BANK - DAY");
    await saved(other, "Heist.scenes.json");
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
    await expect(page.locator(".timeline .card .heading")).toContainText(["INT. BANK - DAY"]);
    await expect(banner).toHaveCount(0);

    await addScene(other, "INT. VAULT - NIGHT");
    await kept(other);
    await page.keyboard.press("Control+z"); // back to mine: EXT. ALLEY
    await expect(banner).toContainText("changed in another tab");
    await banner.getByRole("button", { name: "Keep mine" }).click();
    await expect(banner).toHaveCount(0);
    await kept(page);
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(other.locator(".timeline .card .heading")).toContainText(["EXT. ALLEY - NIGHT"]);
    expect(otherErrors, "no errors in the other tab").toEqual([]);
  });
});

test("when Chrome stops allowing writes: saving to the file waits, and Allow saving fixes it", async ({ served: page }) => {
  await newBoard(page, "Heist.scenes.json");
  await controls(page, { failWrite: "NotAllowedError" });
  await addScene(page, "INT. BANK - DAY");
  const banner = page.locator(".banner");
  await expect(banner).toContainText("The browser isn't letting Scenery save to Heist.scenes.json");
  await expect(status(page)).toHaveAttribute("data-state", "stopped");
  await expect(unsavedDot(page)).toBeVisible();
  await kept(page);
  expect(await wouldWarn(page)).toBe(false);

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
  await newBoard(page, "Heist.scenes.json");
  await addScene(page, "INT. BANK - DAY");
  await appName(page).click();
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(reopenButton(page)).toContainText("Heist.scenes.json");
  // Saved on the way out, without waiting for autosave.
  expect(JSON.parse(await readFile(page, "Heist.scenes.json")).timeline).toHaveLength(1);
  await reopenButton(page).click();
  await expect(page.locator(".timeline .card")).toHaveCount(1);
});

test("screenshot for review: a board with a file", async ({ served: page }) => {
  await writeFile(page, "The Last Fare.scenes.json", fare());
  await openFile(page, "The Last Fare.scenes.json");
  await saved(page, "The Last Fare.scenes.json");
  await page.getByRole("button", { name: "File" }).click();
  await page.screenshot({ path: "test-results/file-menu.png" });
});
