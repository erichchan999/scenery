// The script's drafts; comments and notes on them, which can say more than
// text (some script, a picture, a song); importing drafts from another
// copy of the project; and comparing two drafts. See SCOPE.md, "Drafts",
// "Comments", "Notes", "Importing a draft" and "Comparing drafts".

import type { Locator, Page } from "@playwright/test";
import { test, expect, answer, box, twice } from "./fixtures";
import { SAMPLE_FILE, browserOf, controls, expectOpened, needsClipboard, readBoard, writeFile } from "./fakeFiles";
import { DEFAULT_VIEW, serialize } from "../src/fileFormat";
import { sampleBoard, sampleScript } from "../src/sample";
import type { Board, Comment, Draft, Note } from "../src/model";
import type { ScriptLine } from "../src/script";

const editor = (page: Page) => page.locator(".script-text");
const line = (page: Page, i: number) => page.locator(".script-text .ln").nth(i);
/** Each line's element and text, in a script drawn on the page. */
const linesIn = (where: Locator) => where.locator(".ln").evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.type, e.textContent ?? ""]));
const lines = (page: Page) => linesIn(editor(page));
const draftName = (page: Page) => page.locator(".script-toolbar .draft-label");
const commentsButton = (page: Page) => page.getByRole("button", { name: /^Comments(: |$)/ });
const notesButton = (page: Page) => page.getByRole("button", { name: /^Notes(: |$)/ });
/** The margin right of the page: notes, and comments around them. */
const margin = (page: Page) => page.getByRole("complementary", { name: "Notes and comments" });
const card = (page: Page, name = "Comment") => margin(page).getByRole("article", { name, exact: true });
const noteCard = (page: Page) => margin(page).getByRole("article", { name: "Note", exact: true });
/** What a comment or note says, in words. */
const said = (where: Locator) => where.locator(":scope > .body-view > .body-text");

async function openScript(page: Page) {
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(editor(page)).toBeFocused();
}

/**
 * Select from character `from` of line `i` to character `to` of line `j`
 * (of line `i`, if not given), as dragging over them would; the lines of
 * the script, or of another drawn in `within`.
 */
async function select(page: Page, i: number, from: number, to: number, j = i, within = ".script-text") {
  await page.evaluate(
    ([within, i, from, j, to]) => {
      const lns = document.querySelectorAll(`${within} .ln`);
      // The text node, and the offset in it, of a character of a line (marked text is in several).
      const at = (n: number, offset: number): [Text, number] => {
        const walk = document.createTreeWalker(lns[n], NodeFilter.SHOW_TEXT);
        let t = walk.nextNode() as Text;
        while (offset > t.length) {
          const next = walk.nextNode() as Text | null;
          if (!next) break;
          offset -= t.length;
          t = next;
        }
        return [t, offset];
      };
      const r = document.createRange();
      r.setStart(...at(i, from));
      r.setEnd(...at(j, to));
      const s = getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
    },
    [within, i, from, j, to] as const,
  );
}

/** Comment on characters `from` to `to` of line `i`. */
async function comment(page: Page, i: number, from: number, to: number, text: string) {
  await select(page, i, from, to);
  await page.keyboard.press("Control+Alt+m");
  await expect(page.getByRole("article", { name: "New comment" }).getByRole("textbox", { name: "Comment" })).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("article", { name: "New comment" })).toHaveCount(0);
}

/** A note on characters `from` to `to` of line `i`. */
async function note(page: Page, i: number, from: number, to: number, text: string) {
  await select(page, i, from, to);
  await page.keyboard.press("Control+Alt+n");
  await expect(page.getByRole("article", { name: "New note" }).getByRole("textbox", { name: "Note" })).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("article", { name: "New note" })).toHaveCount(0);
}

/** The project as saved in its file. */
const fileOf = (page: Page) => readBoard(page, SAMPLE_FILE);
/** What its first draft's comments say, in the file. */
const saidInFile = async (page: Page) => (await fileOf(page)).drafts[0].comments.map((c: Comment) => c.body);

const MARKS = ["scenery-comment", "scenery-resolved", "scenery-comment-active", "scenery-resolved-active", "scenery-note", "scenery-note-active"];
/** How many pieces of the script each kind of mark is on. */
const highlights = (page: Page) => page.evaluate((names) => Object.fromEntries(names.map((n) => [n, CSS.highlights.get(n)?.size ?? 0])), MARKS);
const marks = (some: Record<string, number> = {}) => ({ ...Object.fromEntries(MARKS.map((n) => [n, 0])), ...some });

/** A colour of the theme's, as the browser draws it. */
const themeColour = (page: Page, name: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }, name);

const text = (t: string) => ({ type: "text", text: t });
const SONG = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const PLAYER = "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC";
/** A picture, one pixel. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const STREET = { type: "image", src: `data:image/png;base64,${PNG}`, alt: "Street", width: 1, height: 1 };

/** From now on, a picture takes until it's `read` to come in, as a big one can take a while. */
async function slowPictures(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __read: () => void };
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise<void>((r) => (w.__read = r));
      return decode.call(this);
    };
  });
  return {
    /** Paste a picture, "Street.png", where the keyboard is. */
    paste: (bytes: string) =>
      page.evaluate((bytes) => {
        const data = new DataTransfer();
        data.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], "Street.png", { type: "image/png" }));
        document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      }, bytes),
    read: async () => {
      await page.waitForFunction(() => "__read" in window);
      await page.evaluate(() => {
        const w = window as unknown as { __read?: () => void };
        w.__read!();
        delete w.__read;
      });
    },
  };
}

