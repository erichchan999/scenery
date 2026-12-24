// Stand-ins for Chrome's file dialogs, for tests. Real dialogs are native
// windows a test can't click, so these hand back files in the browser's
// private file system (OPFS) instead: real file handles, with real writes,
// timestamps and IndexedDB storage, just not on your disk.
//
// Each test steers them through `window.__files`:
//   save / open   file name the next Save / Open dialog "picks" (save
//                 defaults to the suggested name; open has no default)
//   cancel        the next dialog is cancelled
//   slowDialog    milliseconds a dialog is up before it's answered (this and
//                 the next two: or till it's set to less)
//   slowPick      milliseconds the next Save dialog, closed, takes to hand over
//                 the file chosen: empty by then, with the page in front again
//   permission    what Chrome would say about edit permission; starts at
//                 "prompt", as after reopening the page
//   grant         whether asking for permission gets a yes
//   failWrite     error name every write throws, e.g. "NotAllowedError"
//   slowWrite     milliseconds every write takes to finish, as on a slow disk
//   slowRead      milliseconds every read of a file takes
//   failKeep      error name the browser's storage (IndexedDB) refuses
//                 every change with, e.g. "QuotaExceededError"
//   requests, suggested   what the app asked for, to check
//
// WebKit and Firefox have no such dialogs, and the app works another way in
// them: projects are kept in the browser, files come in by the file chooser
// and go out as downloads. The same calls work there all the same, by that
// way: `writeFile` keeps a file for the chooser that `open` answers, and
// `readFile` gives what was downloaded, or the project open as the browser
// has it kept (`readExported`, a project downloaded). The rest of the
// controls are Chrome's only.

import { test as base, expect, type ConsoleMessage, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SERVED_PORT } from "../playwright.config";
import { DEFAULT_VIEW, serialize, type SavedView } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

export const SERVED = `http://localhost:${SERVED_PORT}/`;

export interface FileControls {
  save?: string;
  open?: string;
  cancel?: boolean;
  slowDialog?: number;
  slowPick?: number;
  permission: PermissionState;
  grant: boolean;
  failWrite?: string;
  slowWrite?: number;
  slowRead?: number;
  failKeep?: string;
  requests: number;
  suggested?: string;
}

/** Runs in the page before the app; see the notes above. */
export function install() {
  const w = window as unknown as { __files: FileControls } & Record<string, unknown>;
  w.__files = { permission: "prompt", grant: true, requests: 0 };
  const ctl = () => w.__files;
  const root = () => navigator.storage.getDirectory();
  const cancelled = () => {
    ctl().cancel = false;
    return new DOMException("The user aborted a request.", "AbortError");
  };
  const wait = async (slow: "slowDialog" | "slowPick" | "slowWrite" | "slowRead") => {
    const from = Date.now();
    while (Date.now() - from < (ctl()[slow] ?? 0)) await new Promise((r) => setTimeout(r, 10));
  };
  let up = false;
  /** A dialog, up for a while. As in Chrome, there's only ever one. */
  const dialog = async <T>(answer: () => Promise<T>): Promise<T> => {
    if (up) throw new DOMException("File picker already active.", "NotAllowedError");
    up = true;
    try {
      await wait("slowDialog");
      return await answer();
    } finally {
      up = false;
    }
  };

  w.showSaveFilePicker = (opts?: { suggestedName?: string }) =>
    dialog(async () => {
      ctl().suggested = opts?.suggestedName;
      if (ctl().cancel) throw cancelled();
      const name = ctl().save ?? opts?.suggestedName ?? "Untitled.scenery";
      ctl().save = undefined;
      const h = await (await root()).getFileHandle(name, { create: true });
      // Like the real dialog: the chosen file starts out empty, and the page has the focus back before the app has the file.
      const w = await createWritable.call(h);
      await w.close();
      window.dispatchEvent(new Event("focus"));
      await wait("slowPick");
      ctl().slowPick = undefined;
      return h;
    });
  w.showOpenFilePicker = () =>
    dialog(async () => {
      if (ctl().cancel || !ctl().open) throw cancelled();
      const name = ctl().open!;
      ctl().open = undefined;
      return [await (await root()).getFileHandle(name)];
    });

  const handle = FileSystemHandle.prototype as unknown as Record<string, unknown>;
  handle.queryPermission = async () => ctl().permission;
  handle.requestPermission = async () => {
    ctl().requests++;
    if (ctl().grant) ctl().permission = "granted";
    return ctl().permission;
  };
  const file = FileSystemFileHandle.prototype;
  const createWritable = file.createWritable;
  file.createWritable = function (this: FileSystemFileHandle, ...args) {
    const fail = ctl().failWrite;
    if (fail) return Promise.reject(new DOMException("Write refused (test)", fail));
    return createWritable.apply(this, args).then((w) => {
      const close = w.close;
      w.close = async function (this: FileSystemWritableFileStream) {
        await wait("slowWrite");
        return close.call(this);
      };
      return w;
    });
  };
  const { text, arrayBuffer } = Blob.prototype;
  Blob.prototype.text = async function (this: Blob) {
    await wait("slowRead");
    return text.call(this);
  };
  Blob.prototype.arrayBuffer = async function (this: Blob) {
    await wait("slowRead");
    return arrayBuffer.call(this);
  };
  const transaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<typeof transaction>) {
    const fail = ctl().failKeep;
    if (fail && args[1] === "readwrite") throw new DOMException("Storage refused (test)", fail);
    return transaction.apply(this, args);
  } as typeof transaction;
}

