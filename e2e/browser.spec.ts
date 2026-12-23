// Firefox and Safari can't save into a file on disk, so there boards are only
// kept in the browser: Open project… brings a copy of a file in, Ctrl+S
// (Download a copy) takes one out, and Auto save is off and greyed out.
// These tests run in Chrome with its file access taken away before the app
// starts, which is what those browsers look like to the app; everything
// else (IndexedDB, downloads, the file chooser) is Chrome's real code.

import { test as base, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { SERVED } from "./fakeFiles";
import { addSceneAtEnd as addScene, answer } from "./fixtures";
import { serialize } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

function withoutFileAccess() {
  for (const name of ["showOpenFilePicker", "showSaveFilePicker", "showDirectoryPicker"]) {
    delete (window as unknown as Record<string, unknown>)[name];
    delete (Window.prototype as unknown as Record<string, unknown>)[name];
  }
}

/** Fails the test on any page error. */
function watchErrors(page: Page, errors: string[]) {
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) errors.push(m.text());
  });
}

async function start(page: Page) {
  await page.addInitScript(withoutFileAccess);
  await page.goto(SERVED);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
}

/** `kept`: the start screen, in a browser that can't save into files. */
const test = base.extend<{ kept: Page }>({
  kept: async ({ page }, use) => {
    const errors: string[] = [];
    watchErrors(page, errors);
    await start(page);
    await use(page);
    expect(errors, "no errors in the page").toEqual([]);
  },
});

const status = (page: Page) => page.locator(".file-status");
/** The board is open and everything is kept in the browser. */
async function kept(page: Page) {
  await expect(status(page)).toHaveText("In this browser");
  await expect(status(page)).toHaveAttribute("data-kept", "kept");
}
/** The dot: changes that aren't in a file (a downloaded copy, or the file opened) yet. */
const unsavedDot = (page: Page) => page.getByRole("img", { name: "Not saved" });
const title = (page: Page) => page.locator(".board-title");

/** New project, then name it (it's ready to retype straight away), and go to its cards. Without a name, it stays "Untitled…". */
async function newBoard(page: Page, name?: string) {
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Project title" })).toBeFocused();
  if (name) await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.getByRole("tab", { name: "Cards" }).click();
  await kept(page);
}
const autoSave = (page: Page) => page.getByRole("switch", { name: "Auto save" });

/** Open project… and pick a file, as from the browser's Open dialog. */
async function openFile(page: Page, name: string, text: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open project…" }).click();
  await (await chooser).setFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
}

const closeBoard = (page: Page) => page.getByRole("button", { name: "Scenery", exact: true }).click();
/** The start screen's list of boards; its first row is the last one opened. */
const boardList = (page: Page) => page.getByRole("region", { name: "Your projects" });
const boardNames = (page: Page) => boardList(page).locator(".start-board-name");
const reopen = (page: Page) => boardList(page).getByRole("button", { name: /^Last opened/ });

const fare = (t = "The Last Fare") => serialize({ ...sampleBoard(), title: t }, { split: 0.5, pan: { x: 30, y: 50 }, zoom: 0.8, timelineZoom: 0.6, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" });

/** The boards kept in the page's browser, as stored. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ title: string; board: { title: string; timeline: unknown[] } }[]>((resolve, reject) => {
        const req = indexedDB.open("scene-cards");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction("kv").objectStore("kv").getAll(IDBKeyRange.bound("board:", "board:￿"));
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            db.close();
            resolve((all.result as { title: string; text: string }[]).map((s) => ({ title: s.title, board: JSON.parse(s.text) })));
          };
        };
      }),
  );

/** What another tab would do to the (only) board kept here: rename it, or remove it from the start screen. */
const otherTab = (page: Page, change: { title: string } | "remove") =>
  page.evaluate(
    (change) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("scene-cards");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const t = db.transaction("kv", "readwrite");
          const s = t.objectStore("kv");
          const all = s.getAll(IDBKeyRange.bound("board:", "board:￿"));
          all.onsuccess = () => {
            const [old] = all.result as { id: string; text: string; modified: number }[];
            const key = `board:${old.id}`;
            if (change === "remove") return void s.delete(key);
            const text = JSON.stringify({ ...JSON.parse(old.text), title: change.title }, null, 2) + "\n";
            s.put({ ...old, title: change.title, text, modified: old.modified + 1 }, key);
          };
          t.oncomplete = () => {
            db.close();
            resolve();
          };
          t.onerror = () => reject(t.error);
        };
      }),
    change,
  );

test("the start screen says boards are kept in the browser, with New project and Open project…", async ({ kept: page }) => {
  await expect(page.getByRole("button")).toHaveText(["New project", "Open project…"]);
  await expect(page.locator(".start")).toContainText("Projects are kept in this browser. Ctrl+S downloads a copy.");
  await expect(page.getByText(/needs Chrome/)).toHaveCount(0);
});

