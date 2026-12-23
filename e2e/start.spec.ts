// The start screen: the scenery, and every project kept here in small.

import type { Page } from "@playwright/test";
import { box, twice } from "./fixtures";
import { SERVED, controls, expect, needsChrome, openSampleBoard, savesToFiles, test, writeFile } from "./fakeFiles";
import { sampleBoard } from "../src/sample";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tile = (page: Page) => page.getByRole("region", { name: "Your projects" }).getByRole("listitem");
const toStart = async (page: Page) => {
  await button(page, "Scenery").click();
  await expect(tile(page).first()).toBeVisible();
};

test("with no projects the scenery fills the window, the name and both buttons in it, whatever the window's size", async ({ served: page }) => {
  for (const [width, height] of [[1440, 900], [360, 640], [844, 390], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    expect(await box(page, ".scenery")).toEqual({ x: 0, y: 0, width, height });
    for (const it of [page.getByRole("heading", { name: "Scenery" }), button(page, "New project"), button(page, "Open project…")]) await expect(it).toBeInViewport({ ratio: 1 });
  }
});

test("with projects it's a banner over them, the words in line with the list; the page scrolls as one", async ({ served: page }) => {
  await openSampleBoard(page);
  await toStart(page);
  const scenery = await box(page, ".scenery");
  expect(scenery).toMatchObject({ x: 0, y: 0, width: 1440 });
  expect(scenery.height).toBeGreaterThanOrEqual(300);
  expect(scenery.height).toBeLessThanOrEqual(340);
  expect((await button(page, "New project").boundingBox())!.x).toBe((await tile(page).first().boundingBox())!.x);

  // With the keys too, as soon as it opens.
  await page.setViewportSize({ width: 1440, height: 400 });
  await page.reload();
  await expect(tile(page)).toBeVisible();
  const sceneryTop = async () => (await box(page, ".scenery")).y;
  const start = page.locator(".start");
  const scroll = await start.evaluateHandle((el) => ({ over: new Promise((done) => el.addEventListener("scrollend", done, { once: true })) }));
  await page.keyboard.press("End");
  await expect.poll(() => start.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(1);
  await scroll.evaluate((s) => s.over.then(() => {})); // Chrome can lose a Home pressed as it's still finishing
  expect(await sceneryTop()).toBeLessThan(0);
  await page.keyboard.press("Home");
  await expect.poll(sceneryTop).toBe(0);

  // However close the words come to it, the switch can still be clicked.
  for (const width of [360, 768, 1224]) {
    await page.setViewportSize({ width, height: 800 });
    await page.getByRole("switch", { name: "Dark mode" }).click({ trial: true });
  }
});

test("New project pressed twice in a hurry makes one project", async ({ served: page }) => {
  await button(page, "New project").evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(page.locator(".board-title")).toHaveText("Untitled");
  await toStart(page);
  await expect(tile(page)).toHaveCount(1);
});

test("a double click opens a project in the list, or makes a new one, as a click does: the second does nothing to it", async ({ served: page }) => {
  await openSampleBoard(page);
  const cards = page.locator(".card");
  const all = await cards.count();
  const title = page.locator(".board-title");
  await toStart(page);
  await twice(page, tile(page).getByRole("button").first(), () => expect(cards).toHaveCount(all));
  await expect(cards).toHaveCount(all);
  await expect(cards.locator("textarea")).toHaveCount(0);

  await toStart(page);
  await twice(page, button(page, "New project"), () => expect(title).toHaveText("Untitled"));
  await expect(cards).toHaveCount(0);
  await expect(title).toHaveText("Untitled");
});

test("a project's tile has its cards, a new row from each divider, and the first lines of its script", async ({ served: page }) => {
  await openSampleBoard(page);
  await toStart(page);
  const rows: (string | null)[][] = [];
  const { timeline, cards } = sampleBoard();
  for (const item of timeline) {
    if (item.type === "divider") rows.push([]);
    else rows[rows.length - 1].push(cards[item.id].color);
  }
  const drawn = await tile(page)
    .locator(".preview-row")
    .evaluateAll((all) => all.map((row) => [...row.children].map((c) => /var\(--(\w+)\)/.exec(c.getAttribute("style")!)?.[1] ?? null)));
  expect(drawn).toEqual(rows);
  const script = tile(page).locator(".preview-script > span");
  await expect(script.first()).toHaveText("FADE IN:");
  await expect(script.nth(1)).toHaveText("INT. TAXI - NIGHT");
  // It's a picture: what's read out is the name and the line about it.
  await expect(tile(page).locator(".preview")).toHaveAttribute("aria-hidden", "true");
});

test("an empty project is a blank page", async ({ served: page }) => {
  await button(page, "New project").click();
  await toStart(page);
  await expect(tile(page).locator(".preview-card")).toHaveCount(0);
  await expect(tile(page).locator(".preview-page")).toHaveText("");
});

test("a tile's remove button shows under the pointer and to the keyboard; the rest of the tile opens the project", async ({ served: page }) => {
  await openSampleBoard(page);
  await toStart(page);
  const remove = tile(page).getByRole("button", { name: savesToFiles(page) ? "Remove The Last Fare.scenery from this list" : "Remove The Last Fare from this browser" });
  await page.mouse.move(5, 890);
  await expect(remove).toHaveCSS("opacity", "0");
  await tile(page).hover();
  await expect(remove).toHaveCSS("opacity", "1");
  await page.mouse.move(5, 890);
  await expect(remove).toHaveCSS("opacity", "0");
  await button(page, "Open project…").focus();
  await page.keyboard.press("Tab");
  await expect(tile(page).locator(".start-board-open")).toBeFocused();
  await expect(remove).toHaveCSS("opacity", "1");
  await page.keyboard.press("Tab");
  await expect(remove).toBeFocused();

  for (const part of [".preview-page", ".start-board-name", ".start-board-when"]) {
    await tile(page).locator(part).click();
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
    await toStart(page);
  }
});

test("on a touch screen, with no pointer to show it, the remove button always shows", async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  await page.goto(SERVED);
  await button(page, "New project").tap();
  await page.locator(".app-name").tap();
  await expect(tile(page).getByRole("button", { name: "Remove Untitled from this browser" })).toHaveCSS("opacity", "1");
  await page.close();
});

test("with no projects, a message goes over the buttons it's about, and doesn't move them", async ({ served: page }) => {
  const before = await button(page, "Open project…").boundingBox();
  await writeFile(page, "notes.json", '{"shopping": ["milk"]}');
  await controls(page, { open: "notes.json" });
  await button(page, "Open project…").click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await button(page, "Open project…").boundingBox()).toEqual(before);
  const alert = await box(page, ".start-notice");
  expect(alert.y + alert.height).toBeLessThan((await box(page, ".start-lede")).y);
  await button(page, "Dismiss").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the scenery slides into place as the page opens, once, and in under a second", async ({ served: page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  const scenery = page.locator(".scenery");
  await expect(scenery).toHaveClass("scenery setting");
  const ends = await scenery.evaluate((e) => e.getAnimations({ subtree: true }).map((a) => a.effect!.getComputedTiming().endTime as number));
  expect(ends.length).toBeGreaterThanOrEqual(6);
  expect(Math.max(...ends)).toBeLessThanOrEqual(900);

  // Back from a project it's simply there.
  await button(page, "New project").click();
  await toStart(page);
  await expect(scenery).toHaveClass("scenery");
});