// ---------- Which browser it is ----------

export const browserOf = (page: Page) => page.context().browser()!.browserType().name() as "chromium" | "webkit" | "firefox";

/** Whether the app can save into files on disk here, as it can in Chrome. */
export const savesToFiles = (page: Page) => browserOf(page) === "chromium";

/** The rest of the test needs what a test can only have Chrome do: elsewhere, it's skipped. */
export const needsChrome = (page: Page, to: string) => base.skip(browserOf(page) !== "chromium", `Only Chrome can be made to ${to}.`);

/**
 * The test copies and pastes: it's skipped where it can't have back what's
 * copied. WebKit's test build for Windows drops the app's own kind of data,
 * and uses the real clipboard (yours, and that of every test running at
 * once). Firefox with no window keeps only text: enough for a test that says so.
 */
export const needsClipboard = (page: Page, { text = false } = {}) => {
  const browser = browserOf(page);
  base.skip(browser === "webkit" || (browser === "firefox" && !text), "What's copied can't be had back here.");
};

/** Errors in the page, as they come, but for the noise browsers make over nothing. */
export function errorsIn(page: Page, ignore: (m: ConsoleMessage) => boolean = () => false) {
  const errors: string[] = [];
  const noise = [
    "ResizeObserver loop", // something's laid out a frame later; the app ignores it too (main.tsx)
    "'allow-presentation' is an invalid sandbox flag", // WebKit, of the one it doesn't know for Spotify's player
  ];
  const add = (text: string) => void (noise.some((n) => text.includes(n)) || errors.push(text));
  page.on("pageerror", (e) => add(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !ignore(m)) add(m.text());
  });
  return errors;
}

/** Runs in the page before the app, in Firefox: an event a test makes for a paste has what it's given to paste, as in the others. */
function givePastesTheirData() {
  const Made = window.ClipboardEvent;
  window.ClipboardEvent = class extends Made {
    constructor(type: string, init?: ClipboardEventInit) {
      super(type, init);
      if (init?.clipboardData) Object.defineProperty(this, "clipboardData", { value: init.clipboardData });
    }
  };
}

// ---------- Files in WebKit and Firefox ----------

/** A page's files, where the app can't write any: those to choose from, and those downloaded. */
interface Elsewhere {
  files: Map<string, Buffer>;
  /** What the next file chooser is given. */
  open?: string;
  /** The last download's name. */
  suggested?: string;
  /** The project that was open when `open` was set, by its id. */
  before?: string;
}
const elsewhere = new WeakMap<Page, Elsewhere>();

/** Get a page ready, before the app's loaded in it: Chrome's file dialogs stood in for, or the file chooser answered and downloads kept. */
export async function prepare(page: Page) {
  if (savesToFiles(page)) return page.addInitScript(install);
  if (browserOf(page) === "firefox") await page.addInitScript(givePastesTheirData);
  const disk: Elsewhere = { files: new Map() };
  elsewhere.set(page, disk);
  page.on("filechooser", (chooser) => {
    const name = disk.open;
    disk.open = undefined;
    if (name) void chooser.setFiles({ name, mimeType: "application/octet-stream", buffer: disk.files.get(name)! });
  });
  page.on("download", async (d) => {
    disk.files.set(d.suggestedFilename(), readFileSync(await d.path()));
    disk.suggested = d.suggestedFilename();
  });
}

