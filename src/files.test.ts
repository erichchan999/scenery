import { effect } from "@preact/signals";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { board, camera, change, opened, timelineZoom, undo } from "./store";
import {
  SAVE_DELAY,
  allowSaving,
  changedSinceSave,
  checkOutside,
  closeBoard,
  exportToHandle,
  fileName,
  hasUnsavedChanges,
  idle,
  keepMine,
  keepMineHere,
  keepState,
  loadFileVersion,
  loadOtherTabVersion,
  newBoard,
  keptBoards,
  notice,
  openCopy,
  openFromList,
  openHandle,
  problem,
  lastOpened,
  retrySave,
  save,
  saveAsHandle,
  saveState,
  screen,
  setAutoSave,
  startUp,
} from "./files";
import { DEFAULT_VIEW, parseBoardFile, serialize } from "./fileFormat";
import { listKept, readKept, removeKept, writeKept } from "./browserBoards";
import { question, titleEditing } from "./dialogs";
import { updateCard } from "./ops";
import { sampleBoard } from "./sample";

/** The browser's storage (IndexedDB), in memory. `fail` makes every use of it fail; `failWrites` only changes to it. */
const db = vi.hoisted(() => ({ map: new Map<string, unknown>(), fail: null as Error | null, failWrites: null as Error | null }));
vi.mock("./idb", () => {
  const check = () => {
    if (db.fail) throw db.fail;
  };
  const checkWrite = () => {
    check();
    if (db.failWrites) throw db.failWrites;
  };
  // Stored values are copies, as in IndexedDB (file handles stay the same object here).
  const copy = <T,>(v: T): T => (v && typeof v === "object" ? { ...v } : v);
  return {
    kvGetStrict: async (k: string) => (check(), copy(db.map.get(k))),
    kvSetStrict: async (k: string, v: unknown) => (checkWrite(), void db.map.set(k, copy(v))),
    kvDeleteStrict: async (k: string) => (checkWrite(), void db.map.delete(k)),
    kvUpdate: async (k: string, fn: (old: unknown) => unknown) => {
      checkWrite();
      const v = fn(copy(db.map.get(k)));
      if (v instanceof Error) throw v;
      db.map.set(k, copy(v));
      return copy(v);
    },
    kvList: async (prefix: string) => (check(), [...db.map].filter(([k]) => k.startsWith(prefix)).map(([, v]) => copy(v))),
    kvGet: async (k: string) => copy(db.map.get(k)),
    kvSet: async (k: string, v: unknown) => void db.map.set(k, copy(v)),
  };
});

/** Stands in for whoever's asked before something's lost: they say `yes`, or not. `asked`: what they've been asked in this test. */
const you = { yes: true, asked: [] as string[] };
effect(() => {
  const q = question.value;
  if (!q) return;
  you.asked.push(q.title);
  q.answer(you.yes);
});

