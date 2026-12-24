import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import { SAMPLE_FILE, browserOf, controls, expectOpened, getControls, needsChrome, needsClipboard, readBoard, readExported, readFile, savesToFiles, writeFile } from "./fakeFiles";
import { DEFAULT_VIEW, parseBoardFile, serialize } from "../src/fileFormat";
import { firstDraft } from "../src/drafts";
import { sampleBoard, sampleScript } from "../src/sample";
import type { ElementType, ScriptLine } from "../src/script";
import { toFdx, toFountain } from "../src/exportScript";
import { toDocx, zip } from "../src/docx";
import { emptyTitlePage } from "../src/model";

const editor = (page: Page) => page.locator(".script-text");
const scriptTab = (page: Page) => page.getByRole("tab", { name: "Script" });
const cardsTab = (page: Page) => page.getByRole("tab", { name: "Cards" });

/** Each line of the script as the editor has it: its element and its text as typed. */
const lines = (page: Page) =>
  page.locator(".script-text .ln").evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.type, e.textContent ?? ""]));
const line = (page: Page, i: number) => page.locator(".script-text .ln").nth(i);

async function openScript(page: Page) {
  await scriptTab(page).click();
  await expect(editor(page)).toBeFocused();
}

/** The Script tab, its script emptied: one empty scene heading, ready to type. */
async function blankScript(page: Page) {
  await openScript(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Alt+1");
  expect(await lines(page)).toEqual([["scene", ""]]);
}

const L = (type: ElementType, text: string): ScriptLine => ({ type, text });

/** Paste text copied from another program. */
const paste = (page: Page, text: string) =>
  page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    document.querySelector(".script-text")!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);

/** Type as an input method does: what's being composed, a step at a time, then what's settled on. */
async function compose(page: Page, steps: string[], settled: string) {
  const cdp = await page.context().newCDPSession(page);
  for (const text of steps) await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
  await cdp.send("Input.insertText", { text: settled });
}

