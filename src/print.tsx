// Printing: the Cards tab's timeline as a beat sheet, or the Script tab's
// screenplay, page by page (to paper, or to a PDF from the print dialog).
//
// The page to print is drawn into its own element (#print-root) just before
// printing and removed afterwards; the print styles hide the app meanwhile.
// It's drawn synchronously, so printing from the browser's own menu works too.

import { render } from "preact";
import { UNTITLED, dividerName, sceneNumbers, type Board, type Draft, type Tab } from "./model";
import { board, currentDraft, showTitlePage, tab } from "./store";
import { notice } from "./files";
import { colorStyle } from "./components/CardView";
import { isEmptyScript } from "./script";
import { paginate } from "./paginate";
import { TITLE_ROW, titlePageText } from "./titlePage";
import { Marked } from "./components/Marked";

let root: HTMLElement | null = null;

function mountPrint(what: Tab) {
  if (!root) {
    root = document.createElement("div");
    root.id = "print-root";
    document.body.append(root);
  }
  render(what === "script" ? <ScriptPages title={board.value.title} draft={currentDraft()} withTitlePage={showTitlePage.value} /> : <BeatSheet board={board.value} />, root);
  document.body.classList.add("printing");
}

function unmountPrint() {
  if (root) render(null, root);
  document.body.classList.remove("printing");
}

/** Open the browser's print dialog with the beat sheet; or say why there's nothing to print. */
export function printBeatSheet() {
  if (!board.value.timeline.some((i) => i.type === "card")) {
    notice.value = "There's nothing to print yet: the timeline has no scenes.";
    return;
  }
  mountPrint("cards");
  window.print();
}

/** Open the browser's print dialog with the script (where it can be saved as a PDF); or say why there's nothing to print. */
export function printScript() {
  if (isEmptyScript(currentDraft().script)) {
    notice.value = "There's nothing to print yet: the script is empty.";
    return;
  }
  mountPrint("script");
  window.print();
}

/** Ctrl+P: what the tab showing prints. */
export const printTab = () => (tab.value === "script" ? printScript() : printBeatSheet());

// ---------- The beat sheet ----------

function BeatSheet({ board: b }: { board: Board }) {
  const numbers = sceneNumbers(b.timeline);
  const date = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  return (
    <div class="print-beats">
      <style>{"@page { size: portrait; margin: 0; }"}</style>
      {/* The empty header and footer rows repeat on every page: they're the top and bottom margins. */}
      <table class="beats">
        <thead>
          <tr>
            <td class="page-gap" colSpan={3} />
          </tr>
        </thead>
        <tfoot>
          <tr>
            <td class="page-gap" colSpan={3} />
          </tr>
        </tfoot>
        <tbody>
          <tr class="beats-title">
            <td colSpan={3}>
              <h1>{b.title}</h1>
              <p>
                Beat sheet · {numbers.size} {numbers.size === 1 ? "scene" : "scenes"} · {date}
              </p>
            </td>
          </tr>
          {b.timeline.map((item) => {
            if (item.type === "divider") {
              return (
                <tr class="beats-divider" key={item.id}>
                  <td colSpan={3}>{dividerName(item.label)}</td>
                </tr>
              );
            }
            const card = b.cards[item.id];
            return (
              <tr class="beat" key={item.id}>
                <td class="beat-num">{numbers.get(item.id)}</td>
                <td class="beat-color">{card.color && <span style={colorStyle(card.color)} />}</td>
                <td class="beat-text">{card.text.trim() ? card.text : UNTITLED}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------- The script ----------

/**
 * The title page (printed while the Script tab shows it, even with only the
 * title on it): the title a third of the way down with who wrote it under
 * it, the draft bottom right, contact details bottom left. It has no page number, and the script's pages count from 1
 * after it.
 */
export function TitlePageSheet({ title, draft }: { title: string; draft: Draft }) {
  const t = titlePageText(title, draft.titlePage);
  // A blank row still takes its line: "\u00a0", as an empty block has no height.
  const lines = (rows: string[]) => rows.map((r, i) => <div key={i}>{r || "\u00a0"}</div>);
  return (
    <section class="script-page title-page">
      <div class="title-middle" style={{ top: `${TITLE_ROW / 6}in` }}>
        {lines(t.middle)}
      </div>
      {t.contact.length > 0 && <div class="title-contact">{lines(t.contact)}</div>}
      {t.draft.length > 0 && <div class="title-draft">{lines(t.draft)}</div>}
    </section>
  );
}

/**
 * The script on US Letter pages, laid out by paginate.ts (the same pages the
 * Script tab shows), each row in its element's place; page numbers top right
 * from page 2, as is usual. The title page first, if it's shown (as the
 * Script tab shows it).
 */
function ScriptPages({ title, draft, withTitlePage }: { title: string; draft: Draft; withTitlePage: boolean }) {
  const pages = paginate(draft.script);
  return (
    <div class="print-script">
      <style>{"@page { size: 8.5in 11in; margin: 0; }"}</style>
      {withTitlePage && <TitlePageSheet title={title} draft={draft} />}
      {pages.map((p, i) => (
        <section class="script-page" key={i}>
          {i > 0 && <div class="page-number">{i + 1}.</div>}
          {p.rows.map((r, j) => (
            <div class="row" data-type={r.kind} key={j}>
              <Marked text={r.text} style={r.style} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

if (typeof window !== "undefined") {
  // Printing from the browser's menu rather than ours: what the tab showing prints, all the same.
  window.addEventListener("beforeprint", () => {
    if (!document.body.classList.contains("printing") && document.querySelector(".app")) mountPrint(tab.value);
  });
  window.addEventListener("afterprint", unmountPrint);
}