/** Stands in for a file on disk. */
class FakeFile {
  kind = "file" as const;
  modified = 1000;
  writes = 0;
  failNext: DOMException | null = null;
  /** While set, writes wait for it before they finish: a slow disk. */
  slow: Promise<void> | null = null;
  gone = false;
  permission: PermissionState = "granted";
  grantOnRequest = true;
  constructor(
    public name: string,
    public content = "",
  ) {}
  async getFile() {
    if (this.gone) throw new DOMException("gone", "NotFoundError");
    const { content, modified } = this;
    return { lastModified: modified, text: async () => content } as unknown as File;
  }
  async createWritable() {
    if (this.gone) throw new DOMException("gone", "NotFoundError");
    if (this.permission !== "granted") throw new DOMException("not allowed", "NotAllowedError");
    const fail = this.failNext;
    this.failNext = null;
    if (fail) throw fail;
    let buffer = "";
    return {
      write: async (t: string) => void (buffer += t),
      close: async () => {
        await this.slow;
        this.content = buffer;
        this.modified += 10;
        this.writes++;
      },
      abort: async () => {},
    } as unknown as FileSystemWritableFileStream;
  }
  async queryPermission() {
    return this.permission;
  }
  async requestPermission() {
    if (this.grantOnRequest) this.permission = "granted";
    return this.permission;
  }
  async isSameEntry(other: unknown) {
    return other === this;
  }
  /** Another program writes the file. */
  outside(text: string) {
    this.content = text;
    this.modified += 7;
  }
  get board() {
    return parseBoardFile(this.content).board;
  }
}
const file = (name: string, content = "") => new FakeFile(name, content) as FakeFile & FileSystemFileHandle;
const sampleFile = (name = "Fare.scenery") =>
  file(name, serialize(sampleBoard(), { split: 0.5, pan: { x: 10, y: 20 }, zoom: 0.8, timelineZoom: 0.6, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" }));
const theirs = (title = "Theirs") =>
  serialize({ ...sampleBoard(), title }, { split: 0.5, pan: { x: 0, y: 0 }, zoom: 1, timelineZoom: 1, tab: "cards", groups: [["cards", "script"]], sideSplit: 0.5, scriptZoom: 1, draft: "d1" });

const write = (text: string) => change((b) => updateCard(b, "c1", { text }));
const retitle = (title: string) => change((b) => ({ ...b, title }));
async function waitForAutosave() {
  await vi.advanceTimersByTimeAsync(SAVE_DELAY);
  await idle();
}

/** The open board's record in the browser. */
const keptNow = async () => (await readKept(lastOpened.value!))!;

/** Another tab changes the open board's record. */
async function otherTab(title: string) {
  const k = await keptNow();
  await writeKept({ ...k, title, text: serialize({ ...parseBoardFile(k.text).board, title }, DEFAULT_VIEW) }, k.modified);
}

/** Open the board at the top of the start screen's list, as a click on it would. */
const reopen = () => openFromList(keptBoards.value[0]);

/** Close the board and load the page again: the start screen, with that board at the top of the list. */
async function reload() {
  await closeBoard();
  await startUp();
}

beforeEach(async () => {
  vi.useFakeTimers();
  db.fail = null;
  db.failWrites = null;
  you.yes = true;
  await closeBoard();
  you.asked = [];
  db.map.clear();
  lastOpened.value = null;
  notice.value = null;
  setAutoSave(true);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("new board", () => {
  it("starts Untitled, kept in the browser, with no file yet, its title not being retyped", async () => {
    await newBoard();
    expect(screen.value).toBe("board");
    expect(board.value).toMatchObject({ title: "Untitled", cards: {}, timeline: [], scratch: {}, people: {}, deleted: [] });
    expect(board.value.drafts).toMatchObject([{ id: "d1", name: "Draft 1", script: [{ type: "scene", text: "" }], comments: [] }]);
    expect(titleEditing.value).toBe(false);
    expect(fileName.value).toBeNull();
    expect(saveState.value).toBe("saved"); // nothing in it to save yet
    expect(await listKept()).toMatchObject([{ title: "Untitled", hasFile: false }]);
  });

  it("the next one is Untitled 2", async () => {
    await newBoard();
    await newBoard();
    expect(board.value.title).toBe("Untitled 2");
  });

  it("changes are kept in the browser a moment later, and wait for a file", async () => {
    await newBoard();
    retitle("Heist");
    expect(keepState.value).toBe("pending");
    expect(hasUnsavedChanges()).toBe(true);
    await waitForAutosave();
    expect(keepState.value).toBe("kept");
    expect(hasUnsavedChanges()).toBe(false);
    expect(saveState.value).toBe("pending"); // the dot: not in a file yet
    expect(parseBoardFile((await keptNow()).text).board.title).toBe("Heist");
  });

  it("the first save to a file (Ctrl+S) makes that the board's file", async () => {
    await newBoard();
    retitle("Heist");
    const f = file("Heist.scenery");
    await saveAsHandle(f);
    expect(f.board.title).toBe("Heist");
    expect(fileName.value).toBe("Heist.scenery");
    expect(saveState.value).toBe("saved");
    expect(await listKept()).toMatchObject([{ name: "Heist.scenery", hasFile: true, inFile: true }]);
    retitle("Heist II");
    await waitForAutosave();
    expect(f.board.title).toBe("Heist II");
  });
});

describe("open", () => {
  it("loads the board and its view, without writing", async () => {
    const f = sampleFile();
    expect(await openHandle(f)).toBe(true);
    expect(board.value).toEqual(sampleBoard());
    expect(camera.value).toEqual({ pan: { x: 10, y: 20 }, zoom: 0.8 });
    expect(timelineZoom.value).toBe(0.6);
    await waitForAutosave();
    expect(f.writes).toBe(0);
    expect(fileName.value).toBe("Fare.scenery");
  });

  it("refuses a file that isn't a board, keeping the current one", async () => {
    await openHandle(sampleFile());
    const before = board.value;
    expect(await openHandle(file("notes.json", '{"hello": 1}'))).toBe(false);
    expect(board.value).toBe(before);
    expect(notice.value).toMatch(/Couldn't open notes\.json/);
  });

  it("treats an empty file as an empty board", async () => {
    await openHandle(file("Blank.scenery", ""));
    expect(board.value.title).toBe("Blank");
  });

  it("asks for permission to save; if refused, saving to the file waits for it", async () => {
    const f = sampleFile();
    f.permission = "prompt";
    f.grantOnRequest = false;
    await openHandle(f);
    expect(problem.value).toMatchObject({ place: "file", kind: "permission" });
    write("Changed");
    await waitForAutosave();
    expect(f.writes).toBe(0);
    expect(hasUnsavedChanges()).toBe(false); // kept in the browser meanwhile
    f.grantOnRequest = true;
    await allowSaving();
    expect(f.board.cards.c1.text).toBe("Changed");
    expect(problem.value).toBeNull();
  });

  it("a file already in the list opens that board", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Kept here");
    await waitForAutosave();
    await closeBoard();
    await openHandle(f);
    expect(await listKept()).toHaveLength(1);
    expect(board.value.cards.c1.text).toBe("Kept here");
    expect(saveState.value).toBe("pending");
  });
});

describe("opening a board kept here", () => {
  it("opens the board kept here, as it was left", async () => {
    await newBoard();
    retitle("Heist");
    camera.value = { pan: { x: 5, y: 6 }, zoom: 1.5 };
    timelineZoom.value = 0.7;
    await waitForAutosave();
    await reload();
    expect(screen.value).toBe("start");
    expect(keptBoards.value[0]).toMatchObject({ id: lastOpened.value, title: "Heist" });
    await reopen();
    expect(board.value.title).toBe("Heist");
    expect(camera.value).toEqual({ pan: { x: 5, y: 6 }, zoom: 1.5 });
    expect(timelineZoom.value).toBe(0.7);
    expect(titleEditing.value).toBe(false);
  });

  it("a board with a file: changes not saved to it yet are still waiting for it", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Kept");
    await waitForAutosave();
    await reload();
    expect(keptBoards.value[0]).toMatchObject({ id: lastOpened.value, name: "Fare.scenery" });
    await reopen();
    expect(board.value.cards.c1.text).toBe("Kept");
    expect(saveState.value).toBe("pending");
    expect(f.writes).toBe(0);
    await save(true); // Ctrl+S
    expect(f.board.cards.c1.text).toBe("Kept");
    expect(saveState.value).toBe("saved");
  });

  it("takes the file's version if it changed outside and nothing here was waiting for it", async () => {
    const f = sampleFile();
    await openHandle(f);
    await reload();
    f.outside(theirs());
    await reopen();
    expect(board.value.title).toBe("Theirs");
    expect(problem.value).toBeNull();
  });

  it("asks if both the file and the board here changed", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Mine");
    await waitForAutosave();
    await reload();
    f.outside(theirs());
    await reopen();
    expect(board.value.cards.c1.text).toBe("Mine");
    expect(problem.value).toMatchObject({ place: "file", kind: "conflict" });
  });

  it("if permission to edit the file is refused, the board still opens, and saving to the file waits", async () => {
    const f = sampleFile();
    await openHandle(f);
    await reload();
    f.permission = "prompt";
    f.grantOnRequest = false;
    await reopen();
    expect(screen.value).toBe("board");
    expect(problem.value).toMatchObject({ place: "file", kind: "permission" });
  });

  it("the start screen lists every board kept here in one list, the last one opened first", async () => {
    await newBoard();
    await waitForAutosave();
    await reload();
    await newBoard();
    await waitForAutosave();
    await reload();
    expect(keptBoards.value.map((b) => b.title)).toEqual(["Untitled 2", "Untitled"]);
    await openFromList(keptBoards.value[1]);
    await reload();
    expect(keptBoards.value.map((b) => b.title)).toEqual(["Untitled", "Untitled 2"]);
    expect(keptBoards.value[0]).toMatchObject({ id: lastOpened.value, title: "Untitled" });

    // With the last one opened removed, none is picked out: the rest by when they changed.
    await removeKept(lastOpened.value!);
    await reload();
    expect(keptBoards.value.map((b) => b.title)).toEqual(["Untitled 2"]);
    expect(lastOpened.value).toBeNull();
  });

  it("a board removed meanwhile: says so", async () => {
    await newBoard();
    const id = lastOpened.value!;
    await reload();
    await removeKept(id);
    await openFromList(keptBoards.value[0]);
    expect(screen.value).toBe("start");
    expect(notice.value).toMatch(/no longer kept in this browser/);
    expect(lastOpened.value).toBeNull();
  });
});

describe("closing the board", () => {
  const slow: (() => void)[] = [];
  /** Make the file's writes wait until the returned `finish` (or `fail`) is called. */
  function slowDisk(f: FakeFile) {
    let finish!: () => void;
    let fail!: (e: Error) => void;
    f.slow = new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    f.slow.catch(() => {});
    const done = (end: () => void) => {
      f.slow = null;
      end();
    };
    slow.push(() => done(finish));
    return { finish: () => done(finish), fail: (e: Error) => done(() => fail(e)) };
  }
  // A test that fails mid-write mustn't leave the next one waiting on it.
  afterEach(() => slow.splice(0).forEach((release) => release()));

  /** Every screen shown from now on. */
  function screensShown() {
    const shown: string[] = [];
    onTestFinished(screen.subscribe((s) => shown.push(s)));
    return shown;
  }

  it("goes back to the start screen at once, and the file is written behind it", async () => {
    const f = sampleFile();
    await openHandle(f);
    const disk = slowDisk(f);
    write("On the way out");
    retitle("Heist"); // not kept yet: the list shows it all the same
    const closing = closeBoard();
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.value).toBe("start");
    expect(keptBoards.value[0]).toMatchObject({ id: lastOpened.value, title: "Heist", name: "Fare.scenery" });
    expect(f.board.cards.c1.text).not.toBe("On the way out");

    disk.finish();
    await closing;
    expect(f.board.cards.c1.text).toBe("On the way out");
    expect(keptBoards.value[0]).toMatchObject({ id: lastOpened.value, inFile: true });
    await reopen();
    expect(board.value.cards.c1.text).toBe("On the way out");
    expect(saveState.value).toBe("saved");
    expect(problem.value).toBeNull();
  });

  it("a second click while it's closing does nothing more", async () => {
    const f = sampleFile();
    await openHandle(f);
    const disk = slowDisk(f);
    write("Once");
    const first = closeBoard();
    const second = closeBoard();
    await vi.advanceTimersByTimeAsync(0);
    await second;
    disk.finish();
    await first;
    expect(screen.value).toBe("start");
    expect(f.writes).toBe(1);
  });

  it("reopening the board while it's still being written opens it with everything", async () => {
    const f = sampleFile();
    await openHandle(f);
    const disk = slowDisk(f);
    write("Not lost");
    const closing = closeBoard();
    await vi.advanceTimersByTimeAsync(0);
    const opening = reopen();
    await vi.advanceTimersByTimeAsync(0);
    disk.finish();
    await Promise.all([closing, opening]);
    expect(screen.value).toBe("board");
    expect(board.value.cards.c1.text).toBe("Not lost");
    expect(fileName.value).toBe("Fare.scenery");
    expect(problem.value).toBeNull();
    await idle();
    expect(saveState.value).toBe("saved");
  });

  it("with a problem showing, it stays on the board while leaving asks; you'd rather stay, so it does", async () => {
    await newBoard();
    db.failWrites = new DOMException("full", "QuotaExceededError");
    retitle("Heist");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "error" });
    notice.value = "A passing message";
    you.yes = false;
    const shown = screensShown();
    await closeBoard();
    expect(you.asked).toEqual(["Leave without your latest changes?"]);
    expect(shown).not.toContain("start");
    expect(screen.value).toBe("board");
    expect(board.value.title).toBe("Heist");
    expect(notice.value).toBe("A passing message"); // staying changes nothing

    you.yes = true;
    await closeBoard();
    expect(screen.value).toBe("start");
    expect(notice.value).toBeNull(); // the board's message went with it
  });

  it("the start screen's buttons wait for the board being closed: stay with it, and they do nothing", async () => {
    setAutoSave(false);
    await newBoard();
    retitle("Other");
    await waitForAutosave();
    await reload();
    const f = sampleFile();
    await openHandle(f);
    setAutoSave(true);
    const disk = slowDisk(f);
    write("Unsaved");
    const closing = closeBoard();
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.value).toBe("start");

    // The file can't be written after all, and nor can the browser keep it.
    db.failWrites = new DOMException("full", "QuotaExceededError");
    const other = keptBoards.value.find((b) => b.title === "Other")!;
    const opening = openFromList(other);
    you.yes = false;
    disk.fail(new DOMException("disk full", "QuotaExceededError"));
    await Promise.all([closing, opening]);
    expect(you.asked).toHaveLength(1);
    expect(screen.value).toBe("board");
    expect(board.value.cards.c1.text).toBe("Unsaved");
  });
});

