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
//   permission    what Chrome would say about edit permission; starts at
//                 "prompt", as after reopening the page
//   grant         whether asking for permission gets a yes
//   failWrite     error name every write throws, e.g. "NotAllowedError"
//   slowWrite     milliseconds every write takes to finish, as on a slow disk
//   slowRead      milliseconds every read of a file takes
//   failKeep      error name the browser's storage (IndexedDB) refuses
//                 every change with, e.g. "QuotaExceededError"
//   requests, suggested   what the app asked for, to check

import { test as base, expect, type Page } from "@playwright/test";
import { SERVED_PORT } from "../playwright.config";
import { DEFAULT_VIEW, serialize } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";

export const SERVED = `http://localhost:${SERVED_PORT}/`;

export interface FileControls {
  save?: string;
  open?: string;
  cancel?: boolean;
  slowDialog?: number;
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
  const wait = async (slow: "slowDialog" | "slowWrite" | "slowRead") => {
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
      // Like the real dialog: the chosen file starts out empty.
      const w = await createWritable.call(h);
      await w.close();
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

/** Set some of the dialog controls. */
export const controls = (page: Page, patch: Partial<FileControls>) =>
  page.evaluate((p) => Object.assign((window as unknown as { __files: FileControls }).__files, p), patch);
export const getControls = (page: Page) => page.evaluate(() => (window as unknown as { __files: FileControls }).__files);

/** Write a file into the stand-in disk, as another program would. */
export const writeFile = (page: Page, name: string, text: string) =>
  page.evaluate(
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

export const readFile = (page: Page, name: string) =>
  page.evaluate(async (name) => {
    const h = await (await navigator.storage.getDirectory()).getFileHandle(name);
    return (await h.getFile()).text();
  }, name);

export const readBoard = async (page: Page, name: string) => JSON.parse(await readFile(page, name));

export const SAMPLE_FILE = "The Last Fare.scenery";

/** Put the made-up sample board in a file and open it from the start screen, as you would with Open project…. */
export async function openSampleBoard(page: Page, name = SAMPLE_FILE) {
  await writeFile(page, name, serialize(sampleBoard(), DEFAULT_VIEW));
  await controls(page, { open: name });
  await page.getByRole("button", { name: "Open project…" }).click();
  await expect(page.locator(".timeline .card")).toHaveCount(12);
  await expect(page.locator(".file-status")).toHaveText(name);
  await expect(page.locator(".file-status")).toHaveAttribute("data-state", "saved");
}

/** A fresh page: the app served over http with stand-in file dialogs, and the sample board open. */
export async function loadSample(page: Page, name = SAMPLE_FILE) {
  await page.addInitScript(install);
  await page.goto(SERVED);
  await openSampleBoard(page, name);
}

/** `served`: the start screen, served over http with stand-in file dialogs. Fails the test on any page error. */
export const test = base.extend<{ served: Page }>({
  served: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      // The test server has no tab icon; Chrome logs asking for it as an error.
      if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) errors.push(m.text());
    });
    await page.addInitScript(install);
    await page.goto(SERVED);
    await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
    await use(page);
    expect(errors, "no errors in the page").toEqual([]);
  },
});

export { expect };
