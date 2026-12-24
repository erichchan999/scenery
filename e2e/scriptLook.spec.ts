// How the Script tab is laid out: its toolbar at every width, its pages, and
// what opens over them, none of which may move or cover what's being written.
// See SCOPE.md, "The Script tab", "Drafts" and "Finding text".

import type { Locator, Page } from "@playwright/test";
import { test, expect, box } from "./fixtures";
import { controls, expectOpened, needsChrome, writeFile } from "./fakeFiles";
import { DEFAULT_VIEW, serialize, type SavedView } from "../src/fileFormat";
import { sampleBoard } from "../src/sample";
import type { Board, Comment, Draft, Note } from "../src/model";
import { ELEMENT, ELEMENTS, type ElementType } from "../src/script";

const editor = (page: Page) => page.locator(".script-text");
const line = (page: Page, i: number) => page.locator(".script-text .ln").nth(i);
const toolbar = (page: Page) => page.locator(".script-toolbar");
const elements = (page: Page) => page.getByRole("toolbar", { name: "Elements" });

/** Open a project on the Script tab. */
async function open(page: Page, board: Board, view: Partial<SavedView> = {}) {
  await writeFile(page, "Look.scenery", serialize(board, { ...DEFAULT_VIEW, tab: "script", ...view }));
  await controls(page, { open: "Look.scenery" });
  await page.keyboard.press("Control+o");
  await expectOpened(page, "Look.scenery");
  await expect(editor(page)).toBeVisible();
}

/** The sample project, its draft changed. */
const withDraft = (change: Partial<Draft>): Board => {
  const b = sampleBoard();
  return { ...b, drafts: [{ ...b.drafts[0], ...change }] };
};

const LONG_NAME = "The producer's pass, with everything Len asked for in November";

const NOTE: Note = {
  id: "n1",
  element: true,
  from: { line: 7, offset: 0 },
  to: { line: 7, offset: 6 },
  quote: "Strip",
  body: [{ type: "text", text: "Sodium light." }],
};
const COMMENT: Comment = {
  id: "k1",
  by: "p1",
  at: "2026-12-20T10:00:00.000Z",
  note: null,
  from: { line: 5, offset: 0 },
  to: { line: 5, offset: 4 },
  quote: "Ruth",
  body: [{ type: "text", text: "Love this line." }],
  status: "open",
  replies: [],
};

const edges = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