describe("a second click on a project in the list", () => {
  it("while the browser's still asking about its file doesn't open it over again", async () => {
    const f = sampleFile();
    await openHandle(f);
    await reload();
    let answer!: () => void;
    const answered = new Promise<void>((done) => (answer = done));
    f.queryPermission = async () => {
      await answered;
      return "granted";
    };
    const before = opened.value;
    const clicks = [reopen(), reopen()];
    await vi.advanceTimersByTimeAsync(0);
    answer();
    await Promise.all(clicks);
    expect(opened.value).toBe(before + 1);
  });
});

describe("autosave to the file", () => {
  it("writes a moment after the last change, once for a burst of changes", async () => {
    const f = sampleFile();
    await openHandle(f);
    write("A");
    write("AB");
    expect(saveState.value).toBe("pending");
    expect(hasUnsavedChanges()).toBe(true);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100);
    write("ABC");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100);
    expect(f.writes).toBe(0);
    await waitForAutosave();
    expect(f.writes).toBe(1);
    expect(f.board.cards.c1.text).toBe("ABC");
    expect(saveState.value).toBe("saved");
    expect(hasUnsavedChanges()).toBe(false);
    expect(parseBoardFile((await keptNow()).text).board.cards.c1.text).toBe("ABC");
  });

  it("saves the view too, but panning alone isn't worth a warning on close", async () => {
    const f = sampleFile();
    await openHandle(f);
    camera.value = { pan: { x: 99, y: 98 }, zoom: 0.8 };
    timelineZoom.value = 1.25;
    expect(hasUnsavedChanges()).toBe(false);
    await waitForAutosave();
    expect(parseBoardFile(f.content).view.pan).toEqual({ x: 99, y: 98 });
    expect(parseBoardFile(f.content).view.timelineZoom).toBe(1.25);
  });

  it("Ctrl+S writes straight away", async () => {
    const f = sampleFile();
    await openHandle(f);
    write("Now");
    await save(true);
    expect(f.board.cards.c1.text).toBe("Now");
  });

  it("with Auto save off, changes are kept here but wait for Ctrl+S; turning it on saves them", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Later");
    await waitForAutosave();
    expect(f.writes).toBe(0);
    expect(saveState.value).toBe("pending");
    expect(changedSinceSave.value).toBe(true);
    expect(hasUnsavedChanges()).toBe(false);
    setAutoSave(true);
    await waitForAutosave();
    expect(f.board.cards.c1.text).toBe("Later");
    expect(changedSinceSave.value).toBe(false);
  });

  it("Revert to saved goes back to the file's version; Ctrl+Z undoes that", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Draft");
    await waitForAutosave();
    await loadFileVersion();
    expect(board.value.cards.c1.text).toBe(sampleBoard().cards.c1.text);
    expect(saveState.value).toBe("saved");
    await waitForAutosave();
    expect(parseBoardFile((await keptNow()).text).board).toEqual(sampleBoard());
    undo();
    expect(board.value.cards.c1.text).toBe("Draft");
  });
});

