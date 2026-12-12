import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { board, camera, change, undo } from "./store";
import {
  SAVE_DELAY,
  allowSaving,
  checkOutside,
  createIn,
  fileName,
  hasUnsavedChanges,
  idle,
  keepMine,
  loadFileVersion,
  notice,
  openHandle,
  problem,
  retrySave,
  save,
  saveAsHandle,
  saveState,
} from "./files";
import { parseBoardFile, serialize } from "./fileFormat";
import { updateCard } from "./ops";
import { sampleBoard } from "./sample";

/** Stands in for a file on disk. */
class FakeFile {
  kind = "file" as const;
  modified = 1000;
  writes = 0;
  failNext: DOMException | null = null;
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
  /** Another program (or tab) writes the file. */
  outside(text: string) {
    this.content = text;
    this.modified += 7;
  }
  get board() {
    return parseBoardFile(this.content).board;
  }
}
const file = (name: string, content = "") => new FakeFile(name, content) as FakeFile & FileSystemFileHandle;
const sampleFile = (name = "Fare.scenes.json") => file(name, serialize(sampleBoard(), { split: 0.5, pan: { x: 10, y: 20 }, zoom: 0.8 }));

const heading = (text: string) => change((b) => updateCard(b, "c1", { heading: text }));
async function waitForAutosave() {
  await vi.advanceTimersByTimeAsync(SAVE_DELAY);
  await idle();
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("new board", () => {
  it("writes an empty board titled after the file, and opens it", async () => {
    const f = file("Heist.scenes.json");
    await createIn(f);
    expect(f.board).toEqual({ title: "Heist", cards: {}, timeline: [], scratch: {} });
    expect(board.value.title).toBe("Heist");
    expect(fileName.value).toBe("Heist.scenes.json");
    expect(saveState.value).toBe("saved");
  });
});

describe("open", () => {
  it("loads the board and its view, without writing", async () => {
    const f = sampleFile();
    expect(await openHandle(f)).toBe(true);
    expect(board.value).toEqual(sampleBoard());
    expect(camera.value).toEqual({ pan: { x: 10, y: 20 }, zoom: 0.8 });
    await waitForAutosave();
    expect(f.writes).toBe(0);
  });

  it("refuses a file that isn't a board, keeping the current one", async () => {
    await openHandle(sampleFile());
    const before = board.value;
    expect(await openHandle(file("notes.json", '{"hello": 1}'))).toBe(false);
    expect(board.value).toBe(before);
    expect(notice.value).toMatch(/Couldn't open notes\.json/);
  });

  it("treats an empty file as an empty board", async () => {
    await openHandle(file("Blank.scenes.json", ""));
    expect(board.value.title).toBe("Blank");
  });

  it("asks for permission to save; if refused, saving waits for it", async () => {
    const f = sampleFile();
    f.permission = "prompt";
    f.grantOnRequest = false;
    await openHandle(f);
    expect(problem.value?.kind).toBe("permission");
    heading("Changed");
    await waitForAutosave();
    expect(f.writes).toBe(0);
    f.grantOnRequest = true;
    await allowSaving();
    expect(f.board.cards.c1.heading).toBe("Changed");
    expect(problem.value).toBeNull();
  });
});

describe("autosave", () => {
  it("writes a moment after the last change, once for a burst of changes", async () => {
    const f = sampleFile();
    await openHandle(f);
    heading("A");
    heading("AB");
    expect(saveState.value).toBe("pending");
    expect(hasUnsavedChanges()).toBe(true);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100);
    heading("ABC");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100);
    expect(f.writes).toBe(0);
    await waitForAutosave();
    expect(f.writes).toBe(1);
    expect(f.board.cards.c1.heading).toBe("ABC");
    expect(saveState.value).toBe("saved");
    expect(hasUnsavedChanges()).toBe(false);
  });

  it("saves the view too, but panning alone isn't worth a warning on close", async () => {
    const f = sampleFile();
    await openHandle(f);
    camera.value = { pan: { x: 99, y: 98 }, zoom: 0.8 };
    expect(hasUnsavedChanges()).toBe(false);
    await waitForAutosave();
    expect(parseBoardFile(f.content).view.pan).toEqual({ x: 99, y: 98 });
  });

  it("Ctrl+S (save) writes straight away", async () => {
    const f = sampleFile();
    await openHandle(f);
    heading("Now");
    await save();
    expect(f.board.cards.c1.heading).toBe("Now");
  });
});