test("New project: named straight away, saved as you go, and reopened after the page is closed", async ({ kept: page }) => {
  await newBoard(page, "Heist");
  await expect(title(page)).toHaveText("Heist");
  await addScene(page, "INT. BANK - DAY");
  await kept(page);
  expect(await stored(page)).toEqual([{ title: "Heist", board: expect.objectContaining({ title: "Heist", timeline: [expect.anything()] }) }]);

  await page.reload();
  await expect(reopen(page)).toContainText("Heist");
  await reopen(page).click();
  await expect(page.locator(".timeline .card .text")).toContainText(["INT. BANK - DAY"]);
  await kept(page);
});

test("closing the page with a title still being typed asks first; staying, the project has it", async ({ kept: page }) => {
  await newBoard(page, "Heist");
  await title(page).click();
  await page.keyboard.type("The Long Heist");
  const asks = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const ask = await asks;
  expect(ask.type()).toBe("beforeunload");
  await ask.dismiss();
  await expect(title(page)).toHaveText("The Long Heist");
  await kept(page);
  expect(await stored(page)).toEqual([expect.objectContaining({ title: "The Long Heist" })]);
});

test("several boards: all in one list on the start screen, the last one opened first, to open or remove", async ({ kept: page }) => {
  await newBoard(page);
  await expect(title(page)).toHaveText("Untitled");
  await closeBoard(page);
  await expect(boardNames(page)).toHaveText(["Untitled"]);
  await expect(boardList(page).locator(".start-board-file")).toHaveText(["Empty · In this browser"]);
  await expect(reopen(page)).toContainText("Untitled");
  await expect(page.getByRole("button", { name: /Reopen/ })).toHaveCount(0);

  await newBoard(page);
  await expect(title(page)).toHaveText("Untitled 2");
  await closeBoard(page);
  await expect(boardNames(page)).toHaveText(["Untitled 2", "Untitled"]);
  await expect(reopen(page)).toContainText("Untitled 2");

  await boardList(page).getByRole("listitem").nth(1).locator(".start-board-open").click();
  await expect(title(page)).toHaveText("Untitled");
  await closeBoard(page);
  await expect(boardNames(page)).toHaveText(["Untitled", "Untitled 2"]);

  // Removing asks first; saying no keeps it.
  const remove = page.getByRole("button", { name: "Remove Untitled 2 from this browser" });
  const asks = ["Remove “Untitled 2” from this browser?", "This can't be undone. Download a copy first if you want to keep it."] as const;
  await remove.click();
  await answer(page, ...asks, "Cancel");
  await expect(boardNames(page)).toHaveText(["Untitled", "Untitled 2"]);
  await remove.click();
  await answer(page, ...asks, "Remove");
  await expect(boardNames(page)).toHaveText(["Untitled"]);
  expect((await stored(page)).map((s) => s.title)).toEqual(["Untitled"]);
});

test("Open project… keeps a copy of the file; opening it again unchanged doesn't keep it twice", async ({ kept: page }) => {
  await openFile(page, "Fare.scenery", fare());
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(title(page)).toHaveText("The Last Fare");
  await expect(page.locator(".scratch .zoom-controls .pct")).toHaveText("80%");
  await expect(page.locator(".cards-toolbar .zoom-controls .pct")).toHaveText("60%");
  await kept(page);

  // Ctrl+O shows the same Open dialog; choosing nothing changes nothing.
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Control+o");
  await (await chooser).setFiles([]);
  await expect(title(page)).toHaveText("The Last Fare");
  await closeBoard(page);
  await openFile(page, "Fare.scenery", fare());
  await expect(title(page)).toHaveText("The Last Fare");
  expect(await stored(page)).toHaveLength(1);

  await closeBoard(page);
  await openFile(page, "notes.json", '{"shopping": ["milk"]}');
  await expect(page.getByRole("alert")).toContainText("Couldn't open notes.json. This file isn't a Scenery project.");
  expect(await stored(page)).toHaveLength(1);
});

test("Ctrl+S downloads a copy of the board as a file, clearing the dot; it carries on in the browser", async ({ kept: page }) => {
  await openFile(page, "Fare.scenery", fare());
  await kept(page);
  await expect(unsavedDot(page)).toHaveCount(0);
  await addScene(page, "EXT. PIER - DAWN");
  await kept(page);
  await expect(unsavedDot(page)).toBeVisible();

  const viaKeys = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const file = await viaKeys;
  expect(file.suggestedFilename()).toBe("The Last Fare.scenery");
  const text = await readFile(await file.path(), "utf8");
  expect(JSON.parse(text)).toMatchObject({ format: "scenery", title: "The Last Fare", timeline: expect.any(Array) });
  expect(JSON.parse(text).timeline).toHaveLength(16);
  await kept(page);
  await expect(unsavedDot(page)).toHaveCount(0);

  // Still no dot after reopening.
  await page.reload();
  await reopen(page).click();
  await kept(page);
  await expect(unsavedDot(page)).toHaveCount(0);

  await page.getByRole("button", { name: "File" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    /^New project$/,
    /^Open project…Ctrl\+O$/,
    /^Download a copyCtrl\+S$/,
  ]);
  const viaMenu = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Download a copy/ }).click();
  expect((await viaMenu).suggestedFilename()).toBe("The Last Fare.scenery");

  // The copy opens again as the same board, still kept just once.
  await closeBoard(page);
  await openFile(page, "The Last Fare.scenery", text);
  await expect(page.locator(".timeline .card")).toHaveCount(13);
  expect(await stored(page)).toHaveLength(1);

  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toContainText("Ctrl+SDownload a copy");
  await expect(page.getByRole("dialog")).not.toContainText("Ctrl+Shift+S");
});