describe("file changed outside", () => {
  it("with changes here: stops and asks instead of overwriting", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(theirs());
    write("Mine");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "file", kind: "conflict" });
    expect(saveState.value).toBe("stopped");
    expect(f.content).toBe(theirs());
    expect(hasUnsavedChanges()).toBe(false); // kept in the browser meanwhile
  });

  it("Keep mine overwrites the file", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(theirs());
    write("Mine");
    await waitForAutosave();
    await keepMine();
    expect(f.board.cards.c1.text).toBe("Mine");
    expect(f.board.title).toBe("The Last Fare");
    expect(problem.value).toBeNull();
  });

  it("Load the file's version replaces the board; Ctrl+Z brings mine back", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(theirs());
    write("Mine");
    await waitForAutosave();
    await loadFileVersion();
    expect(board.value.title).toBe("Theirs");
    expect(board.value.cards.c1.text).not.toBe("Mine");
    expect(problem.value).toBeNull();
    await waitForAutosave();
    expect(f.writes).toBe(0); // nothing new to write
    undo();
    expect(board.value.cards.c1.text).toBe("Mine");
    await waitForAutosave();
    expect(f.board.cards.c1.text).toBe("Mine");
  });

  it("with nothing unsaved here: takes the file's version quietly", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(theirs("Other program"));
    await checkOutside();
    expect(board.value.title).toBe("Other program");
    expect(problem.value).toBeNull();
  });

  it("an unreadable outside version stops saving to it", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside("garbage");
    await checkOutside();
    expect(problem.value).toMatchObject({ place: "file", kind: "unreadable" });
    await keepMine();
    expect(f.board.title).toBe("The Last Fare");
  });
});