test("it all comes up from the window's foot, the sun out of sight behind the hills till then, on a phone as on a desktop", async ({ served: page }) => {
  needsChrome(page, "hold an animation still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  // Held still as it's about to start.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
  for (const [width, height] of [[1440, 900], [390, 844], [360, 640], [844, 390], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await expect(page.locator(".scenery")).toHaveClass("scenery setting");
    const top = (what: string) => page.locator(what).evaluate((e) => e.getBoundingClientRect().top);
    const hills = await top(".flat.mountains svg");
    expect(hills / height, `the hills at ${width} × ${height}`).toBeGreaterThan(0.85);
    expect(await top(".scenery .sun circle:not(.halo)"), `the sun at ${width} × ${height}`).toBeGreaterThan(hills);
  }
});

test("what slides into place has no filter, and the hills none of them cut short: Safari cuts off at its box what has one", async ({ served: page }) => {
  needsChrome(page, "hold an animation still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const cdp = await page.context().newCDPSession(page);
  const speed = (playbackRate: number) => cdp.send("Animation.setPlaybackRate", { playbackRate });
  await cdp.send("Animation.enable");
  const check = async (sizes: number[][]) => {
    await speed(0);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.reload();
      const scenery = page.locator(".scenery");
      await expect(scenery).toHaveClass("scenery setting");
      const wrong = await scenery.evaluate((scenery) => {
        const all = scenery.getAnimations({ subtree: true });
        const slides = all.map((a) => (a.effect as KeyframeEffect).target!);
        const wrong = slides.flatMap((e) => [e, ...e.querySelectorAll("*")]).filter((e) => getComputedStyle(e).filter !== "none").map((e) => `a filter on ${e.outerHTML.slice(0, 40)}`);
        const flats = [...scenery.querySelectorAll(".flat")];
        if (flats.length !== 4 || !flats.every((f) => slides.includes(f))) wrong.push("not four flats sliding");
        const window = scenery.getBoundingClientRect();
        for (const at of [0, 200, 400, 900]) {
          for (const a of all) a.currentTime = at;
          for (const f of flats) {
            const box = f.getBoundingClientRect();
            const top = Math.min(...[...f.querySelectorAll("path")].map((p) => p.getBoundingClientRect().top));
            if (box.left > window.left || box.right < window.right || box.bottom < window.bottom || box.top > top) wrong.push(`${f.className} cut short at ${at}ms`);
          }
        }
        return wrong;
      });
      expect(wrong, `${width} × ${height}`).toEqual([]);
    }
    await speed(1);
  };
  await check([[1440, 900], [390, 844], [844, 390], [2560, 1440]]);
  await button(page, "New project").click();
  await toStart(page);
  await check([[1440, 900], [390, 844], [3840, 1000]]);
});

test("from day to night and back the scenery changes as one, no piece of it by itself, or it flickers", async ({ served: page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const changes = await page.evaluate(() => {
    const scenery = document.querySelector(".scenery")!;
    const toggle = document.querySelector<HTMLElement>(".theme-toggle")!;
    return ["night", "day"].map(() => {
      for (const a of document.getAnimations()) a.finish();
      toggle.click();
      const changing = (of: Element) =>
        of.getAnimations({ subtree: true }).flatMap((a) => (a instanceof CSSTransition ? [{ what: (a.effect as KeyframeEffect).target!, property: a.transitionProperty }] : []));
      const all = changing(scenery);
      return {
        paint: all.filter((c) => c.what === scenery).map((c) => c.property),
        pieces: all.filter((c) => c.what !== scenery).map((c) => `${c.what.localName} ${c.property}`),
        knob: changing(toggle.querySelector(".theme-knob")!).map((c) => c.property),
      };
    });
  });
  for (const { paint, pieces, knob } of changes) {
    expect(paint).toEqual(expect.arrayContaining(["--sky-top", "--sky-low", "--hill-1", "--hill-4", "--sun-down", "--moon-down", "--stars-out"]));
    expect(paint.filter((p) => !p.startsWith("--"))).toEqual([]);
    expect(pieces).toEqual(["h1 color"]); // the name's in front of a sky that's nearly its colour half way: it changes quickly, then
    expect(knob).toContain("background-color");
  }
});

test("by day the sun is up over the hills, by night the moon", async ({ served: page }) => {
  // How far what's in the sky is above the scene's horizon (below it, under nought).
  const height = (what: string) =>
    page.evaluate((what) => {
      const y = (s: string) => document.querySelector(s)!.getBoundingClientRect().top;
      return y(".flat.mountains svg") - y(what);
    }, `.${what} circle:not(.halo)`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await height("sun")).toBeGreaterThan(0);
  expect(await height("moon")).toBeLessThan(0);
  await page.getByRole("switch", { name: "Dark mode" }).click();
  expect(await height("moon")).toBeGreaterThan(0);
  expect(await height("sun")).toBeLessThan(0);
});