describe("file changed outside", () => {
  it("with changes here: stops and asks instead of overwriting", async () => {
    const f = sampleFile();
    await openHandle(f);
    const theirs = serialize({ ...sampleBoard(), title: "Theirs" }, { split: 0.5, pan: { x: 0, y: 0 }, zoom: 1 });
    f.outside(theirs);
    heading("Mine");
    await waitForAutosave();
    expect(problem.value?.kind).toBe("conflict");
    expect(saveState.value).toBe("stopped");
    expect(f.content).toBe(theirs);
  });

  it("Keep mine overwrites the file", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(serialize({ ...sampleBoard(), title: "Theirs" }, { split: 0.5, pan: { x: 0, y: 0 }, zoom: 1 }));
    heading("Mine");
    await waitForAutosave();
    await keepMine();
    expect(f.board.cards.c1.heading).toBe("Mine");
    expect(f.board.title).toBe("The Last Fare");
    expect(problem.value).toBeNull();
  });

  it("Load the file's version replaces the board; Ctrl+Z brings mine back", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(serialize({ ...sampleBoard(), title: "Theirs" }, { split: 0.5, pan: { x: 0, y: 0 }, zoom: 1 }));
    heading("Mine");
    await waitForAutosave();
    await loadFileVersion();
    expect(board.value.title).toBe("Theirs");
    expect(board.value.cards.c1.heading).not.toBe("Mine");
    expect(problem.value).toBeNull();
    await waitForAutosave();
    expect(f.writes).toBe(0); // nothing new to write
    undo();
    expect(board.value.cards.c1.heading).toBe("Mine");
    await waitForAutosave();
    expect(f.board.cards.c1.heading).toBe("Mine");
  });

  it("with nothing unsaved here: takes the file's version quietly", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside(serialize({ ...sampleBoard(), title: "Other tab" }, { split: 0.5, pan: { x: 0, y: 0 }, zoom: 1 }));
    await checkOutside();
    expect(board.value.title).toBe("Other tab");
    expect(problem.value).toBeNull();
  });

  it("an unreadable outside version stops saving", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.outside("garbage");
    await checkOutside();
    expect(problem.value?.kind).toBe("unreadable");
    await keepMine();
    expect(f.board.title).toBe("The Last Fare");
  });
});

describe("when writing fails", () => {
  it("a moved or deleted file", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.gone = true;
    heading("X");
    await waitForAutosave();
    expect(problem.value?.kind).toBe("missing");
    expect(hasUnsavedChanges()).toBe(true);
  });

  it("any other error: Try again", async () => {
    const f = sampleFile();
    await openHandle(f);
    f.failNext = new DOMException("disk full", "QuotaExceededError");
    heading("X");
    await waitForAutosave();
    expect(problem.value).toMatchObject({ kind: "error" });
    expect(problem.value?.message).toMatch(/disk full/);
    await retrySave();
    expect(f.board.cards.c1.heading).toBe("X");
    expect(saveState.value).toBe("saved");
  });
});

describe("Save As", () => {
  it("writes a copy and carries on in the copy; the original stays as it was", async () => {
    const original = sampleFile("Fare.scenes.json");
    await openHandle(original);
    heading("Draft 1");
    await save();
    const copy = file("Fare draft2.scenes.json");
    await saveAsHandle(copy);
    expect(fileName.value).toBe("Fare draft2.scenes.json");
    expect(copy.board.cards.c1.heading).toBe("Draft 1");
    heading("Draft 2");
    await waitForAutosave();
    expect(copy.board.cards.c1.heading).toBe("Draft 2");
    expect(original.board.cards.c1.heading).toBe("Draft 1");
  });
});