describe("changed in another tab", () => {
  it("with nothing unkept here: takes the other tab's version", async () => {
    await newBoard();
    await otherTab("Theirs");
    await checkOutside();
    expect(board.value.title).toBe("Theirs");
    expect(problem.value).toBeNull();
  });

  it("with changes here: stops and asks; Load the other tab's version, and Ctrl+Z brings mine back", async () => {
    await newBoard();
    await otherTab("Theirs");
    retitle("Mine");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "conflict" });
    expect(keepState.value).toBe("stopped");
    expect((await keptNow()).title).toBe("Theirs");
    await loadOtherTabVersion();
    expect(board.value.title).toBe("Theirs");
    expect(problem.value).toBeNull();
    undo();
    expect(board.value.title).toBe("Mine");
    await waitForAutosave();
    expect((await keptNow()).title).toBe("Mine");
  });

  it("Keep mine keeps this tab's version", async () => {
    await newBoard();
    await otherTab("Theirs");
    retitle("Mine");
    await waitForAutosave();
    await keepMineHere();
    expect(problem.value).toBeNull();
    expect((await keptNow()).title).toBe("Mine");
  });

  it("the other tab saved it to a file: this tab carries on with that file", async () => {
    await newBoard();
    const f = file("Heist.scenery", serialize({ ...board.value, title: "Heist" }, DEFAULT_VIEW));
    const k = await keptNow();
    await writeKept({ ...k, title: "Heist", text: f.content, file: f, fileModified: f.modified, inFile: true }, k.modified);
    await checkOutside();
    expect(fileName.value).toBe("Heist.scenery");
    retitle("Heist II");
    await waitForAutosave();
    expect(f.board.title).toBe("Heist II");
  });

  it("removed in another tab: Keep it in this browser puts it back", async () => {
    await newBoard();
    await removeKept(lastOpened.value!);
    retitle("Still here");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "missing" });
    await keepMineHere();
    expect(problem.value).toBeNull();
    expect((await keptNow()).title).toBe("Still here");
  });
});