/** The project last opened, as the browser has it kept: its id, and what its file would say. */
const lastKept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ id: string; text: string } | undefined>((resolve, reject) => {
        const req = indexedDB.open("scene-cards");
        // Not there yet: left for the app to make.
        req.onupgradeneeded = () => req.transaction!.abort();
        req.onerror = () => (req.error?.name === "AbortError" ? resolve(undefined) : reject(req.error));
        req.onsuccess = () => {
          const kv = req.result.transaction("kv").objectStore("kv");
          const last = kv.get("last");
          last.onsuccess = () => {
            const kept = kv.get(`board:${(last.result as { kept?: string } | undefined)?.kept}`);
            kept.onsuccess = () => {
              req.result.close();
              resolve(kept.result);
            };
          };
        };
      }),
  );

// ---------- What a test does with files, in any browser ----------

/** Set some of the dialog controls. */
export async function controls(page: Page, patch: Partial<FileControls>) {
  const disk = elsewhere.get(page);
  if (disk) Object.assign(disk, { open: patch.open, before: (await lastKept(page))?.id });
  else await page.evaluate((p) => Object.assign((window as unknown as { __files: FileControls }).__files, p), patch);
}
export const getControls = async (page: Page): Promise<Partial<FileControls>> =>
  elsewhere.get(page) ?? page.evaluate(() => (window as unknown as { __files: FileControls }).__files);

/** The project in the file chosen (the last `open`) is the one open now. */
export async function expectOpened(page: Page, name: string) {
  const status = page.locator(".file-status");
  const disk = elsewhere.get(page);
  if (!disk) return expect(status).toHaveText(name);
  await expect.poll(async () => (await lastKept(page))?.id, `${name} is open`).not.toBe(disk.before);
  await expect(status).toHaveText("In this browser");
}

/** Write a file into the stand-in disk, as another program would. */
export async function writeFile(page: Page, name: string, text: string) {
  const disk = elsewhere.get(page);
  if (disk) return void disk.files.set(name, Buffer.from(text));
  await page.evaluate(
    async ({ name, text }) => {
      const h = await (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
      const before = (await h.getFile()).lastModified;
      // Make sure the timestamp moves on, as it would for a real outside edit.
      while (Date.now() <= before) await new Promise((r) => setTimeout(r, 2));
      const w = await h.createWritable();
      await w.write(text);
      await w.close();
    },
    { name, text },
  );
}

/** What a file says. (Where the app can't write files, a project's is what the browser keeps of the one open.) */
export async function readFile(page: Page, name: string): Promise<string> {
  const disk = elsewhere.get(page);
  if (disk) {
    const text = name.endsWith(".scenery") ? (await lastKept(page))?.text : disk.files.get(name)?.toString();
    if (text === undefined) throw new Error(`There's no ${name}.`);
    return text;
  }
  return page.evaluate(async (name) => {
    const h = await (await navigator.storage.getDirectory()).getFileHandle(name);
    return (await h.getFile()).text();
  }, name);
}

export const readBoard = async (page: Page, name: string) => JSON.parse(await readFile(page, name));

/** What a project file the app exported says: where it can't write files, one it downloaded. */
export async function readExported(page: Page, name: string): Promise<string> {
  const disk = elsewhere.get(page);
  if (!disk) return readFile(page, name);
  const file = disk.files.get(name);
  if (!file) throw new Error(`There's no ${name}.`);
  return file.toString();
}

export const SAMPLE_FILE = "The Last Fare.scenery";

/** How the sample board was left: the cards first, and showing (a new project has the script so). */
const SAMPLE_VIEW: SavedView = { ...DEFAULT_VIEW, tab: "cards", groups: [["cards", "script"]] };

/** Put the made-up sample board in a file and open it from the start screen, as you would with Open project…. */
export async function openSampleBoard(page: Page, name = SAMPLE_FILE) {
  await writeFile(page, name, serialize(sampleBoard(), SAMPLE_VIEW));
  await controls(page, { open: name });
  await page.getByRole("button", { name: "Open project…" }).click();
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expectOpened(page, name);
  await expect(page.locator(".file-status")).toHaveAttribute("data-state", "saved");
}

/** A fresh page: the app served over http with stand-in file dialogs, and the sample board open. */
export async function loadSample(page: Page, name = SAMPLE_FILE) {
  await prepare(page);
  await page.goto(SERVED);
  await openSampleBoard(page, name);
}

/** `served`: the start screen, served over http with stand-in file dialogs. Fails the test on any page error. */
export const test = base.extend<{ served: Page }>({
  served: async ({ page }, use) => {
    // The test server has no tab icon; Chrome logs asking for it as an error.
    const errors = errorsIn(page, (m) => m.location().url.endsWith("/favicon.ico"));
    await prepare(page);
    await page.goto(SERVED);
    await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
    await use(page);
    expect(errors, "no errors in the page").toEqual([]);
  },
});

export { expect };