test("Auto save is shown off and greyed out, saying why", async ({ kept: page }) => {
  await newBoard(page, "Heist");
  await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");
  await expect(autoSave(page)).toHaveAttribute("aria-disabled", "true");
  await expect(autoSave(page)).toHaveAttribute("title", "Not available in this browser");
  await autoSave(page).click({ force: true });
  await expect(autoSave(page)).toHaveAttribute("aria-checked", "false");
  await expect(status(page).locator(".file-name")).toHaveAttribute("title", /Ctrl\+S downloads a copy/);
});

test("a change made in another tab is picked up on coming back to this one", async ({ kept: page, context }) => {
  await openFile(page, "Fare.scenery", fare());
  await kept(page);

  const other = await context.newPage();
  const errors: string[] = [];
  watchErrors(other, errors);
  await start(other);
  await reopen(other).click();
  await expect(other.locator(".timeline .card")).toHaveCount(12);
  await addScene(other, "EXT. PIER - DAWN");
  await kept(other);

  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".timeline .card")).toHaveCount(13);
  await expect(page.locator(".banner")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe("changed in another tab while you have changes here too", () => {
  test("asks; Keep mine keeps yours", async ({ kept: page }) => {
    await openFile(page, "Fare.scenery", fare());
    await kept(page);
    await otherTab(page, { title: "Their title" });
    await addScene(page, "EXT. PIER - DAWN");

    const banner = page.locator(".banner");
    await expect(banner).toContainText("The Last Fare was changed in another tab since it was last saved here.");
    await expect(status(page)).toHaveAttribute("data-kept", "stopped");
    await banner.getByRole("button", { name: "Keep mine" }).click();
    await kept(page);
    expect((await stored(page))[0].board).toMatchObject({ title: "The Last Fare", timeline: expect.any(Array) });
    expect((await stored(page))[0].board.timeline).toHaveLength(16);
  });

  test("Load the other tab's version replaces the board; Ctrl+Z brings yours back", async ({ kept: page }) => {
    await openFile(page, "Fare.scenery", fare());
    await kept(page);
    await otherTab(page, { title: "Their title" });
    await addScene(page, "EXT. PIER - DAWN");

    await page.locator(".banner").getByRole("button", { name: "Load the other tab's version" }).click();
    await expect(title(page)).toHaveText("Their title");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await kept(page);
    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(13);
    await kept(page);
  });
});

test("removed in another tab while open: says so; Download a copy or Keep it in this browser rescues it", async ({ kept: page }) => {
  await newBoard(page, "Heist");
  await otherTab(page, "remove");
  await addScene(page, "INT. BANK - DAY");
  const banner = page.locator(".banner");
  await expect(banner).toContainText("Heist has been removed from this browser (in another tab), so changes can't be kept.");
  const download = page.waitForEvent("download");
  await banner.getByRole("button", { name: "Download a copy" }).click();
  expect(JSON.parse(await readFile(await (await download).path(), "utf8")).timeline).toHaveLength(1);
  await banner.getByRole("button", { name: "Keep it in this browser" }).click();
  await expect(banner).toHaveCount(0);
  await kept(page);
  expect(await stored(page)).toEqual([{ title: "Heist", board: expect.objectContaining({ timeline: [expect.anything()] }) }]);
});

test("when the browser's storage is full: saving waits, and Try again carries on", async ({ kept: page }) => {
  await newBoard(page, "Heist");
  await page.evaluate(() => {
    const w = window as unknown as { __full: boolean };
    w.__full = true;
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<typeof transaction>) {
      if (w.__full && args[1] === "readwrite") throw new DOMException("Quota exceeded (test)", "QuotaExceededError");
      return transaction.apply(this, args);
    } as typeof transaction;
  });
  await addScene(page, "INT. BANK - DAY");
  const banner = page.locator(".banner");
  await expect(banner).toContainText("Couldn't keep Heist: this browser's storage for Scenery is full.");
  await expect(status(page)).toHaveAttribute("data-kept", "stopped");

  await page.evaluate(() => ((window as unknown as { __full: boolean }).__full = false));
  await banner.getByRole("button", { name: "Try again" }).click();
  await kept(page);
  expect((await stored(page))[0].board.timeline).toHaveLength(1);
});