test.describe("comments", () => {
  test("select some text, Ctrl+Alt+M, write: a comment beside the page, level with its text, which is marked; saved with the project", async ({ app: page }) => {
    await openScript(page);
    await select(page, 2, 0, 22); // "Rain on the windscreen"
    // Beside the selection: a note, or a comment.
    const actions = page.getByRole("toolbar", { name: "The selection" });
    await expect(actions.getByRole("button")).toHaveCount(2);
    await expect(actions.getByRole("button").nth(0)).toHaveAccessibleName("Note");
    await expect(actions.getByRole("button").nth(1)).toHaveAccessibleName("Comment");
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await expect(writing.getByRole("button", { name: "Comment", exact: true })).toBeDisabled();
    await writing.getByRole("button", { name: "Comment", exact: true }).click({ force: true }); // pressed too soon: nothing, and it can still be written
    await page.keyboard.type("Which city?");
    await page.keyboard.press("Control+Enter");

    const posted = card(page);
    await expect(said(posted)).toHaveText("Which city?");
    await expect(posted.locator(".comment-name")).toHaveText("Guest");
    await expect(commentsButton(page)).toHaveAccessibleName("Comments: 1 open");
    await expect(editor(page)).toBeFocused(); // back to writing
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-comment-active": 1 }));

    const sheet = await box(page, ".script-sheet");
    const side = await box(page, ".side-margin");
    expect(side.x).toBeGreaterThanOrEqual(sheet.x + sheet.width);
    await expect
      .poll(async () => {
        const textTop = await line(page, 2).evaluate((el) => el.getBoundingClientRect().top);
        return Math.abs((await posted.boundingBox())!.y - textTop);
      })
      .toBeLessThan(2);

    await expect.poll(async () => (await fileOf(page)).drafts[0].comments).toEqual([
      expect.objectContaining({ body: [text("Which city?")], quote: "Rain on the windscreen", from: [2, 0], to: [2, 22], status: "open", note: null, replies: [] }),
    ]);
    const saved = await fileOf(page);
    expect(saved.people).toEqual({ [saved.drafts[0].comments[0].by]: { name: "Guest" } });

    // Picked out no more (the caret's somewhere else), it's marked more lightly.
    await line(page, 5).click();
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-comment": 1 }));
  });

  test("a comment half written stays as it was while the script above it is typed in, and goes on the same text", async ({ app: page }) => {
    await openScript(page);
    await select(page, 2, 0, 22); // "Rain on the windscreen"
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" }).getByRole("textbox", { name: "Comment" });
    await expect(writing).toBeFocused();
    await page.keyboard.type("Which city?");

    // A line put in above it: the text it's on moves down one, and the comment with it.
    await line(page, 0).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(editor(page)).toBeFocused();
    await expect(writing).toHaveValue("Which city?");

    await page.getByRole("article", { name: "New comment" }).getByRole("button", { name: "Comment", exact: true }).click();
    await expect(said(card(page))).toHaveText("Which city?");
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments).toEqual([
      expect.objectContaining({ body: [text("Which city?")], quote: "Rain on the windscreen", from: [3, 0], to: [3, 22] }),
    ]);
  });

  test("with nothing selected, it's on the caret's line; Esc leaves it unwritten", async ({ app: page }) => {
    await openScript(page);
    await line(page, 5).click();
    await page.keyboard.press("Control+Alt+m");
    await expect(page.getByRole("article", { name: "New comment" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("article", { name: "New comment" })).toHaveCount(0);
    await expect(editor(page)).toBeFocused();
    await comment(page, 5, 7, 7, "The whole line.");
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments[0]).toMatchObject({ from: [5, 0], to: [5, 43], quote: "Ruth smiles at nothing. She plays it again." });
  });

  test("moves with its text as the script's written, and is gone with it", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 5, 0, 4, "Who?"); // "Ruth"
    await line(page, 5).click({ position: { x: 2, y: 4 } });
    await page.keyboard.press("Home");
    await page.keyboard.type("Old ");
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments[0]).toMatchObject({ from: [5, 4], to: [5, 8] });
    // Its text deleted, it says so.
    await select(page, 5, 4, 8);
    await page.keyboard.press("Backspace");
    await expect(card(page).locator(".comment-gone")).toHaveText("The text it was on is gone: “Ruth”");
  });

  test("what one was on is cut short if it's long, though not in the middle of an emoji", async ({ app: page }) => {
    await openScript(page);
    await line(page, 5).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    const start = `${"x".repeat(78)}🚕`;
    await page.keyboard.insertText(`${start} goes by`);
    await page.keyboard.press("Control+Alt+m"); // on its line
    await page.keyboard.type("Whose?");
    await page.keyboard.press("Control+Enter");
    await select(page, 6, 0, start.length + 8);
    await page.keyboard.press("Backspace");
    await expect(card(page).locator(".comment-gone")).toHaveText(`The text it was on is gone: “${start}…”`);
  });

  test("stay on their words when a key that does nothing (Backspace at the very start) comes before a change further on", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 2, 0, 4, "How hard?");
    await line(page, 0).click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Backspace");
    await line(page, 6).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("x");
    await expect.poll(async () => (await fileOf(page)).drafts[0].script[7].text).toBe("x");
    expect((await fileOf(page)).drafts[0].comments[0]).toMatchObject({ from: [2, 0], to: [2, 4] });
    await expect(card(page)).not.toContainText("is gone");
  });

  test("can have some script in it: Script puts in the lines it's on, to write as you'd have them, elements and all; posted, it reads as script and copies into the script", async ({ app: page }) => {
    needsClipboard(page);
    await openScript(page);
    await select(page, 5, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Let it build?");
    await writing.getByRole("button", { name: "Script" }).click();
    const snippet = writing.locator(".snippet-text");
    await expect(snippet).toBeFocused();
    await expect(snippet.locator(".ln")).toHaveText(["Ruth smiles at nothing. She plays it again."]);
    await page.keyboard.press("Control+a"); // the snippet's lines, not the script's
    await page.keyboard.type("Ruth smiles. She plays it again, louder.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+3");
    // The toolbar's elements are the snippet's, while it's being written.
    const element = page.getByRole("toolbar", { name: "Elements" }).getByRole("button", { pressed: true });
    await expect(element).toHaveAccessibleName("Character");
    await page.keyboard.press("Control+z");
    await expect(element).toHaveAccessibleName("Action");
    await page.keyboard.press("Control+Shift+z");
    await expect(element).toHaveAccessibleName("Character");
    await page.keyboard.type("Frank");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Again?");
    const written = [
      ["action", "Ruth smiles. She plays it again, louder."],
      ["character", "Frank"],
      ["dialogue", "Again?"],
    ];
    expect(await linesIn(snippet)).toEqual(written);
    await page.keyboard.press("Control+Enter");

    const posted = card(page);
    await expect(said(posted)).toHaveText("Let it build?");
    expect(await linesIn(posted.locator(".block-script"))).toEqual(written);
    await expect(line(page, 5)).toHaveText("Ruth smiles at nothing. She plays it again."); // only suggested
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments[0]?.body).toEqual([text("Let it build?"), { type: "script", lines: written.map(([type, text]) => ({ type, text })) }]);

    // Its Copy button, then Ctrl+V in the script, the caret there already: the lines, elements and all.
    await line(page, 49).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await posted.getByRole("button", { name: "Copy the script" }).click();
    await expect(posted.locator(".block-copy")).toHaveText("Copied");
    await page.keyboard.press("Control+v");
    expect((await lines(page)).slice(49)).toEqual([["action", "She starts the engine anyway."], ...written, ["transition", "CUT TO:"]]);

    // Or some of it selected, and Ctrl+C.
    await posted.locator(".block-script .snippet").click();
    await select(page, 1, 0, 6, 2, ".comment-card .block-script");
    await page.keyboard.press("Control+c");
    await line(page, 1).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+v");
    expect((await lines(page)).slice(1, 4)).toEqual([
      ["scene", "INT. TAXI - NIGHT"],
      ["character", "Frank"],
      ["dialogue", "Again?"],
    ]);
  });

  test("can have pictures and songs: Image puts one in from a file, Spotify a song at once (× takes it out) to paste its link in; posted, a picture opens bigger and a song plays in Spotify's player", async ({ app: page }) => {
    // Spotify's player, stood in for: nothing goes to Spotify from a test.
    await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title>" }));
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Like this?");
    await writing.locator('input[type="file"]').setInputFiles({ name: "Wet street.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
    await expect(writing.locator("img")).toHaveAttribute("alt", "Wet street");

    // Put in at once, its × there before it has a link.
    await writing.getByRole("button", { name: "Spotify" }).click();
    const waiting = writing.locator(".spotify-waiting");
    const out = waiting.getByRole("button", { name: "Take out this song" });
    await expect(out).toBeVisible();
    await expect(out).toHaveCSS("opacity", "1");
    await out.click();
    await expect(waiting).toHaveCount(0);

    await writing.getByRole("button", { name: "Spotify" }).click();
    const link = writing.getByRole("textbox", { name: "Spotify link" });
    await expect(link).toBeFocused();
    await page.keyboard.type("https://example.com/a-song");
    await page.keyboard.press("Enter");
    await expect(link).toHaveAttribute("aria-invalid", "true");
    await link.fill(`${SONG}?si=0123456789abcdef`);
    await page.keyboard.press("Enter");
    await expect(writing.locator("iframe")).toHaveAttribute("src", PLAYER);
    await expect(link).toHaveCount(0);
    await expect(waiting).toHaveCount(0);
    await writing.getByRole("button", { name: "Comment", exact: true }).click();

    const posted = card(page);
    await expect(posted.locator(".block-picture img")).toHaveAttribute("src", `data:image/png;base64,${PNG}`);
    await expect(posted.locator("iframe.block-spotify")).toHaveAttribute("src", PLAYER);
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments[0]?.body).toEqual([
      text("Like this?"),
      { type: "image", src: `data:image/png;base64,${PNG}`, alt: "Wet street", width: 1, height: 1 },
      { type: "spotify", url: SONG },
    ]);

    const big = page.getByRole("dialog", { name: "Wet street" });
    await twice(page, posted.locator(".block-picture"), () => expect(big).toBeVisible());
    await expect(big.locator("img")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(big).toHaveCount(0);
    // It has the keyboard while it's open, on its ×; put away, the picture in the comment has it again.
    await page.keyboard.press("Enter");
    await expect(big.getByRole("button", { name: "Close" })).toBeFocused();
    for (const key of ["Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      await expect(big.getByRole("button", { name: "Close" })).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(big).toHaveCount(0);
    await expect(posted.locator(".block-picture")).toBeFocused();
  });

  test("a song's player, the comment's or a reply's, keeps to the words' column: the line down the replies goes on beside it", async ({ app: page }) => {
    // The player stood in for by an empty page: whatever shows in its place is what's drawn over it, or under.
    await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title>" }));
    const pasteSong = () =>
      page.evaluate((song) => {
        const data = new DataTransfer();
        data.setData("text/plain", song);
        document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      }, SONG);
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    await expect(page.getByRole("article", { name: "New comment" }).getByRole("textbox", { name: "Comment" })).toBeFocused();
    await pasteSong();
    await page.keyboard.press("Control+Enter");
    const c = card(page);
    const reply = c.getByRole("textbox", { name: "Reply" });
    for (const [i, say] of [pasteSong, () => page.keyboard.type("Louder."), () => page.keyboard.type("Yes.")].entries()) {
      if (!(await reply.count())) await c.locator(".comment-who").first().click();
      await reply.click();
      await say();
      await page.keyboard.press("Control+Enter");
      await expect(c.locator(".comment-reply")).toHaveCount(i + 1);
    }

    /** Whether the line's drawn beside or over what's at `where`: a strip of the screen where the line goes, against the same a little to its left. */
    const lineAt = async (where: Locator) => {
      await where.scrollIntoViewIfNeeded();
      const b = (await where.boundingBox())!;
      const a = (await c.locator(".avatar").first().boundingBox())!;
      const strip = (x: number) => page.screenshot({ clip: { x, y: b.y + 4, width: 4, height: b.height - 8 } });
      const middle = a.x + a.width / 2;
      return !(await strip(middle - 2)).equals(await strip(middle - 8));
    };
    await expect(c.locator("iframe.block-spotify")).toHaveCount(2);
    expect(await lineAt(c.locator(".comment-reply .body-text").first())).toBe(true); // it's there beside words
    const words = (await c.locator(".comment-reply .body-text").first().boundingBox())!;
    for (const which of [0, 1]) {
      const player = c.locator("iframe.block-spotify").nth(which);
      expect(await lineAt(player)).toBe(true);
      const p = (await player.boundingBox())!;
      expect(p.x).toBeCloseTo(words.x, 0);
      expect(p.width).toBeCloseTo(words.width, 0);
    }

    // However narrow it is, it's drawn smaller, not cut off: Spotify's needs 270 pixels. Side by side the cards are
    // narrower still, and what's round it closes up.
    const room = (player: Locator) => player.evaluate((e: HTMLElement) => e.offsetWidth);
    expect(await room(c.locator("iframe.block-spotify").first())).toBeGreaterThanOrEqual(270);
    await page.keyboard.press("Control+\\");
    await expect(page.locator(".view.split")).toHaveCount(1);
    for (const which of [0, 1]) {
      const player = c.locator("iframe.block-spotify").nth(which);
      expect(await room(player)).toBeGreaterThanOrEqual(270);
      expect(await lineAt(player)).toBe(true);
      const [p, a, next, whole] = [(await player.boundingBox())!, (await c.locator(".avatar").nth(which).boundingBox())!, (await c.locator(".avatar").nth(which + 1).boundingBox())!, (await c.boundingBox())!];
      expect(p.x + p.width).toBeLessThanOrEqual(whole.x + whole.width - 10);
      expect(p.x).toBeGreaterThan(a.x + a.width);
      expect(next.y - (p.y + p.height)).toBeGreaterThanOrEqual(8);
      expect(next.y - (p.y + p.height)).toBeLessThanOrEqual(20);
    }
    // In the box a reply's written in, too.
    if (!(await reply.count())) await c.locator(".comment-who").first().click();
    await reply.click();
    await pasteSong();
    expect(await room(c.locator(".reply-box iframe.block-spotify"))).toBeGreaterThanOrEqual(270);
  });

  test("a picture and a song can be selected with the words round them and copied, or each by itself, and pasted into a reply or another comment as they were", async ({ app: page }) => {
    needsClipboard(page);
    await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title>" }));
    const song = { type: "spotify", url: SONG };
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Like this street?");
    await writing.locator('input[type="file"]').setInputFiles({ name: "Street.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
    await expect(writing.locator("img")).toHaveCount(1);
    await writing.getByRole("button", { name: "Spotify" }).click();
    await page.keyboard.type(SONG);
    await page.keyboard.press("Enter");
    await expect(writing.locator("iframe")).toHaveCount(1);
    await page.keyboard.press("Control+Enter");
    const posted = card(page);
    const [words, picture, player] = [said(posted), posted.locator(".block-embed.image").first(), posted.locator(".block-embed.spotify").first()];

    // Dragged over, from the middle of the words to past the middle of the player.
    const [w, p] = [(await words.boundingBox())!, (await player.boundingBox())!];
    await page.mouse.move(w.x + 1, w.y + w.height / 2);
    await page.mouse.down();
    await page.mouse.move(w.x + 40, w.y + w.height + 6, { steps: 4 });
    await expect(player).not.toHaveAttribute("data-selected");
    await page.mouse.move(p.x + p.width * 0.8, p.y + p.height * 0.8, { steps: 8 });
    await page.mouse.up();
    for (const embed of [picture, player]) await expect(embed).toHaveAttribute("data-selected");
    await page.keyboard.press("Control+c");

    // Into a reply, among what's written there: the words go on from those before and after.
    const reply = posted.getByRole("textbox", { name: "Reply" }).first();
    await reply.click();
    await expect(picture).not.toHaveAttribute("data-selected");
    await page.keyboard.type("Yes! No.");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Control+v");
    await expect(posted.locator(".reply-box iframe")).toHaveCount(1);
    await page.keyboard.type("Or");
    await page.keyboard.press("Control+Enter");
    const repliesInFile = async () => (await fileOf(page)).drafts[0].comments[0]?.replies.map((r: { body: unknown }) => r.body);
    await expect.poll(repliesInFile).toEqual([[text("Yes!Like this street?"), STREET, song, text("OrNo.")]]);

    // Each by itself, with its Copy button: the picture, then the song, whose link is what other programs get.
    await reply.click();
    await picture.getByRole("button", { name: "Copy the picture" }).click();
    await expect(picture.locator(".block-copy")).toHaveText("Copied");
    await page.keyboard.press("Control+v");
    await expect(posted.locator(".reply-box img")).toHaveCount(1);
    await player.hover();
    await player.getByRole("button", { name: "Copy the song" }).click();
    await page.keyboard.press("Control+v");
    await expect(posted.locator(".reply-box iframe")).toHaveCount(1);
    await page.keyboard.press("Control+Enter");
    await expect.poll(async () => (await repliesInFile())[1]).toEqual([STREET, song]);

    // Or the picture with Ctrl+C: looked at bigger, or with the keyboard on it after.
    for (const back of [true, false]) {
      await picture.locator(".block-picture").click();
      await expect(page.getByRole("dialog", { name: "Street" })).toBeVisible();
      if (back) await page.keyboard.press("Escape");
      await page.keyboard.press("Control+c");
      if (!back) await page.keyboard.press("Escape");
      await reply.click();
      await page.keyboard.press("Control+v");
      await expect(posted.locator(".reply-box img")).toHaveCount(back ? 1 : 2);
    }
  });

  test("something put in, picked out with Backspace, copies with Ctrl+C and moves with Ctrl+X", async ({ app: page }) => {
    needsClipboard(page);
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Before.");
    await writing.locator('input[type="file"]').setInputFiles({ name: "Street.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
    await expect(writing.locator("img")).toHaveCount(1);
    await page.keyboard.type("After.");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect(writing.locator(".body-embed.armed")).toHaveCount(1);
    // A press in the words lets go of it: Ctrl+X takes the word picked out there, and the picture stays.
    const words = writing.getByRole("textbox").last();
    await words.dblclick({ position: { x: 12, y: 10 } });
    await expect(writing.locator(".body-embed.armed")).toHaveCount(0);
    await page.keyboard.press("Control+x");
    await expect(words).toHaveValue(".");
    await expect(writing.locator("img")).toHaveCount(1);
    await page.keyboard.press("Control+v");
    await expect(words).toHaveValue("After.");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Control+c");
    await expect(writing.locator(".body-embed.armed")).toHaveCount(1);
    await page.keyboard.press("Control+x");
    await expect(writing.locator("img")).toHaveCount(0);
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Control+v");
    await expect(writing.locator("img")).toHaveCount(1);
    await page.keyboard.press("Control+Enter");
    await expect.poll(() => saidInFile(page)).toEqual([[text("Before.\nAfter."), STREET]]);
  });

  test("a script of one line in a comment, picked out and moved, is still script", async ({ app: page }) => {
    needsClipboard(page);
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Before.");
    await writing.getByRole("button", { name: "Script" }).click();
    const lines = writing.locator(".snippet .ln");
    await expect(lines).toHaveCount(1);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Rain.");
    await writing.getByRole("textbox").last().click();
    await page.keyboard.type("After.");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Control+x");
    await expect(lines).toHaveCount(0);
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Control+v");
    await expect(lines).toHaveText(["Rain."]);
    await page.keyboard.press("Control+Enter");
    await expect.poll(async () => (await saidInFile(page))[0]?.map((b: { type: string }) => b.type)).toEqual(["text", "script"]);
  });

  test("a song's link typed in, not yet added, goes with the comment all the same; Esc takes a waiting song out", async ({ app: page }) => {
    await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title>" }));
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await writing.getByRole("button", { name: "Spotify" }).click();
    await page.keyboard.press("Escape");
    await expect(writing.locator(".spotify-waiting")).toHaveCount(0);
    await expect(writing).toBeVisible(); // Esc there is the song's, not the comment's

    await writing.getByRole("button", { name: "Spotify" }).click();
    await page.keyboard.type(SONG);
    await writing.getByRole("button", { name: "Comment", exact: true }).click();
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments[0]?.body).toEqual([{ type: "spotify", url: SONG }]);
  });

  test("what's put in goes where the caret is: over words selected, after script being written, several pictures in order; taken out, the keyboard's back in the text", async ({ app: page }) => {
    await page.route("https://open.spotify.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title>" }));
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    const said = writing.getByRole("textbox", { name: "Comment" });
    await expect(said).toBeFocused();
    /** What's in it, top to bottom: words, [pictures], {script} and a song (♪). */
    const inIt = () =>
      writing.locator(".body-editor").evaluate((ed) =>
        [...ed.querySelectorAll("textarea, img, .snippet, iframe")].map((el) =>
          el instanceof HTMLTextAreaElement ? el.value : el instanceof HTMLImageElement ? `[${el.alt}]` : el.matches(".snippet") ? `{${el.textContent}}` : "♪",
        ),
      );
    await page.keyboard.type("Play this one now");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
    for (let i = 0; i < 8; i++) await page.keyboard.press("Shift+ArrowLeft"); // "this one"
    await page.evaluate((song) => {
      const data = new DataTransfer();
      data.setData("text/plain", song);
      document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, SONG);
    await expect.poll(inIt).toEqual(["Play", "♪", "now"]);

    await writing.getByRole("textbox").last().click();
    await page.keyboard.press("End");
    await writing.getByRole("button", { name: "Script", exact: true }).click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Sleet.");
    const picture = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
    await writing.locator('input[type="file"]').setInputFiles([picture("one.png"), picture("two.png")]);
    await expect.poll(async () => (await inIt()).filter(Boolean)).toEqual(["Play", "♪", "now", "{Sleet.}", "[one]", "[two]"]);

    await writing.locator(".snippet .ln").click();
    // At once: a key pressed before the next frame isn't lost.
    const straightAfter = await writing.getByRole("button", { name: "Take out this script" }).evaluate(async (button) => {
      (button as HTMLElement).click();
      await null;
      return document.activeElement!.tagName;
    });
    expect(straightAfter).toBe("TEXTAREA");
    await page.keyboard.type("!");
    await expect.poll(async () => (await inIt()).filter(Boolean)).toEqual(["Play", "♪", "now!", "[one]", "[two]"]);
  });

  test("a picture that takes a while to come in: what's typed meanwhile goes after it, and posted meanwhile, it goes once it's in; one that can't be shown leaves the words as they were", async ({ app: page }) => {
    await openScript(page);
    const { paste, read } = await slowPictures(page);
    const writing = page.getByRole("article", { name: "New comment" });
    const words = () => writing.locator("textarea").evaluateAll((all) => all.map((t) => (t as HTMLTextAreaElement).value));
    /** A comment saying "Like this street here", with "this street" selected. */
    const start = async () => {
      await line(page, 2).click();
      await page.keyboard.press("Control+Alt+m");
      await expect(writing.getByRole("textbox", { name: "Comment" })).toBeFocused();
      await page.keyboard.type("Like this street here");
      for (let n = 0; n < 5; n++) await page.keyboard.press("ArrowLeft");
      for (let n = 0; n < 11; n++) await page.keyboard.press("Shift+ArrowLeft");
    };

    await start();
    await paste(btoa("Not a picture"));
    await read();
    await expect(page.locator(".banner")).toContainText("Couldn't put in “Street.png”");
    expect(await words()).toEqual(["Like this street here"]);
    await expect(writing.getByRole("textbox", { name: "Comment" })).toBeFocused();
    await page.keyboard.press("Escape");

    await start();
    await paste(PNG);
    await page.keyboard.type("but wetter, ");
    await page.keyboard.press("Control+Enter");
    await expect(writing).toBeVisible();
    // The keyboard gone on to something else by then, it stays there.
    await line(page, 5).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Sle");
    await read();
    await expect(writing).toHaveCount(0);
    await page.keyboard.type("et.");
    await expect(line(page, 5)).toHaveText(/ Sleet\.$/);
    await expect.poll(() => saidInFile(page)).toEqual([[text("Like"), STREET, text("but wetter, here")]]);
  });

  test("a picture still on its way as its box goes is there once it's back, or gone if that's cancelled", async ({ app: page }) => {
    await openScript(page);
    const { paste, read } = await slowPictures(page);
    const away = async () => {
      await page.getByRole("tab", { name: "Cards" }).click();
      await expect(editor(page)).toHaveCount(0);
      await page.getByRole("tab", { name: "Script" }).click();
    };
    const writing = page.getByRole("article", { name: "New comment" });
    await line(page, 2).click();
    await page.keyboard.press("Control+Alt+m");
    await page.keyboard.type("Like this");
    await paste(PNG);
    await away();
    await writing.getByRole("textbox", { name: "Comment" }).first().click();
    await page.keyboard.press("End");
    await page.keyboard.type(":");
    await read();
    await expect(writing.getByRole("img", { name: "Street" })).toBeVisible();
    await page.keyboard.press("Control+Enter");
    await expect.poll(() => saidInFile(page)).toEqual([[text("Like this:"), STREET]]);

    const reply = card(page).getByRole("textbox", { name: "Reply" });
    await reply.click();
    await page.keyboard.type("Hm");
    await paste(PNG);
    await page.keyboard.press("Escape");
    await read();
    await away();
    await expect(reply).toHaveValue("");
    await expect(card(page).getByRole("button", { name: "Reply", exact: true })).toBeHidden();
  });

  test("something taken out with its ×, the caret stays where it was in the text below it", async ({ app: page }) => {
    await openScript(page);
    await line(page, 2).click();
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("Above");
    await writing.getByRole("button", { name: "Script", exact: true }).click();
    await page.keyboard.type("Sleet.");
    const below = writing.locator("textarea").last();
    await below.click();
    await page.keyboard.type("Beow");
    for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
    await writing.getByRole("button", { name: "Take out this script" }).click();
    await page.keyboard.type("l");
    await expect(writing.locator("textarea")).toHaveValue("Above\nBelow");
  });

  test("where the browser can't make a WebP picture (Safari), what's clear in one that's shrunk is white, not black", async ({ app: page }) => {
    const wide = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1700;
      canvas.height = 10;
      const png = canvas.toDataURL("image/png");
      const make = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (type, quality) {
        return make.call(this, type === "image/webp" ? "image/png" : type, quality);
      };
      return png.split(",")[1];
    });
    await openScript(page);
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await writing.locator('input[type="file"]').setInputFiles({ name: "clear.png", mimeType: "image/png", buffer: Buffer.from(wide, "base64") });
    await expect(writing.locator("img")).toHaveAttribute("src", /^data:image\/jpeg/);
    const colour = await writing.locator("img").evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(5, 5, 1, 1).data];
    });
    expect(colour).toEqual([255, 255, 255, 255]);
  });

  test("one half written is there to go on with after a look at the cards or at another draft; starting another goes back to it", async ({ app: page }) => {
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "New draft", exact: true }).click();
    await select(page, 2, 0, 4);
    await page.keyboard.press("Control+Alt+m");
    const writing = page.getByRole("article", { name: "New comment" });
    await page.keyboard.type("How hard?");
    await writing.getByRole("button", { name: "Script", exact: true }).click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Sleet.");
    const asLeft = async () => {
      await expect(writing.getByRole("textbox", { name: "Comment" }).first()).toHaveValue("How hard?");
      await expect(writing.locator(".snippet .ln")).toHaveText(["Sleet."]);
      await expect.poll(async () => (await highlights(page))["scenery-comment-active"]).toBe(1);
    };

    await page.getByRole("tab", { name: "Cards" }).click();
    await expect(writing).toHaveCount(0);
    await page.getByRole("tab", { name: "Script" }).click();
    await asLeft();
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(writing).toHaveCount(0);
    await page.getByRole("button", { name: "Next draft" }).click();
    await asLeft();

    await line(page, 9).click();
    await page.keyboard.press("Control+Alt+n");
    await expect(page.locator(".banner")).toContainText("Post the comment you're writing first, or cancel it.");
    await asLeft();
    await expect(writing.getByRole("textbox", { name: "Comment" }).last()).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await expect(said(card(page))).toHaveText("How hard?");

    // Posted, there's nothing to go back to: the next one starts empty.
    await line(page, 9).click();
    await page.keyboard.press("Control+Alt+m");
    await expect(writing.getByRole("textbox", { name: "Comment" })).toHaveValue("");
  });

  test("a change half made to one is there again after a look at the cards", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 2, 0, 4, "How hard?");
    await card(page).getByRole("button", { name: "More for this comment" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Very?");
    await page.getByRole("tab", { name: "Cards" }).click();
    await page.getByRole("tab", { name: "Script" }).click();
    const changed = card(page).locator(":scope > .comment-edit textarea");
    await expect(changed).toHaveValue("How hard? Very?");
    await changed.click();
    await page.keyboard.press("Control+Enter");
    await expect(said(card(page))).toHaveText("How hard? Very?");
  });

  test("a reply half written is there again when its card's picked out again, or after a look at the cards; posted, the box is empty", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 2, 0, 4, "How hard?");
    const c = card(page);
    const reply = c.getByRole("textbox", { name: "Reply" });
    await reply.click();
    await page.keyboard.type("Pouring");
    await line(page, 9).click();
    await expect(reply).toHaveCount(0);
    await c.click({ position: { x: 60, y: 14 } });
    await expect(reply).toHaveValue("Pouring");

    await page.getByRole("tab", { name: "Cards" }).click();
    await expect(c).toHaveCount(0);
    await page.getByRole("tab", { name: "Script" }).click();
    await c.click({ position: { x: 60, y: 14 } });
    await expect(reply).toHaveValue("Pouring");

    await reply.click();
    await page.keyboard.press("End");
    await page.keyboard.type(", and cold.");
    await page.keyboard.press("Control+Enter");
    await expect(c.locator(".comment-reply .body-text")).toHaveText("Pouring, and cold.");
    await expect(reply).toHaveValue("");
    await line(page, 9).click();
    await c.click({ position: { x: 60, y: 14 } });
    await expect(reply).toHaveValue("");
  });

  test("replies; Resolve from ⋯ hides it (Show resolved is off to begin with); shown, it's green, its text still marked; Reopen; Delete, which Ctrl+Z takes back", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 2, 0, 4, "How hard?");
    const c = card(page);
    await c.getByRole("textbox", { name: "Reply" }).click();
    await page.keyboard.type("Pouring.");
    await page.keyboard.press("Control+Enter");
    await expect(c.locator(".comment-reply .body-text")).toHaveText("Pouring.");

    await expect(c.getByRole("button", { name: "Resolve" })).toHaveCount(0);
    await c.getByRole("button", { name: "More for this comment" }).click();
    await expect(page.getByRole("menuitem")).toHaveText(["Edit", "Resolve", "Delete"]);
    await page.getByRole("menuitem", { name: "Resolve" }).click();
    const resolved = card(page, "Resolved comment");
    await expect(c).toHaveCount(0);
    await expect(resolved).toHaveCount(0);
    await expect(commentsButton(page)).toHaveAccessibleName("Comments");
    await commentsButton(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show resolved" }).click();
    await expect(resolved.locator(".resolved-badge")).toHaveText("Resolved");
    // Green: the bar down its side, and its badge.
    const bar = await resolved.evaluate((el) => getComputedStyle(el, "::before").backgroundColor);
    expect(bar).toBe(await themeColour(page, "--resolved"));
    const [r, g, b] = bar.match(/\d+/g)!.map(Number);
    expect(g).toBeGreaterThan(Math.max(r, b));
    await expect(resolved.locator(".resolved-badge")).toHaveCSS("color", await themeColour(page, "--resolved-text"));
    await line(page, 7).click();
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-resolved": 1 }));
    await resolved.click({ position: { x: 60, y: 14 } }); // picked out: green still
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-resolved-active": 1 }));

    await commentsButton(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show resolved" }).click();
    await expect(resolved).toHaveCount(0);
    await expect.poll(() => highlights(page)).toEqual(marks());
    await commentsButton(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show resolved" }).click();
    await resolved.getByRole("button", { name: "More for this comment" }).click();
    await page.getByRole("menuitem", { name: "Reopen" }).click();
    await expect(commentsButton(page)).toHaveAccessibleName("Comments: 1 open");

    await c.getByRole("button", { name: "More for this comment" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(c).toHaveCount(0);
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments).toEqual([]);

    await line(page, 0).click();
    await page.keyboard.press("Control+z");
    await expect(said(c)).toHaveText("How hard?");
    await expect(c.locator(".comment-reply .body-text")).toHaveText("Pouring.");
  });

  test("Show comments is on and Show resolved off to begin with; Show comments off hides the margin and the marks, and the page has the room again", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 2, 0, 4, "How hard?");
    const zoom = page.locator(".script-toolbar .pct");
    const withMargin = await zoom.textContent();
    await commentsButton(page).click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Show comments" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("menuitemcheckbox", { name: "Show resolved" })).toHaveAttribute("aria-checked", "false");
    await page.getByRole("menuitemcheckbox", { name: "Show comments" }).click();
    await expect(page.locator(".side-margin")).toHaveCount(0);
    await expect.poll(() => highlights(page)).toEqual(marks());
    await expect(zoom).toHaveText("100%");
    expect(withMargin).toBe("100%"); // 1440 across: room for both
    await expect(commentsButton(page)).toHaveAccessibleName("Comments: 1 open");
  });
});