describe("when writing fails", () => {
  it("a moved or deleted file", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.gone = true;
    write("X");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "file", kind: "missing" });
    expect(hasUnsavedChanges()).toBe(false); // kept in the browser
  });

  it("any other error: Try again", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.failNext = new DOMException("disk full", "QuotaExceededError");
    write("X");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "file", kind: "error" });
    expect(problem.value?.message).toMatch(/disk full/);
    await retrySave();
    expect(f.board.cards.c1.text).toBe("X");
    expect(saveState.value).toBe("saved");
  });

  it("the browser can't keep changes: says so, and leaving asks first", async () => {
    await newBoard();
    db.fail = new DOMException("full", "QuotaExceededError");
    retitle("Heist");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "error" });
    expect(problem.value?.message).toMatch(/storage for .* is full/);
    expect(hasUnsavedChanges()).toBe(true);
    you.yes = false;
    await newBoard();
    expect(you.asked).toHaveLength(1);
    expect(board.value.title).toBe("Heist");
    db.fail = null;
    await retrySave();
    expect(problem.value).toBeNull();
    expect(hasUnsavedChanges()).toBe(false);
  });
});

describe("when the browser can't keep changes but the board has a file", () => {
  it("Auto save carries on saving to the file, so leaving doesn't ask", async () => {
    const f = sampleFile();
    await openHandle(f);
    db.fail = new DOMException("full", "QuotaExceededError");
    write("Still saved");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "error" });
    expect(f.board.cards.c1.text).toBe("Still saved");
    expect(saveState.value).toBe("saved");
    expect(hasUnsavedChanges()).toBe(false);
  });

  it("the board removed here meanwhile: a save to the file that was waiting still happens", async () => {
    const f = sampleFile();
    await openHandle(f);
    write("Edited");
    await removeKept(lastOpened.value!);
    await checkOutside(); // coming back to the page finds it gone
    expect(problem.value).toMatchObject({ place: "browser", kind: "missing" });
    await waitForAutosave();
    expect(f.board.cards.c1.text).toBe("Edited");
  });

  it("a clash with another tab holds the file too, until you choose", async () => {
    const f = sampleFile();
    await openHandle(f);
    await otherTab("Theirs");
    write("Mine");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ place: "browser", kind: "conflict" });
    expect(f.writes).toBe(0);
    expect(saveState.value).toBe("stopped");
    await keepMineHere();
    await waitForAutosave();
    expect(f.board.cards.c1.text).toBe("Mine");
  });
});