test.describe("the tabs", () => {
  test("Cards and Script: each shows its own, and nothing of the other", async ({ app: page }) => {
    await expect(cardsTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await expect(editor(page)).toHaveCount(0);

    await openScript(page);
    await expect(scriptTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".timeline")).toHaveCount(0);
    await expect(page.locator(".script-text .ln")).toHaveCount(sampleScript().length);
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
    await expect(page.locator(".script-pages")).toHaveText(/^Page 1 of \d+$/);

    await cardsTab(page).click();
    await expect(page.locator(".timeline .card")).toHaveCount(12);
  });

  test("the tab showing is saved with the project, and a new project opens on the tab last used", async ({ app: page }) => {
    await openScript(page);
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).view.tab).toBe("script");

    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: "New project" }).click();
    await expect(page.locator(".board-title")).toHaveText("Untitled"); // the new project's open
    await expect(scriptTab(page)).toHaveAttribute("aria-selected", "true");
    expect(await lines(page)).toEqual([["scene", ""]]);
    await expect(page.locator(".script-text .ln.empty")).toHaveAttribute("data-name", "Scene");
  });

  test("a project saved on the Script tab opens on it", async ({ app: page }) => {
    await writeFile(page, "Script.scenery", serialize(sampleBoard(), { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Script.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Script.scenery");
    await expect(scriptTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(editor(page)).toBeFocused();
  });

  test("a button pressed with the mouse leaves the keyboard in the script, one that's off too; so does renaming the project", async ({ app: page }) => {
    await openScript(page);
    await line(page, 2).click();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const pressed = [button("Zoom in"), button("Fit"), page.getByRole("switch", { name: "Dark mode" })];
    if (savesToFiles(page)) pressed.push(page.getByRole("switch", { name: "Auto save" }));
    const typed = "a".repeat(pressed.length) + "b";
    for (const what of pressed) {
      await what.click();
      await page.keyboard.type("a");
    }
    await button("Next draft").click({ force: true }); // there's only the one draft
    await page.keyboard.type("b");
    await expect(line(page, 2)).toContainText(typed);
    for (const key of ["Enter", "Escape"]) {
      await page.locator(".board-title").click();
      await page.keyboard.type(`Heist, ${key}`);
      await page.keyboard.press(key);
      await page.keyboard.type("c");
    }
    await expect(page.locator(".board-title")).toHaveText("Heist, Enter");
    await expect(line(page, 2)).toContainText(`${typed}cc`);
  });

  test("undo on each tab takes back only that tab's changes", async ({ app: page }) => {
    await page.locator('[data-card-id="c1"]').click();
    await page.keyboard.press("Delete");
    await expect(page.locator(".timeline .card")).toHaveCount(11);

    await openScript(page);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
    await page.keyboard.type("Hello");
    await expect(line(page, 0)).toHaveText("HelloFADE IN:");
    await page.keyboard.press("Control+z");
    await expect(line(page, 0)).toHaveText("FADE IN:");
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");

    await cardsTab(page).click();
    await expect(page.locator(".timeline .card")).toHaveCount(11); // the script's undo left the cards alone
    await page.keyboard.press("Control+z");
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await openScript(page);
    await page.keyboard.press("Control+y");
    await expect(line(page, 0)).toHaveText("HelloFADE IN:");
  });

  test("the card keys stay on the Cards tab", async ({ app: page }) => {
    await page.locator('[data-card-id="c1"]').click();
    await openScript(page);
    // Clicking a toolbar button takes the keyboard out of the script: Delete and Tab do nothing to the cards.
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Control+d");
    await cardsTab(page).click();
    await expect(page.locator(".timeline .card")).toHaveCount(12);
    await expect(page.locator(".add-menu")).toHaveCount(0);
  });
});

test.describe("writing", () => {
  test("a scene, typed the usual way: Enter goes on to what usually comes next, Tab changes it", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.type("int. diner - n");
    await expect(page.locator(".completions li")).toHaveText(["NIGHT"]);
    await page.keyboard.press("Enter"); // takes NIGHT and goes on
    await page.keyboard.type("Rain on the windows.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab"); // action → character
    await page.keyboard.type("maya");
    await page.keyboard.press("Enter");
    await page.keyboard.type("(quietly");
    await page.keyboard.press("Enter");
    await page.keyboard.type("He's not coming.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("She waits.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter"); // an empty line: choose what it is
    await page.keyboard.press("t");
    await page.keyboard.type("cut to:");
    await page.keyboard.press("Escape"); // no suggestion wanted
    await page.keyboard.press("Enter");

    expect(await lines(page)).toEqual([
      ["scene", "int. diner - NIGHT"],
      ["action", "Rain on the windows."],
      ["character", "maya"],
      ["parenthetical", "(quietly)"],
      ["dialogue", "He's not coming."],
      ["action", "She waits."],
      ["transition", "cut to:"],
      ["scene", ""],
    ]);
    // Headings, names and transitions show in capitals, as they print.
    await expect(line(page, 0)).toHaveText("INT. DINER - NIGHT", { useInnerText: true });
    await expect(line(page, 2)).toHaveText("MAYA", { useInnerText: true });
    await expect(line(page, 6)).toHaveText("CUT TO:", { useInnerText: true });
    // Each element in its place: the character's name well in from the left, the transition to the right.
    const left = async (i: number) => (await line(page, i).boundingBox())!.x;
    expect(await left(2)).toBeGreaterThan(await left(4));
    expect(await left(4)).toBeGreaterThan(await left(1));
    await expect(line(page, 6)).toHaveCSS("text-align", "right");
  });

  test("the transition that opens the script sits at the left margin, whatever it says; the others at the right", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+6");
    await page.keyboard.type("open in:");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await page.keyboard.type("INT. DINER - NIGHT");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Rain.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+6");
    await page.keyboard.type("cut to:");
    await page.keyboard.press("Escape");
    expect((await lines(page)).map(([type]) => type)).toEqual(["transition", "scene", "action", "transition"]);
    await expect(line(page, 0)).toHaveCSS("text-align", "left");
    expect((await line(page, 0).boundingBox())!.x).toBe((await line(page, 2).boundingBox())!.x);
    await expect(line(page, 3)).toHaveCSS("text-align", "right");
  });

  test("the element picker: a letter chooses; Esc closes it; any other key closes it and types", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.type("INT. A");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    const picker = page.locator(".element-picker");
    await expect(picker.getByRole("option")).toHaveText(["SScene", "AAction", "CCharacter", "PParenthetical", "DDialogue", "TTransition", "HShot"]);
    await expect(picker.getByRole("option", { selected: true })).toHaveText("AAction");
    await page.keyboard.press("c");
    await expect(picker).toHaveCount(0);
    expect((await lines(page))[1]).toEqual(["character", ""]);

    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter"); // two below Character: Dialogue
    expect((await lines(page))[1]).toEqual(["dialogue", ""]);

    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+A"); // a capital does as well
    await expect(picker).toHaveCount(0);
    expect((await lines(page))[1]).toEqual(["action", ""]);

    await page.keyboard.press("Enter");
    await page.keyboard.type("x"); // not an element's letter: it types
    await expect(picker).toHaveCount(0);
    expect((await lines(page))[1]).toEqual(["action", "x"]);
  });

  test("Shift+Enter: another line of the same element; Backspace at a line's start joins it to the one before", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+2");
    await page.keyboard.type("One.");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Two.");
    expect(await lines(page)).toEqual([
      ["action", "One."],
      ["action", "Two."],
    ]);
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    expect(await lines(page)).toEqual([["action", "One.Two."]]);
    await page.keyboard.type(" ");
    expect(await lines(page)).toEqual([["action", "One. Two."]]);
  });

  test("Tab, Alt+1–7 and the toolbar change the line's element; brackets come and go with a parenthetical", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+5");
    await page.keyboard.type("beat");
    await expect(page.getByRole("button", { name: "Dialogue" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Shift+Tab"); // dialogue → parenthetical
    expect(await lines(page)).toEqual([["parenthetical", "(beat)"]]);
    await page.getByRole("button", { name: "Action" }).click();
    expect(await lines(page)).toEqual([["action", "beat"]]);
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type("!"); // the caret stayed where it was
    expect(await lines(page)).toEqual([["action", "beat!"]]);
  });

  test("a line selected with a triple-click is the one the toolbar shows and Tab changes, not the one after it", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+2");
    await page.keyboard.type("Rain.");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.press("Alt+5");
    await page.keyboard.type("Hello.");
    await line(page, 0).click({ clickCount: 3 });
    await expect(page.getByRole("button", { name: "Action" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Tab"); // action → character
    expect(await lines(page)).toEqual([
      ["character", "Rain."],
      ["dialogue", "Hello."],
    ]);
  });

  test("a line come or gone above the caret: the toolbar shows the line it's in, and it's there after a look at the cards", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.type("INT. BANK");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Rain.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+3");
    await page.keyboard.type("MAYA");
    const element = page.getByRole("toolbar", { name: "Elements" }).getByRole("button", { pressed: true });
    await expect(element).toHaveAccessibleName("Character");

    // The empty line above goes.
    await line(page, 2).click();
    await page.keyboard.press("Home");
    await expect(element).toHaveAccessibleName("Action");
    await page.keyboard.press("Backspace");
    expect(await lines(page)).toEqual([
      ["scene", "INT. BANK"],
      ["action", "Rain."],
      ["character", "MAYA"],
    ]);
    await expect(line(page, 1)).toHaveClass(/current/);
    await expect(element).toHaveAccessibleName("Action");

    // And one goes in above.
    await page.keyboard.press("Enter");
    await cardsTab(page).click();
    await openScript(page);
    await page.keyboard.type("Hard ");
    expect(await lines(page)).toEqual([
      ["scene", "INT. BANK"],
      ["action", ""],
      ["action", "Hard Rain."],
      ["character", "MAYA"],
    ]);
  });

  test("( on an empty line of dialogue starts a parenthetical; ) steps over its closing bracket", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+3");
    await page.keyboard.type("Maya");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await page.keyboard.type("(beat)");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Hi.");
    expect(await lines(page)).toEqual([
      ["character", "Maya"],
      ["parenthetical", "(beat)"],
      ["dialogue", "Hi."],
    ]);
    // Backspace in empty brackets: back to dialogue.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+5");
    await page.keyboard.type("(");
    expect((await lines(page))[3]).toEqual(["parenthetical", "()"]);
    await page.keyboard.press("Backspace");
    expect((await lines(page))[3]).toEqual(["dialogue", ""]);
  });

  test("an action line typed to start with INT. or EXT. becomes a scene heading", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+2");
    await page.keyboard.type("ext. dock");
    expect(await lines(page)).toEqual([["scene", "ext. dock"]]);
  });

  test("suggestions: names already used, and V.O. after a bracket; Tab takes one and carries on", async ({ app: page }) => {
    await openScript(page);
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter"); // after CUT TO:, a scene heading
    await page.keyboard.type("int. ta");
    await expect(page.locator(".completions li")).toHaveText(["TAXI - "]);
    await page.keyboard.press("Tab");
    await expect(page.locator(".completions li").first()).toHaveText("DAY");
    await page.keyboard.type("dawn");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab"); // action → character
    await page.keyboard.type("r");
    await expect(page.locator(".completions li")).toHaveText(["RUTH"]);
    await page.keyboard.press("Tab");
    await page.keyboard.type(" (");
    await expect(page.locator(".completions li")).toHaveText(["V.O.)", "O.S.)", "O.C.)"]);
    await page.locator(".completions li", { hasText: "O.S.)" }).click();
    const all = await lines(page);
    expect(all.slice(-3)).toEqual([
      ["scene", "int. TAXI - dawn"], // typed in full: kept as typed, shown in capitals
      ["character", "RUTH (O.S.)"],
      ["dialogue", ""],
    ]);
  });

  test("a name typed in full is kept to by Enter and Tab, where a longer one starts with it too", async ({ app: page }) => {
    await blankScript(page);
    for (const name of ["MAYA", "MAYA'S MOM"]) {
      await page.keyboard.press("Alt+3");
      await page.keyboard.type(name);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Hi.");
      await page.keyboard.press("Enter");
    }
    await page.keyboard.press("Alt+3");
    await page.keyboard.type("maya");
    await expect(page.locator(".completions li")).toHaveText(["MAYA", "MAYA'S MOM"]);
    await page.keyboard.press("Enter");
    expect((await lines(page)).slice(4)).toEqual([
      ["character", "MAYA"],
      ["dialogue", ""],
    ]);

    // Taken with Tab, it isn't offered again: another Tab changes the element, as ever.
    await page.keyboard.press("Alt+3");
    await page.keyboard.type("maya");
    await page.keyboard.press("Tab");
    await expect(page.locator(".completions")).toHaveCount(0);
    await page.keyboard.press("Tab");
    expect((await lines(page))[5]).toEqual(["parenthetical", "(MAYA)"]);
  });

  test("bold text is written as any other is: names are suggested, and INT. makes a scene heading", async ({ app: page }) => {
    await openScript(page);
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+3");
    await page.keyboard.press("Control+b");
    await page.keyboard.type("r");
    await expect(page.locator(".completions li")).toHaveText(["RUTH"]);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+2");
    await page.keyboard.press("Control+b");
    await page.keyboard.type("int. dock");
    expect((await lines(page)).slice(-2)).toEqual([
      ["character", "RUTH"],
      ["scene", "int. dock"],
    ]);
    await expect(line(page, sampleScript().length + 1).locator(".mark-b")).toHaveText("int. dock");
  });

  test("text composed with an input method: Ctrl+Z takes it back, the caret where it was; after Ctrl+B it's bold, and what's typed after it", async ({ app: page }) => {
    needsChrome(page, "type as an input method does");
    await openScript(page);
    await line(page, 1).click();
    await page.keyboard.press("Home");
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await compose(page, ["k", "か", "かわ"], "川");
    await expect(line(page, 1)).toHaveText("INT. 川TAXI - NIGHT");
    await page.keyboard.press("Control+z");
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT");
    await page.keyboard.type("X");
    await expect(line(page, 1)).toHaveText("INT. XTAXI - NIGHT");

    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Alt+2");
    await page.keyboard.type("Caf");
    await page.keyboard.press("Control+b");
    await compose(page, ["´"], "é");
    await page.keyboard.type("s");
    expect((await lines(page)).at(-1)).toEqual(["action", "Cafés"]);
    await expect(line(page, sampleScript().length).locator(".mark-b")).toHaveText("és");
  });

  test("composed over what's selected, it takes its place as typing would: over lines, marked as what it starts with, and Ctrl+Z puts it all back", async ({ app: page }) => {
    needsChrome(page, "type as an input method does");
    await blankScript(page);
    await page.keyboard.press("Alt+2");
    await page.keyboard.type("Rain ");
    await page.keyboard.press("Control+b");
    await page.keyboard.type("falls");
    await page.keyboard.press("Control+b");
    await page.keyboard.type(" hard.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Thunder ");
    await page.keyboard.press("Control+i");
    await page.keyboard.type("rolls.");
    const [first, second] = [line(page, 0), line(page, 1)];
    await expect(second.locator(".mark-i")).toHaveText("rolls.");

    // From the end of a line on into the next: what's left of that keeps its italics.
    await first.click();
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+Home");
    for (let i = 0; i < 8; i++) await page.keyboard.press("Shift+ArrowRight");
    expect(await page.evaluate(() => getSelection()!.toString().replace(/\s+/g, " "))).toBe(" Thunder ");
    await compose(page, ["´"], "É");
    expect(await lines(page)).toEqual([["action", "Rain falls hard.Érolls."]]);
    await expect(first.locator(".mark-i")).toHaveText("rolls.");
    await page.keyboard.press("Control+z");
    expect(await lines(page)).toEqual([
      ["action", "Rain falls hard."],
      ["action", "Thunder rolls."],
    ]);
    expect(await page.evaluate(() => getSelection()!.toString().replace(/\s+/g, " "))).toBe(" Thunder ");

    // Over some bold text: bold. (Not a double click: on Windows that takes the space after the word too.)
    await first.click();
    await page.keyboard.press("Home");
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
    expect(await page.evaluate(() => getSelection()!.toString())).toBe("falls");
    await compose(page, ["k", "か", "かわ"], "川");
    await expect(first).toHaveText("Rain 川 hard.");
    await expect(first.locator(".mark-b")).toHaveText("川");
  });

  test("an accent's key closes the element picker, as any other key does: the letter after it is typed", async ({ app: page }) => {
    needsChrome(page, "type as an input method does");
    await blankScript(page);
    await page.keyboard.type("INT. BANK");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.locator(".element-picker")).toBeVisible();
    await compose(page, ["´"], "É");
    await expect(page.locator(".element-picker")).toHaveCount(0);
    await page.keyboard.type("steban waits.");
    expect(await lines(page)).toEqual([
      ["scene", "INT. BANK"],
      ["action", "Ésteban waits."],
    ]);
  });

  test("what a browser says it's doing with text being composed is left to it, Safari's own ways of saying so too", async ({ app: page }) => {
    await openScript(page);
    const stopped = await editor(page).evaluate((el) =>
      ["insertCompositionText", "insertFromComposition", "deleteCompositionText", "deleteByComposition", "insertFromDrop"].filter((inputType) => {
        const e = new InputEvent("beforeinput", { data: "é", bubbles: true, cancelable: true });
        Object.defineProperty(e, "inputType", { value: inputType }); // Chrome takes away those it doesn't know
        el.dispatchEvent(e);
        return e.defaultPrevented;
      }),
    );
    expect(stopped).toEqual(["insertFromDrop"]);
  });

  test("(CONT'D) after the name of a character who speaks again, with no one else in between", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.type("INT. A");
    await page.keyboard.press("Enter");
    for (const name of ["MAYA", "MAYA", "JOE", "MAYA"]) {
      await page.keyboard.press("Tab");
      await page.keyboard.type(name);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Words.");
      await page.keyboard.press("Enter");
    }
    const contd = await page
      .locator(".script-text .ln[data-type=character]")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e, "::after").content));
    expect(contd).toEqual(["none", "\" (CONT'D)\"", "none", "none"]);
  });

  test("copy and paste keep the lines' elements; plain text comes in as lines of the element it's pasted into", async ({ app: page }) => {
    needsClipboard(page);
    await openScript(page);
    // Select RUTH's first speech: her name and the parenthetical.
    await line(page, 12).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+End");
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+v");
    expect((await lines(page)).slice(-2)).toEqual([
      ["character", "RUTH"],
      ["parenthetical", "(eyeing the bag)"],
    ]);

    await page.keyboard.press("Enter");
    await paste(page, "First line.\n\nSecond line.\n");
    expect((await lines(page)).slice(-2)).toEqual([
      ["dialogue", "First line."],
      ["dialogue", "Second line."],
    ]);

    // Copied from Pages or PowerPoint, with soft returns.
    await paste(page, " Third.\u2028Fourth.\vFifth.");
    expect((await lines(page)).slice(-3)).toEqual([
      ["dialogue", "Second line. Third."],
      ["dialogue", "Fourth."],
      ["dialogue", "Fifth."],
    ]);
  });

  test("part of a line pasted goes in as it is, the spaces at its ends too", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Alt+2");
    await paste(page, "Rain ");
    await page.keyboard.type("falls.");
    await page.keyboard.press("Home");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await paste(page, " still");
    expect(await lines(page)).toEqual([["action", "Rain still falls."]]);
  });

  test("a whole line, selected with Shift+↓: Ctrl+X takes it out, Ctrl+V puts it above another line, typing replaces its text", async ({ app: page }) => {
    needsClipboard(page);
    await blankScript(page);
    await page.keyboard.type("INT. A");
    await page.keyboard.press("Enter");
    await page.keyboard.type("One.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Two.");
    await line(page, 1).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Control+x");
    expect(await lines(page)).toEqual([
      ["scene", "INT. A"],
      ["action", "Two."],
    ]);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Control+v");
    expect(await lines(page)).toEqual([
      ["action", "One."],
      ["scene", "INT. A"],
      ["action", "Two."],
    ]);

    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.type("Uno.");
    expect(await lines(page)).toEqual([
      ["action", "Uno."],
      ["scene", "INT. A"],
      ["action", "Two."],
    ]);
    await page.keyboard.press("Control+z");
    expect((await lines(page))[0]).toEqual(["action", "One."]);
  });

  test("Ctrl+A selects the whole script; typing replaces it", async ({ app: page }) => {
    await openScript(page);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("x");
    expect(await lines(page)).toEqual([["transition", "x"]]);
    await page.keyboard.press("Control+z");
    await expect(page.locator(".script-text .ln")).toHaveCount(sampleScript().length);
  });
});