test.describe("the toolbar", () => {
  test("one row says less as the window narrows: all of it at 1366, then no words by the notes and comments, then the elements' names shortened", async ({ app: page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, { ...withDraft({ notes: [NOTE], comments: [COMMENT] }), people: { p1: { name: "Guest" } } });
    const pages = page.locator(".script-pages");
    const comments = page.getByRole("button", { name: /^Comments: / });
    const parenthetical = elements(page).getByRole("button", { name: "Parenthetical" });
    const oneRow = async () => expect((await box(page, ".script-toolbar")).height).toBeLessThan(48);

    await expect(pages.locator(".long")).toBeVisible();
    await expect(comments.getByText("Comments")).toBeVisible();
    await expect(parenthetical.getByText("Parenthetical")).toBeVisible();
    await oneRow();

    await page.setViewportSize({ width: 1280, height: 768 });
    await expect(comments.getByText("Comments")).toBeHidden();
    await expect(pages.locator(".long")).toBeHidden();
    await expect(parenthetical.getByText("Parenthetical")).toBeVisible();
    await oneRow();

    await page.setViewportSize({ width: 1000, height: 700 });
    await expect(parenthetical.getByText("Parenthetical")).toBeHidden();
    await expect(parenthetical.getByText("Paren.")).toBeVisible();
    await oneRow();
    // And nothing past its end.
    const bar = await edges(toolbar(page));
    expect((await edges(toolbar(page).getByRole("button", { name: "Writing the script: help" }))).right).toBeLessThanOrEqual(bar.right);
  });

  test("a draft's long name is cut short to make room for the rest, and has what room is left over", async ({ app: page }) => {
    await open(page, withDraft({ name: LONG_NAME }));
    const name = page.locator(".draft-label");
    const cut = () => name.evaluate((e) => e.scrollWidth > e.clientWidth);
    expect(await cut()).toBe(true);
    await expect(elements(page).getByText("Parenthetical")).toBeVisible();
    expect((await box(page, ".script-toolbar")).height).toBeLessThan(48);
    const narrow = (await name.boundingBox())!.width;

    await page.setViewportSize({ width: 1920, height: 900 });
    await expect.poll(async () => (await name.boundingBox())!.width).toBeGreaterThan(narrow + 50);
    expect((await box(page, ".script-toolbar")).height).toBeLessThan(48);
  });

  test("and it makes room in a narrow side as well: the help stays on the row with it", async ({ app: page }) => {
    await page.setViewportSize({ width: 900, height: 640 });
    await open(page, withDraft({ name: LONG_NAME }), { groups: [["cards"], ["script"]] });
    const switcher = await edges(page.locator(".draft-switcher"));
    const help = await edges(page.getByRole("button", { name: "Writing the script: help" }));
    expect(help.y).toBeLessThan(switcher.bottom);
    expect(help.x).toBeGreaterThan(switcher.right);
    expect(help.right).toBeLessThanOrEqual((await edges(toolbar(page))).right);
  });

  test("on two rows, the elements have one to themselves, and Tab goes along the first and then the second", async ({ app: page }) => {
    await open(page, sampleBoard(), { groups: [["cards"], ["script"]] });
    // The first is level with the cards' toolbar beside it, and the second's under the foot of that.
    const middle = async (name: string) => {
      const b = await edges(page.getByRole("button", { name }));
      return (b.y + b.bottom) / 2;
    };
    expect(await middle("Script menu")).toBeCloseTo(await middle("Cards menu"), 1);
    const cards = await edges(page.locator(".cards-toolbar"));
    const first = await edges(page.locator(".draft-switcher"));
    const second = await edges(elements(page));
    expect(first.bottom).toBeLessThan(cards.bottom);
    expect(second.y).toBeGreaterThan(cards.bottom);
    for (const b of await elements(page).getByRole("button").all()) expect((await b.boundingBox())!.y).toBeCloseTo(second.y + 2, 0);

    await page.getByRole("button", { name: "Writing the script: help" }).focus();
    await page.keyboard.press("Tab");
    await expect(elements(page).getByRole("button", { name: "Scene" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Writing the script: help" })).toBeFocused();

    // All the way along, out of the end of it, and back in; the same however little room it has.
    const bar = page.locator(".script-toolbar");
    const fits = new Set<string | null>();
    for (const width of [1440, 1100, 860]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(bar).toHaveAttribute("data-rows", "2");
      fits.add(await bar.getAttribute("data-fit"));
      const has = () => bar.evaluate((b) => b.contains(document.activeElement));
      const where = async () => (await page.locator(":focus").boundingBox())!;
      const count = await bar.locator("button:visible:enabled").count();
      await page.getByRole("button", { name: "Script menu" }).focus();
      let was = await where();
      for (let i = 1; i < count; i++) {
        await page.keyboard.press("Tab");
        expect(await has(), `stop ${i + 1} of ${count}, ${width} across`).toBe(true);
        const now = await where();
        expect(now.y >= was.y + was.height || now.x > was.x, `after what's before it, ${width} across`).toBe(true);
        was = now;
      }
      await page.keyboard.press("Tab");
      expect(await has()).toBe(false);
      await page.keyboard.press("Shift+Tab");
      expect(await where()).toEqual(was);
    }
    expect(fits.size).toBeGreaterThan(1);
  });
});

test.describe("drafts", () => {
  const twenty = (): Board => {
    const d = sampleBoard().drafts[0];
    return { ...sampleBoard(), drafts: Array.from({ length: 20 }, (_, i) => ({ ...d, id: `x${i + 1}`, name: i === 12 ? LONG_NAME : `Draft ${i + 1}`, locked: i === 12 })) };
  };

  test("twenty: they scroll by themselves, open at the one being worked on, and what's done with it is always there under them", async ({ app: page }) => {
    await page.setViewportSize({ width: 1100, height: 620 });
    await open(page, twenty(), { draft: "x13" });
    await page.locator(".draft-name").click();
    const list = await edges(page.getByRole("group", { name: "Drafts" }));
    const current = await edges(page.getByRole("menuitemradio", { checked: true }));
    expect(current.y).toBeGreaterThanOrEqual(list.y);
    expect(current.bottom).toBeLessThanOrEqual(list.bottom);
    // Its name's cut short, but not its padlock.
    const padlock = await edges(page.getByRole("menuitemradio", { checked: true }).locator(".lock-icon"));
    expect(padlock.right).toBeLessThan(current.right);
    await expect(page.getByRole("menuitemradio", { checked: true })).toHaveAttribute("title", `${LONG_NAME} (locked)`);

    // Lines above and below it, and then the rest of the menu, all in the window.
    expect((await edges(page.getByRole("menuitemradio", { name: "Draft 12" }))).bottom).toBeGreaterThan(list.y);
    expect((await edges(page.getByRole("menuitemradio", { name: "Draft 14" }))).y).toBeLessThan(list.bottom);
    expect((await edges(page.getByRole("menuitem", { name: "Delete draft…" }))).bottom).toBeLessThan(620);

    // The keyboard reaches the far ones.
    await page.getByRole("menuitemradio", { name: "Draft 20" }).focus();
    expect((await edges(page.getByRole("menuitemradio", { name: "Draft 20" }))).bottom).toBeLessThanOrEqual(list.bottom + 1);
  });

  test("locked, the page says so however far down it's read, and its elements are only told", async ({ app: page }) => {
    await open(page, withDraft({ locked: true }));
    const padlock = page.locator(".page-locked svg");
    const view = await edges(page.locator(".script-scroll"));
    const inView = async () => {
      const p = await edges(padlock);
      return p.y >= view.y && p.bottom <= view.bottom;
    };
    await expect.poll(inView).toBe(true);
    await page.locator(".script-scroll").evaluate((s) => (s.scrollTop += 1500));
    await expect.poll(inView).toBe(true);
    // In the page's margin, clear of the text.
    expect((await edges(padlock)).right).toBeLessThan((await edges(editor(page))).x);

    for (const b of await elements(page).getByRole("button").all()) await expect(b).toBeDisabled();
    await expect(elements(page).getByRole("button", { pressed: true })).toHaveAccessibleName("Transition");
  });
});

test.describe("finding text", () => {
  /** Where the place being looked at is, and where the panel is. */
  const places = (page: Page) =>
    page.evaluate(() => {
      const [range] = CSS.highlights.get("scenery-find-current") as unknown as Iterable<Range>;
      const at = range.getBoundingClientRect();
      const panel = document.querySelector(".find-bar")!.getBoundingClientRect();
      const view = document.querySelector(".script-scroll")!.getBoundingClientRect();
      return {
        covered: at.right > panel.left && at.left < panel.right && at.bottom > panel.top && at.top < panel.bottom,
        inView: at.top >= view.top && at.bottom <= view.bottom,
      };
    });

  test("it opens over the page, and closes, without anything moving", async ({ app: page }) => {
    await open(page, sampleBoard());
    await line(page, 2).click();
    const where = async () => [await box(page, ".script-toolbar"), await box(page, ".script-scroll"), await line(page, 2).boundingBox()];
    const before = await where();
    await page.keyboard.press("Control+f");
    await expect(page.getByRole("searchbox", { name: "Find" })).toBeFocused();
    expect(await where()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("search", { name: "Find in the script" })).toHaveCount(0);
    expect(await where()).toEqual(before);
  });

  test("what it finds is never under it, going on or back, however narrow the page's side", async ({ app: page }) => {
    await open(page, sampleBoard(), { groups: [["cards"], ["script"]], scriptZoom: 1.2 });
    for (const width of [1440, 1000]) {
      await page.setViewportSize({ width, height: 640 });
      await editor(page).focus();
      await page.keyboard.press("Control+f");
      await page.getByRole("searchbox", { name: "Find" }).fill("a");
      const count = Number((await page.locator(".find-count").textContent())!.match(/of (\d+)/)![1]);
      expect(count).toBeGreaterThan(50);
      for (const key of ["Enter", "Shift+Enter"]) {
        for (let i = 0; i < 40; i++) {
          await page.keyboard.press(key);
          expect(await places(page), `${key}, ${i + 1} times at ${width}`).toEqual({ covered: false, inView: true });
        }
      }
      await page.keyboard.press("Escape");
    }
  });

  test("text that's selected where it opens comes out from under it", async ({ app: page }) => {
    await open(page, sampleBoard(), { scriptZoom: 1.6 });
    // A word towards the end of a line, brought up to the top right of the view.
    const word = await line(page, 7).evaluate((ln) => {
      const text = ln.firstChild as Text;
      const at = text.data.indexOf("soaked");
      const r = document.createRange();
      r.setStart(text, at);
      r.setEnd(text, at + "soaked".length);
      const view = document.querySelector(".script-scroll")!;
      view.scrollTop += r.getBoundingClientRect().top - view.getBoundingClientRect().top - 24;
      const s = getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
      const b = r.getBoundingClientRect();
      return { right: b.right, top: b.top };
    });
    await page.keyboard.press("Control+f");
    await expect(page.getByRole("searchbox", { name: "Find" })).toHaveValue("soaked");
    const panel = await edges(page.locator(".find-bar"));
    expect(word.right, "it was under the panel").toBeGreaterThan(panel.x);
    expect(word.top).toBeLessThan(panel.bottom);
    expect(await places(page)).toEqual({ covered: false, inView: true });
  });
});

test.describe("what an empty line says it is", () => {
  /** How far apart two pictures of the same size are, where they differ most: 0 the same, 255 black for white. */
  const apart = (page: Page, a: Buffer, b: Buffer) =>
    page.evaluate(
      async (pictures) => {
        const [x, y] = await Promise.all(
          pictures.map(async (p) => {
            const img = new Image();
            img.src = `data:image/png;base64,${p}`;
            await img.decode();
            const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
            const drawn = canvas.getContext("2d")!;
            drawn.drawImage(img, 0, 0);
            return drawn.getImageData(0, 0, img.width, img.height).data;
          }),
        );
        return x.length === y.length ? x.reduce((most, v, i) => Math.max(most, Math.abs(v - y[i])), 0) : 255;
      },
      [a.toString("base64"), b.toString("base64")],
    );

  /**
   * Each element in turn, on a line of its own in an empty script: what the
   * line says it is before anything's typed, and the same word typed there,
   * are the same to the pixel (once what it says is as dark as what's typed;
   * and but for rounding, which can put a pixel one shade out in Chrome).
   */
  async function expectWhereTyped(page: Page, script: string) {
    await page.evaluate(() => document.documentElement.style.setProperty("--page-quiet", "var(--page-text)"));
    const current = page.locator(`${script} .ln.current`);
    const each: ElementType[] = ["transition", ...ELEMENTS]; // the transition that opens a script is at the left
    for (const [i, type] of each.entries()) {
      await page.keyboard.press(`Control+${ELEMENTS.indexOf(type) + 1}`);
      if (type === "parenthetical") {
        // Made one, a line has its brackets: the empty one is another after it.
        await page.keyboard.type("a");
        await page.keyboard.press("Shift+Enter");
      }
      await expect(current).toHaveAttribute("data-type", type);
      await expect(current).toHaveClass(/empty/);
      const says = await current.screenshot();
      await page.keyboard.type(ELEMENT[type].name);
      expect(await apart(page, says, await current.screenshot()), `${type}, line ${i + 1}`).toBeLessThan(4);
      await page.keyboard.press("Enter");
    }
  }

  for (const zoom of [1, 1.3]) {
    test(`is just where it would be if it were typed, and in capitals if that would be, at ${zoom * 100}%`, async ({ app: page }) => {
      await open(page, withDraft({ script: [{ type: "scene", text: "" }] }), { scriptZoom: zoom });
      await expectWhereTyped(page, ".script-text");
    });
  }

  test("so too in a comment's script", async ({ app: page }) => {
    await open(page, sampleBoard());
    await line(page, 5).click();
    await page.keyboard.press("Control+Alt+m");
    await page.getByRole("article", { name: "New comment" }).getByRole("button", { name: "Script" }).click();
    await expect(page.locator(".snippet-text")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await expectWhereTyped(page, ".snippet-text");
  });

  test("goes while an input method is composing there, and is back if that comes to nothing", async ({ app: page }) => {
    needsChrome(page, "compose");
    await open(page, withDraft({ script: [{ type: "action", text: "" }] }));
    const says = () => page.locator(".ln.current").evaluate((ln) => getComputedStyle(ln, "::before").content);
    expect(await says()).toBe('"Action"');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
    await expect(line(page, 0)).toHaveText("に");
    expect(await says()).toBe("none");
    await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
    await expect(line(page, 0)).toHaveText("");
    expect(await says()).toBe('"Action"');
  });
});

test.describe("what pops up at the line being written", () => {
  /** An empty line after line 5, down near the foot of the window. */
  async function writeLow(page: Page) {
    await line(page, 5).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.locator(".ln.current").evaluate((ln) => {
      const view = document.querySelector(".script-scroll")!;
      view.scrollTop -= view.getBoundingClientRect().bottom - 60 - ln.getBoundingClientRect().bottom;
    });
  }

  for (const zoom of [0.6, 1, 2]) {
    test(`with no room under the line it goes above, clear of it, at ${zoom * 100}%`, async ({ app: page }) => {
      await open(page, sampleBoard(), { scriptZoom: zoom });
      await writeLow(page);
      await page.keyboard.press("Enter");
      const picker = await edges(page.locator(".element-picker"));
      const written = await edges(page.locator(".ln.current"));
      expect(picker.bottom).toBeLessThanOrEqual(written.y);
      expect(written.y - picker.bottom).toBeLessThan(8);
      // All of it there to see, without scrolling.
      await expect(page.locator(".element-picker li")).toHaveCount(7);
      expect(await page.locator(".element-picker").evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);
    });
  }

  test("going down a long list of suggestions, and round it, the one that would go in stays in sight", async ({ app: page }) => {
    await open(page, sampleBoard());
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("int. ta");
    await page.keyboard.press("Tab"); // the taxi, and then every time of day
    const list = page.locator(".completions");
    const chosen = list.getByRole("option", { selected: true });
    await expect(chosen).toHaveText("DAY");
    expect(await list.evaluate((e) => e.scrollHeight - e.clientHeight), "more of them than show").toBeGreaterThan(0);
    const inSight = async () => {
      const [l, c] = [await edges(list), await edges(chosen)];
      return c.y >= l.y && c.bottom <= l.bottom;
    };
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowDown");
    await expect(chosen).toHaveText("DUSK");
    expect(await inSight()).toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown"); // round to the first
    await expect(chosen).toHaveText("DAY");
    expect(await inSight()).toBe(true);
  });

  test("a suggestion longer than the window's wide is cut short, in the window", async ({ app: page }) => {
    const b = sampleBoard();
    const place = "the old ferry office at the far end of the harbour wall, ".repeat(4).toUpperCase();
    await open(page, { ...b, drafts: [{ ...b.drafts[0], script: [...b.drafts[0].script, { type: "scene", text: `INT. ${place} - NIGHT` }] }] });
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("int. the old");
    const list = await edges(page.locator(".completions"));
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await page.locator(".completions").evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  });

  test("a line that ends by the window's edge: it stays inside", async ({ app: page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await open(page, sampleBoard(), { groups: [["cards"], ["script"]] });
    await line(page, 5).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+6"); // a transition, at the right of the page
    await page.keyboard.press("Enter");
    const picker = await edges(page.locator(".element-picker"));
    expect(picker.right).toBeLessThanOrEqual(1000 - 8);
    expect(picker.x).toBeGreaterThan(0);
  });
});

test.describe("the pages", () => {
  test("opened, the line the caret's on is a third of the way down, what comes before it above it", async ({ app: page }) => {
    await open(page, sampleBoard());
    await expect(editor(page)).toBeFocused();
    const view = await box(page, ".script-scroll");
    const first = (await line(page, 0).boundingBox())!;
    expect((first.y - view.y) / view.height).toBeCloseTo(1 / 3, 1);
    // The foot of the title page, and the top of page 1.
    const title = await edges(page.getByRole("button", { name: "Title page" }));
    expect(title.bottom).toBeGreaterThan(view.y);
  });

  test("gone to where the caret is in another draft, or for an undo, its line is as far down; in sight already, nothing moves", async ({ app: page }) => {
    const b = sampleBoard();
    await open(page, { ...b, drafts: [b.drafts[0], { ...b.drafts[0], id: "d2", name: "Draft 2" }] }, { draft: "d2" });
    const scroller = page.locator(".script-scroll");
    const down = async () => {
      const view = await box(page, ".script-scroll");
      return ((await page.locator(".ln.current").boundingBox())!.y - view.y) / view.height;
    };
    await page.keyboard.press("Control+End");
    await page.getByRole("button", { name: "Previous draft" }).click();
    expect(await down()).toBeCloseTo(1 / 3, 1);

    await page.keyboard.type("X");
    await scroller.evaluate((s) => (s.scrollTop = s.scrollHeight));
    await page.keyboard.press("Control+z");
    await expect(line(page, 0)).toHaveText("FADE IN:");
    expect(await down()).toBeCloseTo(1 / 3, 1);

    await scroller.evaluate((s) => (s.scrollTop += 100));
    const at = await scroller.evaluate((s) => s.scrollTop);
    await page.keyboard.type("Y");
    await page.keyboard.press("Control+z");
    await expect(line(page, 0)).toHaveText("FADE IN:");
    expect(await scroller.evaluate((s) => s.scrollTop)).toBe(at);
  });

  test("pointed at, the title page has a pencil in its corner, wherever on it that is; a locked draft's, a padlock", async ({ app: page }) => {
    const mark = page.locator(".title-page-mark");
    /** Point at its foot (the rest of it's above the view), and what's then in its corner. */
    const pointAt = async () => {
      await expect(mark).toHaveCSS("opacity", "0");
      const view = await box(page, ".script-scroll");
      await page.mouse.move(view.x + view.width / 2, view.y + 20);
      await expect(mark).toHaveCSS("opacity", "1");
      expect((await edges(mark)).y).toBeGreaterThan(view.y);
      return mark.innerHTML();
    };
    await open(page, sampleBoard());
    const pencil = await pointAt();
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByRole("dialog", { name: "Title page" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 5);

    await page.locator(".draft-name").click();
    await page.getByRole("menuitemcheckbox", { name: "Lock draft" }).click();
    await page.mouse.move(5, 5);
    expect(await pointAt()).not.toBe(pencil);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator(".banner")).toContainText("This draft is locked.");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("zooming keeps the middle of the view where it was, at the very end too, the title page above growing as well", async ({ app: page }) => {
    await open(page, sampleBoard());
    /** How far the last line is from the middle of the view. */
    const off = () =>
      page.evaluate(() => {
        const view = document.querySelector(".script-scroll")!.getBoundingClientRect();
        const last = document.querySelector(".script-text .ln:last-child")!.getBoundingClientRect();
        return Math.abs(last.top + last.height / 2 - view.top - view.height / 2);
      });
    await page.locator(".script-text .ln").last().evaluate((ln) => ln.scrollIntoView({ block: "center" }));
    expect(await off()).toBeLessThan(2);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    expect(await off()).toBeLessThan(30);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Zoom out" }).click();
    expect(await off()).toBeLessThan(30);
  });
});

test("another project opened over this one opens as it would by itself, not where this one was", async ({ app: page }) => {
  const view = page.locator(".script-scroll");
  const top = () => view.evaluate((el) => el.scrollTop);
  await open(page, sampleBoard());
  const atStart = await top();
  await page.keyboard.press("Control+End");
  await expect.poll(top).toBeGreaterThan(atStart + 500);
  const other = sampleBoard();
  await writeFile(page, "Other.scenery", serialize({ ...other, title: "Another one" }, { ...DEFAULT_VIEW, tab: "script" }));
  await controls(page, { open: "Other.scenery" });
  await page.keyboard.press("Control+o");
  await expect(page.locator(".board-title")).toHaveText("Another one");
  expect(await top()).toBe(atStart);
  await expect(line(page, 0)).toHaveClass(/current/);
  await expect(editor(page)).toBeFocused();
});