describe("Save As", () => {
  it("writes a copy and carries on in the copy; the original stays as it was", async () => {
    const original = sampleFile("Fare.scenery");
    await openHandle(original);
    write("Draft 1");
    await save(true);
    const copy = file("Fare draft2.scenery");
    await saveAsHandle(copy);
    expect(fileName.value).toBe("Fare draft2.scenery");
    expect(copy.board.cards.c1.text).toBe("Draft 1");
    write("Draft 2");
    await waitForAutosave();
    expect(copy.board.cards.c1.text).toBe("Draft 2");
    expect(original.board.cards.c1.text).toBe("Draft 1");
    expect(await listKept()).toMatchObject([{ name: "Fare draft2.scenery" }]);
  });
});

describe("exporting", () => {
  /** A file that's there already, chosen in the Save dialog to be written over: Chrome has emptied it by then. */
  const chosen = (f: FakeFile & FileSystemFileHandle) => {
    f.outside("");
    return f;
  };

  it("writes a file of its own; the board carries on in the one it has", async () => {
    const f = sampleFile();
    await openHandle(f);
    const out = file("Fare - Draft 1.scenery");
    await exportToHandle(out, "a draft");
    expect(out.content).toBe("a draft");
    expect(notice.value).toBeNull();
    expect(fileName.value).toBe("Fare.scenery");
    write("Rewritten");
    await waitForAutosave();
    expect(f.board.cards.c1.text).toBe("Rewritten");
    expect(out.content).toBe("a draft");
  });

  it("never goes over the board's own file: that has again what it had, what isn't saved to it yet still isn't, and it says so", async () => {
    setAutoSave(false);
    const f = sampleFile();
    await openHandle(f);
    write("Not saved yet");
    await exportToHandle(chosen(f), "a draft");
    expect(f.board).toEqual(sampleBoard());
    expect(notice.value).toBe("Fare.scenery is this project's own file, so nothing was exported over it. Export it again under another name.");
    expect(problem.value).toBeNull();
    expect(board.value.cards.c1.text).toBe("Not saved yet");
    expect(changedSinceSave.value).toBe(true);
    await checkOutside(); // nothing's wrong with the file
    expect(problem.value).toBeNull();
    await save(true);
    expect(f.board.cards.c1.text).toBe("Not saved yet");
  });

  it("over another board's file takes it from that board, which is then only kept here", async () => {
    const f = sampleFile("Heist.scenery");
    await openHandle(f);
    const first = lastOpened.value!;
    await newBoard();
    await exportToHandle(chosen(f), "a draft");
    expect(f.content).toBe("a draft");
    expect((await listKept()).find((b) => b.id === first)).toMatchObject({ hasFile: false, inFile: false, name: "The Last Fare" });
  });

  it("that can't be written says so", async () => {
    await openHandle(sampleFile());
    const out = file("Fare.fdx");
    out.failNext = new DOMException("Disk full", "QuotaExceededError");
    await exportToHandle(out, "a draft");
    expect(notice.value).toBe("Couldn't export to Fare.fdx. Disk full");
    expect(problem.value).toBeNull();
  });
});