test.describe("pages", () => {
  /** A script of `n` scenes, each a little under half a page. */
  const longScript = (n: number) =>
    Array.from({ length: n }, (_, i) => [
      L("scene", `INT. ROOM ${i + 1} - DAY`),
      L("action", "Something happens here, at some length, so that it takes up a few lines of the page and then a few more."),
      L("character", i % 2 ? "JOE" : "MAYA"),
      L("dialogue", "A few words to say, enough to fill a couple of lines of dialogue. Then a few more words."),
      L("character", i % 2 ? "MAYA" : "JOE"),
      L("dialogue", "And an answer."),
    ]).flat();

  async function openLong(page: Page, n = 20, script = longScript(n)) {
    await writeFile(page, "Long.scenery", serialize({ ...sampleBoard(), drafts: [firstDraft(script)] }, { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Long.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Long.scenery");
  }

  /** Every line of text on the screen: its page, and its row on that page (as a number of lines from the page's top). */
  const rowsOnPages = (page: Page) =>
    page.locator(".script-sheet").evaluate((sheet) => {
      const em = parseFloat(getComputedStyle(sheet).fontSize);
      const tops = Array.from(sheet.querySelectorAll(".screen-page"), (p) => p.getBoundingClientRect().top);
      const out: { page: number; row: number; text: string }[] = [];
      const walker = document.createTreeWalker(sheet.querySelector(".script-text")!, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
        const r = document.createRange();
        r.selectNodeContents(t);
        // A row's glyphs stand a little taller than its line: their middle is the line's.
        for (const b of r.getClientRects()) {
          const mid = (b.top + b.bottom) / 2;
          const page = tops.filter((top) => top <= mid).length - 1;
          out.push({ page, row: (mid - tops[page]) / em - 0.5, text: t.data });
        }
      }
      return out;
    });

  test("shows each page whole, a little apart, and the page the caret's on", async ({ app: page }) => {
    await openLong(page);
    await expect(page.locator(".script-pages")).toHaveText(/^Page 1 of (\d+)$/);
    const count = Number((await page.locator(".script-pages").textContent())!.match(/of (\d+)/)![1]);
    expect(count).toBeGreaterThan(3);
    const sheets = page.locator(".screen-page");
    await expect(sheets).toHaveCount(count);
    // Letter size, numbered from the second page on, with a small gap between.
    const [first, second] = [(await sheets.nth(0).boundingBox())!, (await sheets.nth(1).boundingBox())!];
    expect(first.height / first.width).toBeCloseTo(11 / 8.5, 2);
    expect(second.y - (first.y + first.height)).toBeGreaterThan(4);
    expect(second.y - (first.y + first.height)).toBeLessThan(20);
    await expect(sheets.nth(0).locator(".page-number")).toHaveCount(0);
    await expect(sheets.nth(1).locator(".page-number")).toHaveText("2.");
    // The last page as tall as the others, however little is on it.
    const last = (await sheets.nth(count - 1).boundingBox())!;
    expect(last.height).toBeCloseTo(first.height, 0);
    // Every line of text inside its page's margins (54 lines, from the seventh), and on its grid.
    for (const r of await rowsOnPages(page)) {
      expect(r.row).toBeGreaterThan(6 - 0.05);
      expect(r.row).toBeLessThan(59 + 0.05);
      expect(Math.abs(r.row - Math.round(r.row))).toBeLessThan(0.05);
    }
    await page.keyboard.press("Control+End");
    await expect(page.locator(".script-pages")).toHaveText(`Page ${count} of ${count}`);
  });

  test("empty lines, there to be typed in, take their room on the page: the text stays inside the margins", async ({ app: page }) => {
    const script = longScript(20);
    const empty = Array.from({ length: 4 }, () => L("action", ""));
    await openLong(page, 20, [...script.slice(0, 7), ...empty, ...script.slice(7, 13), ...empty, ...script.slice(13)]);
    await expect(page.locator(".script-pages")).toHaveText(/^Page 1 of \d+$/);
    for (const r of await rowsOnPages(page)) {
      expect(r.row).toBeGreaterThan(6 - 0.05);
      expect(r.row).toBeLessThan(59 + 0.05);
    }
  });

  test("goes over to the next page where the printed page does: inside a speech, with (MORE) and (CONT'D)", async ({ app: page }) => {
    const sentences = Array.from({ length: 10 }, (_, i) => `Line ${i + 1} of what she says.`).join(" ");
    const script = [...Array.from({ length: 25 }, (_, i) => L("action", `Line ${i + 1}.`)), L("character", "maya"), L("dialogue", sentences)];
    await writeFile(page, "Speech.scenery", serialize({ ...sampleBoard(), drafts: [firstDraft(script)] }, { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Speech.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Speech.scenery");

    await expect(page.locator(".page-aside")).toHaveText(["(MORE)", "MAYA (CONT'D)"]);
    const rows = await rowsOnPages(page);
    // Page one ends with the speech's first lines, and (MORE) under them; page two goes on after the name.
    const at = (start: string) =>
      [...new Set(rows.filter((r) => r.text.startsWith(start)).map((r) => `${r.page},${Math.round(r.row)}`))].map((s) => s.split(",").map(Number));
    expect(at("Line 1 of")).toEqual([
      [0, 57],
      [0, 58],
    ]);
    const rest = at("Line 3 of");
    expect(rest.length).toBeGreaterThan(3);
    expect(rest).toEqual(rest.map((_, i) => [1, 7 + i]));
    const asides = await page.locator(".page-aside").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    const tops = await page.locator(".screen-page").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    const em = await page.locator(".script-sheet").evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect((asides[0] - tops[0]) / em).toBeCloseTo(59, 1);
    expect((asides[1] - tops[1]) / em).toBeCloseTo(6, 1);

    // Backspace where the speech goes over takes the space before it, as anywhere else.
    await page.locator(".page-turn").evaluate((turn) => getSelection()!.collapse(turn.nextSibling!, 0));
    await page.keyboard.press("Backspace");
    expect((await lines(page))[26][1]).toContain("says.Line 3 of");
    await page.keyboard.press("Control+z");
    expect((await lines(page))[26][1]).toBe(sentences);
    // The caret goes back to where it was: at the top of page two, not the end of page one.
    expect(await page.evaluate(() => getSelection()!.focusNode!.previousSibling?.nodeName)).toBe("SPAN");
    await expect(page.locator(".script-toolbar .script-pages")).toHaveText(/^Page 2 of/);
  });

  test("typed in, a paragraph that goes over to the next page keeps the caret in place as where it goes over moves", async ({ app: page }) => {
    const paragraph = Array.from({ length: 14 }, (_, i) => `She turns the key ${i + 1} times, and nothing happens at all.`).join(" ");
    const script = [...Array.from({ length: 22 }, (_, i) => L("action", `Line ${i + 1}.`)), L("action", paragraph)];
    await writeFile(page, "Paragraph.scenery", serialize({ ...sampleBoard(), drafts: [firstDraft(script)] }, { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Paragraph.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Paragraph.scenery");
    const turn = page.locator(".page-turn");
    await expect(turn).toHaveCount(1);
    /** How much of the paragraph is before the caret; and before where it goes over to page two. */
    const before = () =>
      page.evaluate(() => {
        const { focusNode, focusOffset } = getSelection()!;
        const r = document.createRange();
        const turn = document.querySelector(".page-turn")!;
        r.setStart(turn.closest(".ln")!, 0);
        r.setEnd(focusNode!, focusOffset);
        const caret = r.toString().length;
        r.setEndBefore(turn);
        return { caret, turn: r.toString().length };
      });

    // First on page one, just after the first sentence; then on page two, at the start of the last.
    for (const start of [paragraph.indexOf(" She turns the key 2"), paragraph.lastIndexOf("She turns")]) {
      await line(page, 22).evaluate((el, start) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode() as Text; t; t = walker.nextNode() as Text) {
          if (start <= t.data.length) return getSelection()!.collapse(t, start);
          start -= t.data.length;
        }
      }, start);
      const { caret, turn: was } = await before();
      const turns = new Set([was]);
      const typed = " He waits a while, and then he says it again.";
      for (let i = 1; i <= typed.length; i++) {
        await page.keyboard.type(typed[i - 1]);
        const now = await before();
        expect(now.caret, `the caret, after “${typed.slice(0, i)}”`).toBe(caret + i);
        turns.add(now.turn);
      }
      if (start < was) expect(turns.size).toBeGreaterThan(2);
      expect((await lines(page))[22][1]).toBe(paragraph.slice(0, caret) + typed + paragraph.slice(caret));
      await page.keyboard.press("Control+z");
      expect((await lines(page))[22][1]).toBe(paragraph);
    }
  });

  test("a click on the page beside the text or below it puts the caret in the text", async ({ app: page }) => {
    await openScript(page);
    await page.locator(".script-scroll").evaluate((s) => (s.scrollTop = s.scrollHeight));
    const view = (await page.locator(".script-scroll").boundingBox())!;
    const sheet = (await page.locator(".screen-page").last().boundingBox())!;
    await page.mouse.click(sheet.x + sheet.width / 2, Math.min(sheet.y + sheet.height, view.y + view.height) - 40);
    await expect(editor(page)).toBeFocused();
    const n = sampleScript().length;
    expect(await page.evaluate(() => getSelection()!.focusNode!.parentElement!.closest(".ln")!.textContent)).toBe(sampleScript()[n - 1].text.toUpperCase());
    // Beside a line, in the margin: that line.
    await line(page, 1).scrollIntoViewIfNeeded();
    const heading = (await line(page, 1).boundingBox())!;
    await page.mouse.click(heading.x - 40, heading.y + heading.height / 2);
    expect(await page.evaluate(() => getSelection()!.focusNode!.parentElement!.closest(".ln")!.textContent)).toBe("INT. TAXI - NIGHT");
  });

  test("scrolled to where a page starts and typed in there, the view stays where it is", async ({ app: page }) => {
    await openScript(page);
    const scroller = page.locator(".script-scroll");
    // Page two's top just below the top of the view: the lines at the top of it are the first in view.
    const first = await scroller.evaluate((s) => {
      const two = document.querySelectorAll(".screen-page")[1];
      s.scrollTop += two.getBoundingClientRect().top - s.getBoundingClientRect().top - 40;
      const top = two.getBoundingClientRect().top;
      return [...document.querySelectorAll(".script-text .ln")].findIndex((l) => l.getBoundingClientRect().top > top);
    });
    expect(first).toBeGreaterThan(0);
    const scrolled = await scroller.evaluate((s) => s.scrollTop);
    const where = () => scroller.evaluate((s) => new Promise<number>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(s.scrollTop)))));

    await line(page, first).click();
    await page.keyboard.press("End");
    expect(await where()).toBe(scrolled);
    await page.keyboard.type("x");
    await expect(line(page, first)).toHaveText(/x$/);
    expect(await where()).toBe(scrolled);
    await page.keyboard.press("Backspace");
    await expect(line(page, first)).not.toHaveText(/x$/);
    expect(await where()).toBe(scrolled);
  });

  test("Ctrl+wheel zooms the page; Ctrl+0 goes back to 100%", async ({ app: page }) => {
    await openScript(page);
    const pct = page.locator(".script-toolbar .pct");
    await expect(pct).toHaveText("100%");
    const sheet = (await page.locator(".script-sheet").boundingBox())!;
    const view = (await page.locator(".script-scroll").boundingBox())!;
    await page.mouse.move(view.x + view.width / 2, view.y + 200);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await expect(pct).not.toHaveText("100%");
    expect((await page.locator(".script-sheet").boundingBox())!.width).toBeGreaterThan(sheet.width);
    await page.keyboard.press("Control+0");
    await expect(pct).toHaveText("100%");
  });

  test("Ctrl+P prints the title page, then the script's pages, numbered from the second", async ({ app: page }) => {
    await openLong(page, 8);
    await page.evaluate(() => {
      const w = window as unknown as { __prints: number };
      w.__prints = 0;
      window.print = () => void w.__prints++;
    });
    await page.keyboard.press("Control+p");
    expect(await page.evaluate(() => (window as unknown as { __prints: number }).__prints)).toBe(1);
    const shown = Number((await page.locator(".script-pages").textContent())!.match(/of (\d+)/)![1]);
    // The title page is shown, to begin with: it prints first.
    await expect(page.locator("#print-root .script-page")).toHaveCount(shown + 1);
    await expect(page.locator("#print-root .script-page").first()).toHaveClass(/title-page/);
    await expect(page.locator("#print-root .script-page").nth(1).locator(".page-number")).toHaveCount(0);
    await expect(page.locator("#print-root .script-page").nth(2).locator(".page-number")).toHaveText("2.");
    await expect(page.locator("#print-root .script-page").nth(1).locator(".row").first()).toHaveText("INT. ROOM 1 - DAY");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  });

  test("FADE IN: prints at the left margin, where action goes", async ({ app: page }) => {
    await openScript(page);
    await page.evaluate(() => (window.print = () => {}));
    await page.keyboard.press("Control+p");
    const first = page.locator("#print-root .script-page .row").first();
    await expect(first).toHaveText("FADE IN:");
    await expect(first).toHaveAttribute("data-type", "action");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  });

  test("printed to a PDF: one US Letter sheet per page", async ({ app: page }, info) => {
    needsChrome(page, "print to a PDF");
    await openLong(page, 8);
    const shown = Number((await page.locator(".script-pages").textContent())!.match(/of (\d+)/)![1]);
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const path = info.outputPath("script.pdf"); // its own, should another run of it be going at once
    await page.pdf({ path, preferCSSPageSize: true });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    const pdf = readFileSync(path, "latin1");
    expect((pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(shown + 1); // and the title page
    expect(pdf).toMatch(/\/MediaBox\s*\[\s*0 0 612 792\s*\]/); // 8.5in × 11in, in points
  });

  /** The rows of text these are wrapped to. */
  const rowsOf = (page: Page, selector: string) =>
    page.locator(selector).evaluateAll((els) =>
      els.flatMap((el) => {
        const rows: string[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const r = document.createRange();
        let y = -Infinity;
        for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null)
          for (let i = 0; i < t.data.length; i++) {
            r.setStart(t, i);
            r.setEnd(t, i + 1);
            const b = r.getBoundingClientRect();
            const middle = (b.top + b.bottom) / 2;
            if (t.data[i].trim() && middle > y + 6) {
              rows.push("");
              y = middle;
            }
            rows[rows.length - 1] += t.data[i];
          }
        return rows.map((row) => row.trimEnd());
      }),
    );

  test("a line on screen ends where it does in print, at any zoom: at a dash, in Chinese, and when it's full with a word of it in bold", async ({ app: page }) => {
    const full = "The taxi driver drove along the wet motorway to the harbour. She waits.";
    await openLong(page, 0, [
      L("scene", "INT. TAXI - NIGHT"),
      { ...L("action", full), style: "0".repeat(4) + "1".repeat(4) + "0".repeat(full.length - 8) },
      L("character", "RUTH"),
      L("dialogue", "He thought we all knew about it--that the house was hers."),
      L("dialogue", "We drove as far as the harbour wall—and there he was, waiting."),
      L("dialogue", "I was going to tell her something…then I didn't."),
      L("dialogue", "She only said, “I thought you were—” and then she went."),
      L("dialogue", "Ring me any time you like on 01632-960-555."),
      // Browsers differ on these: a slash, a dash typed as two hyphens, "!" and a number after a hyphen, each where the row ends.
      L("dialogue", "We'll shoot the whole of it INT./EXT. if there's time."),
      L("dialogue", "I only ever asked you the one--what was it you said?"),
      L("dialogue", "You never told me any of that!no!never, not one word."),
      L("dialogue", "There's nobody left at all in MI-6 who'd remember it."),
      L("action", "露丝穿着司机的羊毛衫，外面披着开衫，驾车穿过空荡荡的城市。她的手机放在杯架里，正在播放一条语音留言。"),
      L("character", "露丝"),
      L("dialogue", "我不知道。也许已经太晚了，也许从来就没有开始过，谁知道呢？"),
    ]);
    for (const zoom of ["100%", "80%", "64%"]) {
      await expect(page.locator(".script-toolbar .pct")).toHaveText(zoom);
      const shown = await rowsOf(page, ".script-text .ln");
      await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
      const printed = await page.locator("#print-root .script-page:not(.title-page) .row").allTextContents();
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
      expect(shown.length).toBeGreaterThan(18);
      // Firefox draws Windows' Chinese type a whole number of pixels wide at some sizes, so less of it fits.
      const even = (rows: string[]) => (browserOf(page) === "firefox" && zoom === "80%" ? rows.filter((text) => !/[\u4e00-\u9fff]/.test(text)) : rows);
      expect(even(printed.filter((text) => text))).toEqual(even(shown));
      await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    }
  });

  test("so does a line of the title page", async ({ app: page }) => {
    const titlePage = { ...emptyTitlePage(), authors: "露丝".repeat(20), draft: "第二稿".repeat(6), contact: `The Last Fare Company, 24 Harbour Rd\n${"海港路".repeat(9)}` };
    const draft = { ...firstDraft([L("action", "Rain.")]), titlePage };
    await writeFile(page, "Long.scenery", serialize({ ...sampleBoard(), drafts: [draft] }, { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Long.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Long.scenery");
    const shown = await rowsOf(page, ".screen-title-page > div");
    expect(shown).toContain("露丝".repeat(18)); // as wide as they're tall, 36 of them fill the column
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.emulateMedia({ media: "print" });
    expect(await rowsOf(page, "#print-root .title-page > div")).toEqual(shown);
  });

  test("an empty script says there's nothing to print", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.press("Control+p");
    await expect(page.locator(".banner")).toContainText("There's nothing to print yet: the script is empty.");
  });
});

/** The Script tab's own menu: what's the script's, whichever draft. */
const scriptMenu = (page: Page) => page.getByRole("button", { name: "Script menu" });
/** The drafts menu: what's done with the draft being worked on (importing, printing, exporting). */
const draftsMenu = (page: Page) => page.locator(".script-toolbar .draft-name");
const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export this draft" });

/** The drafts menu → Export…, and the kind of file chosen. */
async function exportAs(page: Page, kind: "Final Draft" | "Fountain" | "Word" | "Scenery") {
  await draftsMenu(page).click();
  await page.getByRole("menuitem", { name: "Export…" }).click();
  await exportDialog(page).getByRole("button", { name: new RegExp(`^${kind} `) }).click();
}

test.describe("export", () => {

  test("to Final Draft, Fountain and Word, from the drafts menu, named after the project, the title page always with it", async ({ app: page }) => {
    await openScript(page);
    // The title page always goes too, even with only the title on it, and even hidden on the Script tab.
    await scriptMenu(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show title page" }).click();
    await expect(page.locator(".screen-title-page")).toHaveCount(0);
    const front = { title: "The Last Fare", page: sampleBoard().drafts[0].titlePage, always: true };
    await exportAs(page, "Final Draft");
    await expect(exportDialog(page)).toHaveCount(0);
    await expect.poll(() => readFile(page, "The Last Fare.fdx").catch(() => "")).toBe(toFdx(sampleScript(), front));
    expect((await getControls(page)).suggested).toBe("The Last Fare.fdx");

    await exportAs(page, "Fountain");
    await expect.poll(() => readFile(page, "The Last Fare.fountain").catch(() => "")).toBe(toFountain(sampleScript(), front));

    await exportAs(page, "Word");
    // A Word file is a zip: it starts "PK", and holds the document.
    await expect.poll(() => readFile(page, "The Last Fare.docx").catch(() => "")).toMatch(/^PK/);
    expect(await readFile(page, "The Last Fare.docx")).toContain("word/document.xml");
    // Exporting doesn't change which file the project is saved to.
    await expect(page.locator(".file-status")).toHaveText(savesToFiles(page) ? SAMPLE_FILE : "In this browser");

    // Next time, the kind last used has the keyboard: Enter exports to it again.
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Export…" }).click();
    await expect(exportDialog(page).getByRole("button", { name: /^Word / })).toBeFocused();
    // Nothing to say about the title page: it always goes.
    await expect(exportDialog(page)).not.toContainText("title page");
  });

  test("to Scenery: a project with only this draft in it, named after both; brought back in, it's a new draft named as its file is", async ({ app: page }) => {
    const file = "The Last Fare - Draft 2.scenery";
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "New draft", exact: true }).click();
    await expect(draftsMenu(page)).toHaveText("Draft 2");
    await line(page, 1).click();
    await page.keyboard.press("End");
    await page.keyboard.type(", LATER");
    await exportAs(page, "Scenery");
    await expect.poll(() => readExported(page, file).catch(() => "")).not.toBe("");
    expect((await getControls(page)).suggested).toBe(file);
    const { board, view } = parseBoardFile(await readExported(page, file));
    expect(board).toMatchObject({ title: "The Last Fare", cards: {}, timeline: [], scratch: {} });
    expect(board.drafts.map((d) => d.name)).toEqual(["Draft 2"]);
    expect(board.drafts[0].script[1].text).toBe("INT. TAXI - NIGHT, LATER");
    expect(board.drafts[0].titlePage).toEqual(sampleBoard().drafts[0].titlePage);
    expect(view).toMatchObject({ tab: "script", draft: board.drafts[0].id });
    // The project carries on as it was, in its own file.
    await expect(page.locator(".file-status")).toHaveText(savesToFiles(page) ? SAMPLE_FILE : "In this browser");
    await expect(page.locator(".banner")).toHaveCount(0);

    // Brought back into it.
    await controls(page, { open: file });
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect(draftsMenu(page)).toHaveText("The Last Fare - Draft 2");
    await expect(page.locator(".banner")).toContainText(`Imported “${file}” as a new draft, “The Last Fare - Draft 2”.`);

    // Opened: a project of its own, on that draft.
    await controls(page, { open: file });
    await page.getByRole("button", { name: "File" }).click();
    await page.getByRole("menuitem", { name: "Open project…" }).click();
    await expectOpened(page, file);
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");
    await expect(scriptTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(draftsMenu(page)).toHaveText("Draft 2");
    await expect(line(page, 1)).toHaveText("INT. TAXI - NIGHT, LATER");
    await cardsTab(page).click();
    await expect(page.locator(".card")).toHaveCount(0);
  });

  test("never over the project's own file: that has what it had, though the Save dialog emptied it, and it says so", async ({ app: page }) => {
    needsChrome(page, "choose the project's own file");
    await openScript(page);
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).view.tab).toBe("script");
    const before = await readFile(page, SAMPLE_FILE);
    await controls(page, { save: SAMPLE_FILE, slowPick: 300 });
    await exportAs(page, "Scenery");
    await expect(page.locator(".banner")).toContainText(
      `${SAMPLE_FILE} is this project's own file, so nothing was exported over it. Export it again under another name.`,
    );
    expect(await readFile(page, SAMPLE_FILE)).toBe(before);
    await expect(page.locator(".script-text .ln")).toHaveCount(sampleScript().length);
    await expect(page.locator(".file-status")).toHaveText(SAMPLE_FILE);
    await expect(page.locator(".file-status")).toHaveAttribute("data-state", "saved");
  });

  test("cancelling either dialog does nothing; an empty script has nothing to export", async ({ app: page }) => {
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Export…" }).click();
    await exportDialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(exportDialog(page)).toHaveCount(0);

    // Elsewhere there's only the one: it downloads at once.
    if (savesToFiles(page)) {
      await controls(page, { cancel: true });
      await exportAs(page, "Final Draft");
      await expect.poll(async () => (await getControls(page)).cancel).toBe(false);
      await expect(page.locator(".banner")).toHaveCount(0);
    }

    await line(page, 0).click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Export…" }).click();
    await expect(page.locator(".banner")).toContainText("There's nothing to export yet: the script is empty.");
    await expect(exportDialog(page)).toHaveCount(0);
  });

  test("each tab has its own menu: the script's on the Script tab, the cards' on the Cards tab; the File menu, the project's; the drafts menu, a draft's", async ({ app: page }) => {
    await page.getByRole("button", { name: "File" }).click();
    const saving = savesToFiles(page) ? [/^SaveCtrl\+S$/, /^Save As…/, /^Revert to saved$/] : [/^Download a copyCtrl\+S$/];
    await expect(page.getByRole("menuitem")).toHaveText([/^New project$/, /^Open project…Ctrl\+O$/, ...saving]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Cards menu" }).click();
    await expect(page.getByRole("menuitem")).toHaveText(["Print beat sheet…Ctrl+P"]);
    await page.keyboard.press("Escape");

    await openScript(page);
    // The script's, whichever draft: whether the title page shows on screen.
    await scriptMenu(page).click();
    const script = page.getByRole("menu", { name: "Script" });
    await expect(script.getByRole("menuitem")).toHaveCount(0);
    await expect(script.getByRole("menuitemcheckbox", { name: "Show title page" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    // A draft's: the drafts, then making drafts, then what's sent out of this one, then the rest;
    // one Import new draft…, for every kind of file.
    await draftsMenu(page).click();
    const drafts = page.locator(".draft-menu");
    await expect(drafts.getByRole("menuitem")).toHaveText([
      /^New draft$/,
      /^Import new draft…$/,
      /^Print…Ctrl\+P$/,
      /^Export…$/,
      /^Compare drafts…$/,
      /^Title page…$/,
      /^Rename draft…$/,
      /^Delete draft…$/,
    ]);
    await expect(drafts.locator("hr")).toHaveCount(3);
    await expect(drafts.getByRole("menuitem", { name: /Import draft/ })).toHaveCount(0);
  });
});

test("the help sheet on the Script tab lists the script's keys", async ({ app: page }) => {
  await openScript(page);
  await page.getByRole("button", { name: "Writing the script: help" }).click();
  await expect(page.getByRole("dialog", { name: "Writing the script" })).toContainText("Enter on an empty line");
  await expect(page.getByRole("dialog", { name: "Writing the script" })).toContainText("Bold · italic · underline");
});

test.describe("import", () => {
  const BRICK = "Title: Brick & Steel\nAuthor: Stu Maschwitz\n\nEXT. BRICK'S PATIO - DAY\n\nA gorgeous day.\n\nSTEEL\n(raising a beer)\nBeer's ready!\n\nCUT TO:\n";
  const BRICK_LINES = [
    ["scene", "EXT. BRICK'S PATIO - DAY"],
    ["action", "A gorgeous day."],
    ["character", "STEEL"],
    ["parenthetical", "(raising a beer)"],
    ["dialogue", "Beer's ready!"],
    ["transition", "CUT TO:"],
  ];

  test("the drafts menu → Import new draft…: a new draft, named after the file, nothing asked or replaced; Ctrl+Z takes it out", async ({ app: page }) => {
    await writeFile(page, "Brick.fountain", BRICK);
    await controls(page, { open: "Brick.fountain" });
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect.poll(() => lines(page)).toEqual(BRICK_LINES);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.locator(".script-toolbar .draft-label")).toHaveText("Brick");
    await expect(page.locator(".banner")).toContainText("Imported “Brick.fountain” as a new draft, “Brick”. Ctrl+Z on the Script tab takes it back.");
    // Its title page came with it; the project already had a name, so it keeps it. The draft it was on is as it was.
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts.map((d: { name: string }) => d.name)).toEqual(["Draft 1", "Brick"]);
    const file = await readBoard(page, SAMPLE_FILE);
    expect(file.drafts[1].titlePage.authors).toBe("Stu Maschwitz");
    expect(file.drafts[0].script).toEqual(sampleScript());
    await expect(page.locator(".board-title")).toHaveText("The Last Fare");

    await page.keyboard.press("Control+z");
    await expect(page.locator(".script-toolbar .draft-label")).toHaveText("Draft 1");
    await expect.poll(() => lines(page)).toEqual(sampleScript().map((l) => [l.type, l.text]));
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts).toHaveLength(1);
  });

  test("a Final Draft file dropped on the page; into a draft with nothing in it, that draft", async ({ app: page }) => {
    await blankScript(page);
    const fdx = toFdx([L("scene", "int. diner - night"), L("action", "Rain."), L("shot", "close on the cup")]);
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.items.add(new File([text], "Diner.fdx", { type: "application/xml" }));
      const at = document.querySelector(".script-scroll")!;
      at.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true }));
      at.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    }, fdx);
    await expect.poll(() => lines(page)).toEqual([
      ["scene", "INT. DINER - NIGHT"],
      ["action", "Rain."],
      ["shot", "CLOSE ON THE CUP"],
    ]);
  });

  test("a Word document dropped on the page, its title page and all", async ({ app: page }) => {
    await blankScript(page);
    const page1 = { ...emptyTitlePage(), authors: "Ruth Okafor" };
    const docx = toDocx([L("scene", "int. diner - night"), L("action", "Rain."), L("character", "maya"), L("dialogue", "Coffee.")], { title: "Diner", page: page1 });
    await page.evaluate((bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], "Diner.docx"));
      const at = document.querySelector(".script-scroll")!;
      at.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true }));
      at.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    }, [...docx]);
    await expect.poll(() => lines(page)).toEqual([
      ["scene", "INT. DINER - NIGHT"],
      ["action", "Rain."],
      ["character", "MAYA"],
      ["dialogue", "Coffee."],
    ]);
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts[0].titlePage.authors).toBe("Ruth Okafor");
  });

  test("a Celtx project dropped, a zip as a Word document is, says to export it as .fdx", async ({ app: page }) => {
    await openScript(page);
    const celtx = zip([{ name: "project.xml", data: new TextEncoder().encode("<project/>") }]);
    await page.evaluate((bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], "Pilot.celtx"));
      const at = document.querySelector(".script-scroll")!;
      at.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true }));
      at.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    }, [...celtx]);
    await expect(page.locator(".banner")).toContainText("Couldn't import Pilot.celtx. Celtx projects can't be imported. Export it as .fdx first.");
  });

  test("a file it can't read says why", async ({ app: page }) => {
    await writeFile(page, "Script.pdf", "%PDF-1.7");
    await controls(page, { open: "Script.pdf" });
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Import new draft…" }).click();
    await expect(page.locator(".banner")).toContainText("Couldn't import Script.pdf. PDFs can't be imported.");
  });
});