test.describe("notes", () => {
  /** Where the dotted line to the first note starts and ends, on the page. */
  const lineEnds = (page: Page) =>
    page.evaluate(() => {
      const path = document.querySelector<SVGPathElement>(".note-lines .note-line path");
      if (!path) return null;
      const m = path.getScreenCTM()!;
      const a = path.getPointAtLength(0).matrixTransform(m);
      const b = path.getPointAtLength(path.getTotalLength()).matrixTransform(m);
      return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    });

  test("select some text, Ctrl+Alt+N, write: a note right of the page, a dotted line from what it's on to it; saved with the project", async ({ app: page }) => {
    await openScript(page);
    await select(page, 2, 0, 22); // "Rain on the windscreen"
    await page.keyboard.press("Control+Alt+n");
    const writing = page.getByRole("article", { name: "New note" });
    await expect(writing.getByRole("textbox", { name: "Note" })).toBeFocused();
    // Just "Note": no title saying what it's on.
    await expect(writing.getByRole("textbox", { name: "Note" })).toHaveAttribute("placeholder", "Note");
    await expect(writing.locator(".note-head")).toHaveText("");
    await page.keyboard.type("Shoot it through the glass.");
    await page.keyboard.press("Control+Enter");

    const n = noteCard(page);
    await expect(said(n)).toHaveText("Shoot it through the glass.");
    await expect(notesButton(page)).toHaveAccessibleName("Notes: 1 note");
    await expect(editor(page)).toBeFocused();
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-note-active": 1 }));

    const sheet = await box(page, ".script-sheet");
    const side = await box(page, ".side-margin");
    expect(side.x).toBeGreaterThanOrEqual(sheet.x + sheet.width);
    // From just right of the text, level with what it's on, to the card's left edge near its top.
    await expect
      .poll(async () => {
        const ends = await lineEnds(page);
        if (!ends) return null;
        const c = (await n.boundingBox())!;
        const right = await editor(page).evaluate((el) => el.getBoundingClientRect().right);
        const t = await line(page, 2).evaluate((el) => {
          const first = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
          const r = document.createRange();
          r.setStart(first, 0);
          r.setEnd(first, 1);
          const b = r.getClientRects()[0];
          return { top: b.top, height: b.height };
        });
        return [ends.x1 - (right + 6), ends.y1 - (t.top + t.height / 2), ends.x2 - c.x, ends.y2 - (c.y + 17)].every((d) => Math.abs(d) <= 2);
      })
      .toBe(true);

    await expect.poll(async () => (await fileOf(page)).drafts[0].notes).toEqual([
      expect.objectContaining({ element: false, from: [2, 0], to: [2, 22], quote: "Rain on the windscreen", body: [text("Shoot it through the glass.")] }),
    ]);

    await line(page, 7).click();
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-note": 1 }));
    await expect(page.locator(".note-lines .note-line")).not.toHaveClass(/active/);
  });

  test("on a whole element: Ctrl+Alt+N with nothing selected (no button beside every line); it stays on all of it as it's written", async ({ app: page }) => {
    await openScript(page);
    const long = sampleScript()[7].text.length;
    await line(page, 7).hover();
    await expect(page.getByRole("button", { name: "A note on this action" })).toHaveCount(0);
    await line(page, 7).click();
    await page.keyboard.press("Control+Alt+n");
    await expect(page.getByRole("article", { name: "New note" })).toBeVisible();
    await page.keyboard.type("A laundromat in Margate.");
    await page.keyboard.press("Control+Enter");
    await expect.poll(async () => (await fileOf(page)).drafts[0].notes[0]).toMatchObject({ element: true, from: [7, 0], to: [7, long] });

    await line(page, 7).click({ position: { x: 2, y: 4 } });
    await page.keyboard.press("Home");
    await page.keyboard.type("Wet. ");
    await expect.poll(async () => (await fileOf(page)).drafts[0].notes[0]).toMatchObject({ from: [7, 0], to: [7, long + 5] });

    await line(page, 6).click();
    await page.keyboard.press("Control+Alt+n");
    await expect(page.getByRole("article", { name: "New note" })).toBeVisible();
    await page.keyboard.type("Wet the street down.");
    await page.keyboard.press("Control+Enter");
    await expect(noteCard(page)).toHaveCount(2);
    await expect(page.locator(".note-lines .note-line")).toHaveCount(2);
    await expect.poll(async () => (await fileOf(page)).drafts[0].notes.map((x: Note) => [x.element, x.from, x.to])).toEqual([
      [true, [7, 0], [7, long + 5]],
      [true, [6, 0], [6, sampleScript()[6].text.length]],
    ]);
  });

  test("edited, or commented on, from its ⋯: the keyboard's back there after, saved or not", async ({ app: page }) => {
    await openScript(page);
    await note(page, 2, 0, 22, "Shoot it through the glass.");
    const n = noteCard(page);
    const more = n.getByRole("button", { name: "More for this note" });
    const choose = async (item: string) => {
      await more.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menuitem", { name: item }).focus();
      await page.keyboard.press("Enter");
    };
    await choose("Edit");
    await expect(n.getByRole("textbox", { name: "Note" })).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(" Rain on it.");
    await page.keyboard.press("Control+Enter");
    await expect(said(n)).toHaveText("Shoot it through the glass. Rain on it.");
    await expect(more).toBeFocused();
    await choose("Edit");
    await expect(n.getByRole("textbox", { name: "Note" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await choose("Comment");
    await expect(page.getByRole("article", { name: "New comment" }).getByRole("textbox", { name: "Comment" })).toBeFocused();
    await page.keyboard.type("Love it.");
    await page.keyboard.press("Control+Enter");
    await expect(said(card(page))).toHaveText("Love it.");
    await expect(more).toBeFocused();
  });

  test("can be commented on, from its ⋯: the comment just under it; deleting the note, once you say so, deletes both, which Ctrl+Z takes back", async ({ app: page }) => {
    await openScript(page);
    await note(page, 2, 0, 22, "Shoot it through the glass.");
    const n = noteCard(page);
    await n.getByRole("button", { name: "More for this note" }).click();
    await expect(page.getByRole("menuitem")).toHaveText(["Edit", "Comment", "Delete"]);
    await page.getByRole("menuitem", { name: "Comment" }).click();
    const writing = page.getByRole("article", { name: "New comment" });
    await expect(writing.locator(".comment-on-note")).toHaveText("On a note: Shoot it through the glass.");
    await expect(writing.getByRole("textbox", { name: "Comment" })).toBeFocused();
    await page.keyboard.type("Love it.");
    await page.keyboard.press("Control+Enter");

    const c = card(page);
    await expect(said(c)).toHaveText("Love it.");
    await expect(n.getByRole("button", { name: "Comments on this note: 1" })).toBeVisible();
    await expect
      .poll(async () => {
        const under = (await n.boundingBox())!;
        return Math.abs((await c.boundingBox())!.y - (under.y + under.height + 8));
      })
      .toBeLessThan(2);
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-note-active": 1 }));
    await expect.poll(async () => (await fileOf(page)).drafts[0].comments).toHaveLength(1);
    const saved = await fileOf(page);
    expect(saved.drafts[0].comments).toEqual([expect.objectContaining({ note: saved.drafts[0].notes[0].id, quote: "", body: [text("Love it.")] })]);

    await n.getByRole("button", { name: "More for this note" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await answer(page, "Delete this note?", "The comment on it goes too. Ctrl+Z puts them back.", "Delete note");
    await expect(n).toHaveCount(0);
    await expect(c).toHaveCount(0);
    await expect.poll(async () => (await fileOf(page)).drafts[0].notes).toEqual([]);

    await line(page, 0).click();
    await page.keyboard.press("Control+z");
    await expect(said(n)).toHaveText("Shoot it through the glass.");
    await expect(said(c)).toHaveText("Love it.");
  });

  test("a comment on a note, with the notes hidden, is level with where the note is now", async ({ app: page }) => {
    await openScript(page);
    await note(page, 7, 0, 12, "Strip lights: green.");
    await noteCard(page).getByRole("button", { name: "More for this note" }).click();
    await page.getByRole("menuitem", { name: "Comment" }).click();
    await page.keyboard.type("Love it.");
    await page.keyboard.press("Control+Enter");
    await expect(said(card(page))).toHaveText("Love it.");
    // Lines put in above the note: it goes down with its text.
    await line(page, 2).click();
    await page.keyboard.press("End");
    for (const more of ["One.", "Two.", "Three."]) {
      await page.keyboard.press("Enter");
      await page.keyboard.type(more);
    }
    await expect(line(page, 10)).toHaveText(sampleScript()[7].text);
    await notesButton(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show notes" }).click();
    await expect(noteCard(page)).toHaveCount(0);
    await expect.poll(async () => Math.abs((await card(page).boundingBox())!.y - (await line(page, 10).boundingBox())!.y)).toBeLessThan(2);
  });

  test("Show notes off hides them, their lines and their marks; comments stay", async ({ app: page }) => {
    await openScript(page);
    await note(page, 2, 0, 22, "Shoot it through the glass.");
    await comment(page, 5, 0, 4, "Who?");
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-note": 1, "scenery-comment-active": 1 }));
    await notesButton(page).click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Show notes" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("menuitemcheckbox", { name: "Show notes" }).click();
    await expect(page.locator(".note-margin")).toHaveCount(0);
    await expect(page.locator(".note-lines .note-line")).toHaveCount(0);
    await expect.poll(() => highlights(page)).toEqual(marks({ "scenery-comment-active": 1 }));
    await expect(card(page)).toHaveCount(1);
    await expect(notesButton(page)).toHaveAccessibleName("Notes: 1 note");
  });
});

test.describe("beside the page", () => {
  /** How far a card's top is from the top of line `i`, which it's on. */
  const off = async (page: Page, c: Locator, i: number) => Math.abs((await c.boundingBox())!.y - (await line(page, i).boundingBox())!.y);
  /** The space between each card and the next down the margin. */
  const gaps = (page: Page) =>
    margin(page).evaluate((el) => {
      const cards = Array.from(el.children, (c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
      return cards.slice(1).map((c, i) => Math.round(c.top - cards[i].bottom));
    });

  test("one's picked out at a time, a note or a comment, and it's level with its text: the other makes room", async ({ app: page }) => {
    await openScript(page);
    await note(page, 2, 0, 22, "Shoot it through the glass.");
    await comment(page, 2, 24, 34, "How old?"); // on the same line
    const [n, c] = [noteCard(page), card(page)];
    await expect.poll(() => off(page, c, 2)).toBeLessThan(2);

    await n.click({ position: { x: 60, y: 14 } });
    await expect(n).toHaveClass(/active/);
    await expect(c).not.toHaveClass(/active/);
    await expect.poll(() => off(page, n, 2)).toBeLessThan(2);
    await expect.poll(() => gaps(page)).toEqual([8]);

    await c.click({ position: { x: 60, y: 14 } });
    await expect(c).toHaveClass(/active/);
    await expect(n).not.toHaveClass(/active/);
    await expect.poll(() => off(page, c, 2)).toBeLessThan(2);
    await expect.poll(() => gaps(page)).toEqual([8]);
  });

  test("many on one line: the one being written is level with it, the others round it; one down the pile clicked, it and its text are in sight", async ({ app: page }) => {
    await openScript(page);
    for (let i = 0; i < 7; i++) {
      await select(page, 2, 0, 22);
      await page.keyboard.press("Control+Alt+m");
      await page.keyboard.type(`${i}: which city? One detail would place us, and then we'd know where the coast is.`);
      await expect.poll(() => off(page, page.getByRole("article", { name: "New comment" }), 2)).toBeLessThan(2);
      await page.keyboard.press("Control+Enter");
      await expect(card(page)).toHaveCount(i + 1);
    }
    // None picked out, they go down from the line in turn: the last a good way from it.
    await line(page, 9).click();
    await expect.poll(() => off(page, card(page).last(), 2)).toBeGreaterThan(400);
    await expect.poll(() => gaps(page)).toEqual(Array(6).fill(8));

    const scroller = page.locator(".script-scroll");
    /** How far line 2 is below the top of what's in sight. */
    const inSight = async () => (await line(page, 2).boundingBox())!.y - (await scroller.boundingBox())!.y;
    await scroller.evaluate((s) => (s.scrollTop += 400));
    await expect.poll(inSight).toBeLessThan(0);
    await card(page).last().click({ position: { x: 60, y: 14 } });
    await expect.poll(inSight).toBeGreaterThan(0);
    await expect.poll(() => off(page, card(page).last(), 2)).toBeLessThan(2);
  });

  test("what's being written stays in sight as it grows, down to its buttons", async ({ app: page }) => {
    await openScript(page);
    await comment(page, 49, 0, 3, "Cut this?");
    await line(page, 47).click();
    const c = card(page);
    await expect(c).not.toHaveClass(/active/);
    // Its card just in sight, at the window's foot.
    await page.locator(".script-scroll").evaluate((s) => {
      s.scrollTop += document.querySelector(".comment-card")!.getBoundingClientRect().bottom - s.getBoundingClientRect().bottom + 4;
    });
    await c.click({ position: { x: 60, y: 14 } });
    const reply = c.getByRole("textbox", { name: "Reply" });
    await expect(reply).toBeInViewport({ ratio: 1 });
    await reply.click();
    const post = c.getByRole("button", { name: "Reply", exact: true });
    await expect(post).toBeInViewport({ ratio: 1 });
    for (let i = 0; i < 6; i++) {
      await page.keyboard.type("Or later.");
      await page.keyboard.press("Enter");
    }
    await expect(post).toBeInViewport({ ratio: 1 });
  });

  test("pointing at a card marks what it's on, and a note's line, as picking it out does; its ⋯ is there while it's pointed at, picked out or has the keyboard", async ({ app: page }) => {
    await openScript(page);
    await note(page, 2, 0, 22, "Shoot it through the glass.");
    await comment(page, 7, 0, 12, "Which colour?");
    const [n, c] = [noteCard(page), card(page)];
    const pointed = () => page.evaluate(() => ["scenery-note-pointed", "scenery-comment-pointed"].map((m) => CSS.highlights.get(m)?.size ?? 0));
    const more = c.getByRole("button", { name: "More for this comment" });
    await expect(more).toHaveCSS("opacity", "1"); // just written, it's picked out
    await line(page, 9).click();
    await expect(more).toHaveCSS("opacity", "0");
    expect(await pointed()).toEqual([0, 0]);

    await c.hover();
    await expect.poll(pointed).toEqual([0, 1]);
    await expect(more).toHaveCSS("opacity", "1");
    await n.hover();
    await expect.poll(pointed).toEqual([1, 0]);
    await expect(page.locator(".note-lines .note-line")).toHaveClass(/pointed/);
    await expect(more).toHaveCSS("opacity", "0");
    await line(page, 9).hover();
    await expect.poll(pointed).toEqual([0, 0]);
    await expect(page.locator(".note-lines .note-line")).not.toHaveClass(/pointed/);

    await more.focus();
    await expect(more).toHaveCSS("opacity", "1");
  });

  test("a dozen of each counted, on one of two drafts, the toolbar still says everything on one row in a window 1366 across", async ({ app: page }) => {
    const b = sampleBoard();
    const [d] = b.drafts;
    const on = { from: { line: 2, offset: 0 }, to: { line: 2, offset: 4 }, quote: "Rain", body: [{ type: "text" as const, text: "Hm." }] };
    const ids = Array.from({ length: 12 }, (_, i) => i);
    const notes = ids.map((i): Note => ({ id: `n${i}`, element: false, ...on }));
    const comments = ids.map((i): Comment => ({ id: `k${i}`, by: "p_len", at: "2026-12-20T10:00:00.000Z", note: null, status: "open", replies: [], ...on }));
    const drafts = [{ ...d, notes, comments }, { ...d, id: "d_two", name: "Draft 2" }];
    await writeFile(page, "Crowded.scenery", serialize({ ...b, drafts, people: { p_len: { name: "Guest" } } }, { ...DEFAULT_VIEW, draft: d.id }));
    await controls(page, { open: "Crowded.scenery" });
    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /Open project/ }).click();
    await expectOpened(page, "Crowded.scenery");
    await openScript(page);
    await expect(commentsButton(page)).toHaveAccessibleName("Comments: 12 open");
    await expect(notesButton(page)).toHaveAccessibleName("Notes: 12 notes");
    await expect(page.getByRole("button", { name: "Next draft" })).toBeVisible();

    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page.locator(".script-toolbar")).toHaveAttribute("data-fit", "full");
    expect((await box(page, ".script-toolbar")).height).toBeLessThan(48);
  });
});

test.describe("drafts", () => {
  test("New draft: a copy of the one being worked on, its notes and open comments too; each its own; saved with the project", async ({ app: page }) => {
    await openScript(page);
    await expect(draftName(page)).toHaveText("Draft 1");
    await expect(page.getByRole("button", { name: "Previous draft" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Next draft" })).toBeDisabled();
    await note(page, 7, 0, 12, "Strip lights: green.");
    await comment(page, 2, 0, 4, "How hard?");
    await comment(page, 5, 0, 4, "Dealt with");
    await card(page).filter({ hasText: "Dealt with" }).getByRole("button", { name: "More for this comment" }).click();
    await page.getByRole("menuitem", { name: "Resolve" }).click();

    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "New draft", exact: true }).click();
    await expect(draftName(page)).toHaveText("Draft 2");
    await expect(editor(page)).toBeFocused();
    await expect(card(page)).toHaveText(/How hard\?/); // the open one came; the resolved one didn't
    await expect(card(page)).toHaveCount(1);
    await expect(card(page, "Resolved comment")).toHaveCount(0);
    await expect(said(noteCard(page))).toHaveText("Strip lights: green.");

    await line(page, 5).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Twice.");
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(draftName(page)).toHaveText("Draft 1");
    await expect(line(page, 5)).toHaveText("Ruth smiles at nothing. She plays it again.");
    await page.keyboard.press("Control+z"); // Draft 1's own history: the resolve
    await expect(card(page)).toHaveCount(2);

    await page.locator(".draft-name").click();
    await expect(page.getByRole("menuitemradio")).toHaveText(["Draft 1", "Draft 2"]); // their names, and that's all
    await expect(page.getByRole("menuitemradio", { name: /Draft 1/ })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("menuitemradio", { name: /Draft 2/ }).click();
    await expect(line(page, 5)).toHaveText("Ruth smiles at nothing. She plays it again. Twice.");

    await expect.poll(async () => (await fileOf(page)).drafts.map((d: Draft) => d.name)).toEqual(["Draft 1", "Draft 2"]);
    await expect.poll(async () => fileOf(page).then((f) => f.drafts.findIndex((d: Draft) => d.id === f.view.draft))).toBe(1);
    const saved = await fileOf(page);
    expect(saved.drafts[1].comments.map((c: Comment) => c.body)).toEqual([[text("How hard?")]]);
    expect(saved.drafts[1].comments[0].id).not.toBe(saved.drafts[0].comments[0].id);
    expect(saved.drafts[1].notes.map((n: Note) => n.body)).toEqual([[text("Strip lights: green.")]]);
    expect(saved.drafts[1].notes[0].id).not.toBe(saved.drafts[0].notes[0].id);
    expect(saved.drafts[0].script[5].text).toBe("Ruth smiles at nothing. She plays it again.");
  });

  test("renamed, and deleted once you say so; the last one can't be, or be compared", async ({ app: page }) => {
    await openScript(page);
    await page.locator(".draft-name").click();
    await expect(page.getByRole("menuitem", { name: "Delete draft…" })).toBeDisabled();
    await expect(page.getByRole("menuitem", { name: "Compare drafts…" })).toBeDisabled();
    await page.getByRole("menuitem", { name: "New draft", exact: true }).click();

    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Rename draft…" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename draft" });
    await expect(dialog.getByLabel("Name")).toBeFocused();
    await page.keyboard.type("Producer's pass");
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(draftName(page)).toHaveText("Producer's pass");

    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Delete draft…" }).click();
    await answer(page, "Delete “Producer's pass”?", "This can't be undone.", "Delete draft");
    await expect(draftName(page)).toHaveText("Draft 1");
    await expect.poll(async () => (await fileOf(page)).deleted).toHaveLength(1);
    expect((await fileOf(page)).drafts).toHaveLength(1);
  });

  test("Import new draft… makes a new draft at the end, even from a locked one, and leaves the one worked on as it was", async ({ app: page }) => {
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "New draft", exact: true }).click();
    await page.locator(".draft-name").click();
    await page.getByRole("menuitemcheckbox", { name: "Lock draft" }).click();
    await writeFile(page, "Diner.fountain", "INT. DINER - NIGHT\n\nRain on the windows.\n");
    await controls(page, { open: "Diner.fountain" });
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect.poll(() => lines(page)).toEqual([
      ["scene", "INT. DINER - NIGHT"],
      ["action", "Rain on the windows."],
    ]);
    await expect(draftName(page)).toHaveText("Diner");
    await expect.poll(async () => (await fileOf(page)).drafts.map((d: Draft) => d.name)).toEqual(["Draft 1", "Draft 2", "Diner"]);
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(draftName(page)).toHaveText("Draft 2");
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
  });
});

test.describe("importing a draft", () => {
  const AT = "2026-12-20T10:00:00.000Z";
  const LEN_COMMENT: Comment = {
    id: "k_len",
    by: "p_len",
    at: AT,
    note: null,
    from: { line: 5, offset: 0 },
    to: { line: 5, offset: 4 },
    quote: "Ruth",
    body: [{ type: "text", text: "Love this line." }],
    status: "open",
    replies: [],
  };
  const LEN_NOTE: Note = {
    id: "n_len",
    element: true,
    from: { line: 7, offset: 0 },
    to: { line: 7, offset: sampleScript()[7].text.length },
    quote: sampleScript()[7].text,
    body: [{ type: "text", text: "The laundromat on Kings Road." }],
  };
  /** Another copy of the sample project, its draft changed by `change`. */
  const copy = (change: (d: Draft) => Draft): Board => {
    const b = sampleBoard();
    return { ...b, drafts: [change(b.drafts[0])], people: { p_len: { name: "Guest" } } };
  };

  test("from a copy of the project sent back, the same draft as here: a new draft all the same, with its notes and comments; the draft here as it was; Ctrl+Z takes it out", async ({ app: page }) => {
    await openScript(page);
    await writeFile(page, "Back from Len.scenery", serialize(copy((d) => ({ ...d, notes: [LEN_NOTE], comments: [LEN_COMMENT] })), DEFAULT_VIEW));
    await controls(page, { open: "Back from Len.scenery" });

    // Its one draft comes straight in: nothing to choose.
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect(draftName(page)).toHaveText("Draft 1 (Back from Len)");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(said(card(page))).toHaveText("Love this line.");
    await expect(said(noteCard(page))).toHaveText("The laundromat on Kings Road.");
    await expect(page.locator(".banner")).toContainText("Imported “Back from Len.scenery” as a new draft, “Draft 1 (Back from Len)”. Ctrl+Z on the Script tab takes it back.");
    await expect.poll(async () => (await fileOf(page)).drafts.map((d: Draft) => d.name)).toEqual(["Draft 1", "Draft 1 (Back from Len)"]);
    const file = await fileOf(page);
    expect(file.drafts[0].comments).toEqual([]);
    expect(file.drafts[0].notes).toEqual([]);
    // Ids of its own: nothing shares one with what's here.
    expect(file.drafts[1].comments.map((c: Comment) => c.id)).not.toContain("k_len");
    expect(file.drafts[1].notes).toHaveLength(1);

    await line(page, 0).click();
    await page.keyboard.press("Control+z");
    await expect(draftName(page)).toHaveText("Draft 1");
    await expect(card(page)).toHaveCount(0);
    await expect(noteCard(page)).toHaveCount(0);
    await expect.poll(async () => (await fileOf(page)).drafts).toHaveLength(1);
  });

  test("a draft changed there comes in as a new draft, with its comments", async ({ app: page }) => {
    const changed = (l: ScriptLine, i: number) => (i === 5 ? { ...l, text: "Ruth smiles. She plays it again, louder." } : l);
    await writeFile(page, "Len's pass.scenery", serialize(copy((d) => ({ ...d, script: d.script.map(changed), comments: [LEN_COMMENT] })), DEFAULT_VIEW));
    await controls(page, { open: "Len's pass.scenery" });
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();

    await expect(page.getByRole("tab", { name: "Script" })).toHaveAttribute("aria-selected", "true");
    await expect(draftName(page)).toHaveText("Draft 1 (Len's pass)");
    await expect(page.locator(".banner")).toContainText("Imported “Len's pass.scenery” as a new draft, “Draft 1 (Len's pass)”.");
    await expect(line(page, 5)).toHaveText("Ruth smiles. She plays it again, louder.");
    await expect(said(card(page))).toHaveText("Love this line.");
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(draftName(page)).toHaveText("Draft 1");
    await expect(line(page, 5)).toHaveText("Ruth smiles at nothing. She plays it again.");
    await expect(card(page)).toHaveCount(0);
  });

  test("from a file of several drafts: which of them, all to begin with, and how many", async ({ app: page }) => {
    const b = sampleBoard();
    const at = (d: Draft, id: string, name: string, text: string): Draft => ({ ...d, id, name, made: AT, script: d.script.map((l, i) => (i === 5 ? { ...l, text } : l)) });
    const theirs: Board = {
      ...b,
      drafts: [{ ...b.drafts[0], comments: [LEN_COMMENT] }, at(b.drafts[0], "d_two", "Draft 2", "Ruth laughs."), at(b.drafts[0], "d_three", "Polish", "Ruth hums.")],
      people: { p_len: { name: "Guest" } },
    };
    await writeFile(page, "Len.scenery", serialize(theirs, DEFAULT_VIEW));
    await controls(page, { open: "Len.scenery" });
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    const dialog = page.getByRole("dialog", { name: "Import from “Len.scenery”" });
    // Each as a new draft: the name it gets here, if a draft has its own, and what's on it.
    await expect(dialog.locator(".import-list li")).toHaveText(["Draft 1 as “Draft 1 (Len)” · 1 comment", "Draft 2", "Polish"]);
    const all = dialog.getByRole("checkbox", { name: "All 3 drafts" });
    await expect(all).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Import 3 drafts" })).toBeEnabled();
    // One left out: not all, and one fewer.
    await dialog.getByRole("checkbox", { name: /^Polish/ }).uncheck();
    await expect(all).not.toBeChecked();
    expect(await all.evaluate((el) => (el as HTMLInputElement).indeterminate)).toBe(true);
    // None, then all again.
    await all.click();
    await expect(dialog.locator(".import-list input:checked")).toHaveCount(3);
    await all.click();
    await expect(dialog.locator(".import-list input:checked")).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Import" })).toBeDisabled();
    await dialog.getByRole("checkbox", { name: /^Draft 1/ }).check();
    await dialog.getByRole("checkbox", { name: /^Draft 2/ }).check();
    await dialog.getByRole("button", { name: "Import 2 drafts" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".banner")).toContainText("Imported 2 drafts from “Len.scenery”. Ctrl+Z on the Script tab takes it back.");
    await expect(draftName(page)).toHaveText("Draft 1 (Len)");
    await expect.poll(async () => (await fileOf(page)).drafts.map((d: Draft) => d.name)).toEqual(["Draft 1", "Draft 1 (Len)", "Draft 2"]);
    const file = await fileOf(page);
    expect(file.drafts[0].comments).toEqual([]);
    expect(file.drafts[1].comments.map((c: Comment) => c.body)).toEqual([LEN_COMMENT.body]);
  });

  test("long names with nowhere to break, as files' often are, stay in their boxes: the dialog's, the notice's and a tooltip's", async ({ app: page }) => {
    const long = "The_Last_Fare_third_draft_with_the_producer's_notes_and_the_director's_too_FINAL_v2";
    const over = (box: string) => page.locator(box).evaluate((el) => el.scrollWidth - el.clientWidth);
    const b = sampleBoard();
    await writeFile(page, `${long}.scenery`, serialize({ ...b, drafts: [{ ...b.drafts[0], id: "d_two", name: "Draft 2" }, { ...b.drafts[0], id: "d_long", name: long }] }, DEFAULT_VIEW));
    await controls(page, { open: `${long}.scenery` });
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect(page.locator(".import-list")).toContainText(long);
    expect(await over(".modal")).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Import 2 drafts" }).click();

    await expect(page.locator(".banner")).toContainText(long);
    expect(await over(".banner")).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Next draft" }).hover();
    await expect(page.getByRole("tooltip")).toHaveText(`On to ${long}`);
    expect(await over(".tooltip")).toBeLessThanOrEqual(0);
  });
});

test.describe("comparing drafts", () => {
  const NEW_SCENE: ScriptLine[] = [
    { type: "scene", text: "EXT. COAST ROAD - DAWN" },
    { type: "action", text: "The taxi crests a hill. Below, the sea." },
  ];
  /** The sample with a second draft: scene 1 rewritten, scene 4 cut, a new scene at the end. */
  function twoDrafts(): Board {
    const b = sampleBoard();
    const one = b.drafts[0];
    const script = one.script.map((l, i) => (i === 5 ? { ...l, text: "Ruth smiles. She plays it again, louder." } : l)).filter((_, i) => i < 22 || i > 28);
    return { ...b, drafts: [one, { ...one, id: "d2", name: "Draft 2", script: [...script, ...NEW_SCENE] }] };
  }

  /** Open a project with two drafts, and compare them from the drafts menu. */
  async function compare(page: Page) {
    await writeFile(page, "Two drafts.scenery", serialize(twoDrafts(), DEFAULT_VIEW));
    await controls(page, { open: "Two drafts.scenery" });
    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /Open project/ }).click();
    await expectOpened(page, "Two drafts.scenery");
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitem", { name: "Compare drafts…" }).click();
    return page.getByRole("dialog", { name: "Compare drafts" });
  }

  test("side by side, scene by scene: what's rewritten, new or cut says so, line against line; scenes the same are folded; Esc closes it", async ({ app: page }) => {
    needsClipboard(page);
    const dialog = await compare(page);
    await expect(dialog.getByRole("combobox", { name: "Older" })).toHaveValue("d1");
    await expect(dialog.getByRole("combobox", { name: "Newer" })).toHaveValue("d2");
    await expect(dialog.locator(".compare-summary")).toHaveText("Scenes: 1 rewritten, 1 new, 1 cut");

    const one = dialog.getByRole("region", { name: "Scene 1 · Rewritten" });
    const row = one.locator(".compare-row.changed");
    await expect(row.locator(".compare-cell.old")).toHaveText("Ruth smiles at nothing. She plays it again.");
    await expect(row.locator(".compare-cell.new")).toHaveText("Ruth smiles. She plays it again, louder.");
    // Line against line: the same lines level on both sides.
    expect(await one.locator(".compare-row.same").first().evaluate((r) => r.children[0].getBoundingClientRect().top === r.children[1].getBoundingClientRect().top)).toBe(true);

    const cut = dialog.getByRole("region", { name: "Scene 4 · Cut" });
    await expect(cut.locator(".compare-cell.old .ln").first()).toHaveText("INT. DISPATCH OFFICE - NIGHT");
    await expect(cut.locator(".compare-omitted")).toHaveText("OMITTED");
    const added = dialog.getByRole("region", { name: "Scene 7 · New" });
    expect(await linesIn(added.locator(".compare-cell.new"))).toEqual(NEW_SCENE.map((l) => [l.type, l.text]));

    await expect(dialog.locator(".compare-fold")).toHaveText(["Scenes 2–3: the same in both", "Scenes 4–6: the same in both"]);
    // Unfolded with the keyboard, it's on the first of them.
    await dialog.locator(".compare-fold").first().focus();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("region", { name: "Scene 2", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Copy scene 2 of the older draft" })).toBeFocused();

    // A scene copied from either side pastes into the script as script.
    await added.getByRole("button", { name: "Copy scene 7 of the newer draft" }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(editor(page)).toBeFocused();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+v");
    expect((await lines(page)).slice(-3)).toEqual([["transition", "CUT TO:"], ...NEW_SCENE.map((l) => [l.type, l.text])]);
  });

  test("lines selected on one side copy as script, elements and all", async ({ app: page }) => {
    needsClipboard(page);
    const dialog = await compare(page);
    const one = dialog.getByRole("region", { name: "Scene 1 · Rewritten" });
    // Frank's voice note, on the newer side.
    await one.locator(".compare-cell.new .ln").first().click();
    const speech = "Don't wait up, love. Back by two. Three at the latest.";
    await select(page, 2, 0, speech.length, 3, '.compare-scene[aria-label="Scene 1 · Rewritten"] .compare-cell.new');
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+v");
    expect((await lines(page)).slice(-2)).toEqual([
      ["character", "FRANK (V.O.)"],
      ["dialogue", speech],
    ]);
  });
});

test.describe("bold, italic and underline; finding; a locked draft", () => {
  test("Ctrl+B, Ctrl+I and Ctrl+U mark what's selected, saved with the project; typed on, the mark carries on; Ctrl+B with nothing selected turns it off for what's typed next", async ({ app: page }) => {
    await openScript(page);
    await select(page, 2, 0, 4); // "Rain"
    await page.keyboard.press("Control+b");
    const bold = line(page, 2).locator(".mark-b");
    await expect(bold).toHaveText("Rain");
    await expect(bold).toHaveCSS("font-weight", "700");
    await page.keyboard.press("Control+i");
    await expect(line(page, 2).locator(".mark-b.mark-i")).toHaveText("Rain");
    await expect.poll(async () => (await fileOf(page)).drafts[0].script[2].style?.slice(0, 5)).toBe("33330");

    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("y");
    await expect(line(page, 2).locator(".mark-b.mark-i")).toHaveText("Rainy");
    await page.keyboard.press("Control+b");
    await page.keyboard.type("!");
    await expect(line(page, 2).locator(".mark-i:not(.mark-b)")).toHaveText("!");
    await expect(line(page, 2)).toHaveText(/^Rainy! on the windscreen/);
    await expect.poll(async () => (await fileOf(page)).drafts[0].script[2].style?.slice(0, 7)).toBe("3333320");

    await select(page, 2, 7, 9); // "on"
    await page.keyboard.press("Control+u");
    await expect(line(page, 2).locator(".mark-u")).toHaveText("on");
    await expect(line(page, 2).locator(".mark-u")).toHaveCSS("text-decoration-line", "underline");

    // A line's only bold, deleted and typed over: plain, as it's saved (whatever the browser would carry over).
    await select(page, 7, 0, 3);
    await page.keyboard.press("Control+b");
    await expect(line(page, 7).locator(".mark-b")).toHaveCount(1);
    await page.keyboard.press("Backspace");
    await page.keyboard.type("Z");
    await expect(line(page, 7)).toHaveText(`Z${sampleScript()[7].text.slice(3)}`);
    await expect(line(page, 7).locator(":scope *:not(.page-turn):not(br)")).toHaveCount(0);
    await expect.poll(async () => (await fileOf(page)).drafts[0].script[7]).toEqual({ type: "action", text: "Z" + sampleScript()[7].text.slice(3) });

    // Turned on with nothing selected, it's for what's typed there, not once something's been deleted:
    // though keys come faster than the browser says that the caret's moved (it's kept from saying so here).
    await page.evaluate(() => document.addEventListener("selectionchange", (e) => e.stopImmediatePropagation(), true));
    await page.keyboard.press("Control+b");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("Why");
    await expect(line(page, 7)).toHaveText(`Why${sampleScript()[7].text.slice(3)}`);
    await expect(line(page, 7).locator(".mark-b")).toHaveCount(0);
  });

  test("a spelling correction in a line with something bold in it replaces the word it's for, wherever the caret is", async ({ app: page }) => {
    await openScript(page);
    await select(page, 2, 0, 4); // "Rain"
    await page.keyboard.press("Control+b");
    await select(page, 2, 2, 2);
    const text = sampleScript()[2].text;
    // As a browser's spell checker sends it: the word in the event's range, not the selection.
    await page.evaluate(
      ([from, to]) => {
        const ln = document.querySelectorAll(".script-text .ln")[2];
        const at = (offset: number): [Text, number] => {
          const walk = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT);
          let t = walk.nextNode() as Text;
          while (offset > t.length) {
            offset -= t.length;
            t = walk.nextNode() as Text;
          }
          return [t, offset];
        };
        const [startContainer, startOffset] = at(from);
        const [endContainer, endOffset] = at(to);
        const range = new StaticRange({ startContainer, startOffset, endContainer, endOffset });
        ln.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertReplacementText", data: "windshield", targetRanges: [range], bubbles: true, cancelable: true }));
      },
      [text.indexOf("windscreen"), text.indexOf("windscreen") + "windscreen".length] as const,
    );
    await expect(line(page, 2)).toHaveText(text.replace("windscreen", "windshield"));
    await expect(line(page, 2).locator(".mark-b")).toHaveText("Rain");
  });

  test("Ctrl+F finds in the script: how many, Enter for the next, Shift+Enter back; Esc selects the one it's on", async ({ app: page }) => {
    await openScript(page);
    const count = sampleScript().reduce((n, l) => n + l.text.toLowerCase().split("taxi").length - 1, 0);
    expect(count).toBeGreaterThan(2);
    await line(page, 0).click();
    await page.keyboard.press("Control+f");
    const find = page.getByRole("searchbox", { name: "Find" });
    await expect(find).toBeFocused();
    await page.keyboard.type("taxi");
    const counted = page.locator(".find-count");
    await expect(counted).toHaveText(`1 of ${count}`);
    const marked = () => page.evaluate(() => [CSS.highlights.get("scenery-find")?.size ?? 0, CSS.highlights.get("scenery-find-current")?.size ?? 0]);
    await expect.poll(marked).toEqual([count - 1, 1]);
    // Left open while the cards are looked at, it has them marked on coming back.
    await page.getByRole("tab", { name: "Cards" }).click();
    await expect.poll(marked).toEqual([0, 0]);
    await openScript(page);
    await expect(counted).toHaveText(`1 of ${count}`);
    await expect.poll(marked).toEqual([count - 1, 1]);
    await find.click();
    await page.keyboard.press("Enter");
    await expect(counted).toHaveText(`2 of ${count}`);
    await page.keyboard.press("Shift+Enter");
    await expect(counted).toHaveText(`1 of ${count}`);
    // ↓ and ↑ clicked, it's still the box that has the keyboard: another word goes there, not over the script.
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(counted).toHaveText(`2 of ${count}`);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("taxi");
    await expect(find).toHaveValue("taxi");
    expect((await lines(page)).map(([type, text]) => ({ type, text }))).toEqual(sampleScript().map(({ type, text }) => ({ type, text })));
    await expect(counted).toHaveText(`1 of ${count}`);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(counted).toHaveText(`${count} of ${count}`);
    await page.getByRole("button", { name: "Next", exact: true }).click();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("search", { name: "Find in the script" })).toHaveCount(0);
    await expect(editor(page)).toBeFocused();
    expect(await page.evaluate(() => getSelection()!.toString())).toBe("TAXI");
    await expect.poll(() => page.evaluate(() => CSS.highlights.get("scenery-find")?.size ?? 0)).toBe(0);

    // What's selected is what's looked for. Esc closes it from its buttons too.
    await page.keyboard.press("Control+f");
    await expect(find).toHaveValue("TAXI");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(find).toHaveCount(0);
    await page.keyboard.press("Control+f");
    await find.fill("zebra crossing");
    await expect(counted).toHaveText("Not found");

    // Left open, it isn't there in the next project.
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "New project" }).click();
    await expect(page.locator(".board-title")).toHaveText("Untitled");
    await expect(editor(page)).toBeVisible();
    await expect(find).toHaveCount(0);
  });

  test("nothing found, Esc goes back to where the caret was, straight after typing too", async ({ app: page }) => {
    await openScript(page);
    // Keys come faster than the browser says that the caret's moved: it's kept from saying so here.
    await page.evaluate(() => document.addEventListener("selectionchange", (e) => e.stopImmediatePropagation(), true));
    await line(page, 0).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" OR S");
    await page.keyboard.press("Control+f");
    await page.keyboard.type("zebra");
    await page.keyboard.press("Escape");
    await page.keyboard.type("O");
    await expect(line(page, 0)).toHaveText(`${sampleScript()[0].text} OR SO`);
  });

  test("the script changed so there are fewer to find, the last is the one looked at, and what Esc selects", async ({ app: page }) => {
    const last = sampleScript().map((l) => /taxi/i.test(l.text)).lastIndexOf(true);
    const count = sampleScript().reduce((n, l) => n + l.text.toLowerCase().split("taxi").length - 1, 0);
    await openScript(page);
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" Taxi");
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Control+f");
    await page.keyboard.type("taxi");
    await page.keyboard.press("Shift+Enter"); // round to the last, just typed
    const counted = page.locator(".find-count");
    await expect(counted).toHaveText(`${count + 1} of ${count + 1}`);
    await line(page, last).click();
    await page.keyboard.press("Control+z");
    await expect(counted).toHaveText(`${count} of ${count}`);
    await page.getByRole("searchbox", { name: "Find" }).click();
    await page.keyboard.press("Escape");
    await expect(line(page, last)).toHaveClass(/current/);
    expect(await page.evaluate(() => getSelection()!.toString())).toMatch(/^taxi$/i);
  });

  test("locked, a draft can only be commented on until it's unlocked; the lock is saved with the project", async ({ app: page }) => {
    await openScript(page);
    await page.locator(".draft-name").click();
    await page.getByRole("menuitemcheckbox", { name: "Lock draft" }).click();
    await expect(page.locator(".draft-name .lock-icon")).toBeVisible();
    // And in the list of drafts.
    await page.locator(".draft-name").click();
    await expect(page.getByRole("menuitemradio").first().locator(".lock-icon")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await fileOf(page)).drafts[0].locked).toBe(true);
    await expect(editor(page)).toHaveAttribute("aria-readonly", "true");
    await expect(page.getByRole("toolbar", { name: "Elements" }).getByRole("button").first()).toBeDisabled();

    await line(page, 1).click();
    await page.keyboard.press("End");
    await page.keyboard.type("XYZ");
    await page.keyboard.press("Enter");
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
    await expect(page.locator(".banner")).toContainText("This draft is locked.");

    // An accent's key (or any input method) can't be stopped: what it types goes again, the caret where it was. (Only Chrome can be made to type one.)
    if (browserOf(page) === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.imeSetComposition", { text: "´", selectionStart: 1, selectionEnd: 1 });
      await cdp.send("Input.insertText", { text: "é" });
    }
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
    await expect(line(page, 1)).toHaveClass(/current/);
    expect(await page.evaluate(() => getSelection()!.focusOffset)).toBe("INT. TAXI - NIGHT".length);

    // No notes: only comments.
    await select(page, 2, 0, 4);
    const actions = page.getByRole("toolbar", { name: "The selection" });
    await expect(actions.getByRole("button")).toHaveCount(1);
    await expect(actions.getByRole("button")).toHaveAccessibleName("Comment");
    await page.keyboard.press("Control+Alt+n");
    await expect(page.getByRole("article", { name: "New note" })).toHaveCount(0);
    await comment(page, 2, 0, 4, "Fine as it is.");
    await expect(said(card(page))).toHaveText("Fine as it is.");

    await page.locator(".draft-name").click();
    await page.getByRole("menuitemcheckbox", { name: "Lock draft" }).click();
    await expect.poll(async () => (await fileOf(page)).drafts[0].locked).toBeUndefined();
    await line(page, 1).click();
    await page.keyboard.press("End");
    await page.keyboard.type("!");
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT!");
  });
});