describe("one file, one board", () => {
  it("Save As over another board's file takes it from that board, which is then only kept here", async () => {
    const f = sampleFile("Heist.scenery");
    await openHandle(f);
    const first = lastOpened.value!;
    await newBoard();
    retitle("Other");
    await saveAsHandle(f);
    expect(f.board.title).toBe("Other");
    const boards = await listKept();
    expect(boards.find((b) => b.id === first)).toMatchObject({ hasFile: false, inFile: false, name: "The Last Fare" });
    expect(boards.find((b) => b.id !== first)).toMatchObject({ hasFile: true, name: "Heist.scenery" });
  });

  it("a file whose board here can't be read any more opens from the file", async () => {
    const f = sampleFile();
    await openHandle(f);
    const k = await keptNow();
    await closeBoard();
    db.map.set(`board:${k.id}`, { ...k, text: "garbage" });
    expect(await openHandle(f)).toBe(true);
    expect(board.value).toEqual(sampleBoard());
    expect(await listKept()).toHaveLength(1);
  });
});

describe("where the browser can't write into files", () => {
  const fareFile = (text = serialize(sampleBoard(), DEFAULT_VIEW)) => new File([text], "Fare.scenery", { type: "application/json" });

  it("Open project keeps a copy of the file, and only one however often it's opened", async () => {
    await openCopy(fareFile());
    expect(board.value).toEqual(sampleBoard());
    expect(saveState.value).toBe("saved");
    await openCopy(fareFile());
    expect(await listKept()).toHaveLength(1);
  });

  it("an edited copy is a different board from the file", async () => {
    await openCopy(fareFile());
    write("Edited");
    await waitForAutosave();
    expect(saveState.value).toBe("pending"); // not in a file
    await openCopy(fareFile());
    expect(board.value.cards.c1.text).toBe(sampleBoard().cards.c1.text);
    expect(await listKept()).toHaveLength(2);
  });

  it("refuses a file that isn't a board", async () => {
    await openCopy(new File(['{"hello": 1}'], "notes.json"));
    expect(screen.value).toBe("start");
    expect(notice.value).toMatch(/Couldn't open notes\.json/);
  });
});