test.describe("title page", () => {

  test("filled in, it's saved with the project, prints before the script, and Ctrl+Z on the Script tab takes it back", async ({ app: page }) => {
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Title page…" }).click();
    const dialog = page.getByRole("dialog", { name: "Title page" });
    await expect(dialog.getByLabel("Title")).toBeFocused();
    await expect(dialog.getByLabel("Title")).toHaveValue("The Last Fare");
    await dialog.getByLabel("Author").fill("Ruth Okafor");
    await dialog.getByLabel("Contact").fill("ruth@example.com\n555 0100");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts[0].titlePage).toEqual({
      credit: "",
      authors: "Ruth Okafor",
      source: "",
      draft: "",
      contact: "ruth@example.com\n555 0100",
    });

    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const title = page.locator("#print-root .title-page");
    await expect(title).toHaveCount(1);
    const rows = title.locator(".title-middle > div");
    await expect(rows).toHaveText(["THE LAST FARE", "", "Written by", "", "Ruth Okafor"]);
    // Blank rows keep their line, as printed: every row the same height.
    await page.emulateMedia({ media: "print" });
    const heights = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    await page.emulateMedia({ media: "screen" });
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBeGreaterThan(0);
    await expect(title.locator(".title-contact")).toHaveText("ruth@example.com555 0100");
    // The script's first page follows, unnumbered; its second is page 2.
    await expect(page.locator("#print-root .script-page").nth(1).locator(".page-number")).toHaveCount(0);
    await expect(page.locator("#print-root .script-page").nth(2).locator(".page-number")).toHaveText("2.");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts[0].titlePage.authors).toBe("");
  });

  test("what's in a box is what prints: the credit as it prints, the date at a click, the page beside them; hidden, it isn't shown but still prints", async ({ app: page }) => {
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Title page…" }).click();
    const dialog = page.getByRole("dialog", { name: "Title page" });
    // No made-up examples in the boxes: the credit's the one thing filled in, as it prints.
    await expect(dialog.getByLabel("Credit")).toHaveValue("Written by");
    await expect(dialog.locator("[placeholder]")).toHaveCount(0);
    // Emptied, it's the usual one again: a name always has a credit over it.
    await dialog.getByLabel("Credit").fill("");
    await dialog.getByLabel("Author").click();
    await expect(dialog.getByLabel("Credit")).toHaveValue("Written by");

    // The page, as it prints, beside the boxes: the lines of the box being typed in stand out.
    await dialog.getByLabel("Author").fill("Ruth Okafor");
    const preview = dialog.locator(".title-preview");
    await expect(preview.locator(".title-middle > div")).toHaveText(["THE LAST FARE", "", "Written by", "", "Ruth Okafor"]);
    await expect(preview.locator(".lit")).toHaveText(["Ruth Okafor"]);

    // The keyboard goes to its box at once: a key pressed before the next frame isn't lost.
    const straightAfter = await dialog.getByLabel("Draft").evaluate(async (box) => {
      box.closest(".modal")!.querySelector<HTMLElement>(".title-today")!.click();
      await null;
      return document.activeElement === box;
    });
    expect(straightAfter).toBe(true);
    const today = await page.evaluate(() => new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }));
    await expect(dialog.getByLabel("Draft")).toHaveValue(today);
    await expect(dialog.getByLabel("Draft")).toBeFocused();
    await expect(dialog.getByRole("button", { name: "+ Today's date" })).toBeDisabled();
    await dialog.getByRole("button", { name: "+ Today's date" }).click({ force: true }); // once more: nothing
    await expect(dialog.getByLabel("Draft")).toBeFocused();
    await expect(preview.locator(".title-draft")).toHaveText(today);

    // Whether it's shown isn't asked here: that's Script → Show title page.
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    // No caption under the page beside the boxes.
    await expect(dialog).not.toContainText("As it prints");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async () => (await readBoard(page, SAMPLE_FILE)).drafts[0].titlePage).toEqual({ credit: "", authors: "Ruth Okafor", source: "", draft: today, contact: "" });

    // Hidden, it isn't shown before page 1; it still prints.
    await scriptMenu(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Show title page" }).click();
    await expect(page.locator(".screen-title-page")).toHaveCount(0);
    await scriptMenu(page).click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Show title page" })).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(page.locator("#print-root .title-page .title-middle > div")).toHaveText(["THE LAST FARE", "", "Written by", "", "Ruth Okafor"]);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  });

  test("saved just as it was, it's nothing to take back, however its file has it written", async ({ app: page }) => {
    const titlePage = { ...emptyTitlePage(), credit: "Written by", authors: "Ruth Okafor\n" };
    await writeFile(page, "Titled.scenery", serialize({ ...sampleBoard(), drafts: [{ ...firstDraft(sampleScript()), titlePage }] }, { ...DEFAULT_VIEW, tab: "script" }));
    await controls(page, { open: "Titled.scenery" });
    await page.keyboard.press("Control+o");
    await expectOpened(page, "Titled.scenery");
    const dialog = page.getByRole("dialog", { name: "Title page" });
    await page.locator(".screen-title-page").click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "false");
    await page.locator(".screen-title-page").click();
    await dialog.getByLabel("Draft").fill("Second draft");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-can-undo", "true");
  });

  test("Esc or Cancel leaves it as it was", async ({ app: page }) => {
    await openScript(page);
    await draftsMenu(page).click();
    await page.getByRole("menuitem", { name: "Title page…" }).click();
    const dialog = page.getByRole("dialog", { name: "Title page" });
    await dialog.getByLabel("Author").fill("Nobody");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(page.locator("#print-root .title-page")).toHaveCount(1);
    await expect(page.locator("#print-root .title-page")).not.toContainText("Nobody");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  });
});

test.describe("the page, as Final Draft lays it out", () => {
  test("two blank lines before a scene heading or a shot; one after it, and between the rest", async ({ app: page }) => {
    await blankScript(page);
    await page.keyboard.type("int. diner - night");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Rain.");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+1");
    await page.keyboard.type("ext. road - night");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Wind.");
    const gaps = await page.locator(".script-text .ln").evaluateAll((els) => {
      const row = parseFloat(getComputedStyle(els[0]).lineHeight);
      return els.slice(1).map((e, i) => Math.round((e.getBoundingClientRect().top - els[i].getBoundingClientRect().bottom) / row));
    });
    expect(gaps).toEqual([1, 2, 1]);
  });

  test("each element has an icon, in the toolbar and in the picker", async ({ app: page }) => {
    await blankScript(page);
    await expect(page.locator(".script-toolbar .elements button svg.el-icon")).toHaveCount(7);
    await page.keyboard.press("Enter"); // on an empty line: the picker
    await expect(page.locator(".element-picker li svg.el-icon")).toHaveCount(7);
  });
});
