// Printing: the timeline as a beat sheet.
//
// The page to print is drawn into its own element (#print-root) just before
// printing and removed afterwards; the print styles hide the app meanwhile.
// It's drawn synchronously, so printing from Chrome's own menu works too.

import { render } from "preact";
import { sceneNumbers, type Board, type Card } from "./model";
import { board } from "./store";
import { notice } from "./files";

let root: HTMLElement | null = null;

export function mountPrint() {
  if (!root) {
    root = document.createElement("div");
    root.id = "print-root";
    document.body.append(root);
  }
  render(<BeatSheet board={board.value} />, root);
  document.body.classList.add("printing");
}

export function unmountPrint() {
  if (root) render(null, root);
  document.body.classList.remove("printing");
}

export const sceneTotal = (b: Board) => b.timeline.filter((i) => i.type === "card").length;

/** Open Chrome's print preview with the beat sheet; or say why there's nothing to print. */
export function printBeatSheet() {
  if (sceneTotal(board.value) === 0) {
    notice.value = "There's nothing to print yet: the timeline has no scenes.";
    return;
  }
  mountPrint();
  window.print();
}

// ---------- The printed page ----------

const colorStyle = (card: Card) => (card.color ? { "--c": `var(--${card.color})` } : undefined);

export function BeatSheet({ board: b }: { board: Board }) {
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
                <tr class="beats-act" key={item.id}>
                  <td colSpan={3}>{item.label || "Untitled section"}</td>
                </tr>
              );
            }
            const card = b.cards[item.id];
            return (
              <tr class="beat" key={item.id}>
                <td class="beat-num">{numbers.get(item.id)}</td>
                <td class="beat-color">{card.color && <span style={colorStyle(card)} />}</td>
                <td class="beat-text">
                  <b>{card.heading || "Untitled"}</b>
                  {card.summary && <span class="beat-summary">{card.summary}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

if (typeof window !== "undefined") {
  // Printing from Chrome's menu rather than ours: the beat sheet all the same.
  window.addEventListener("beforeprint", () => {
    if (!document.body.classList.contains("printing") && document.querySelector(".app")) mountPrint();
  });
  window.addEventListener("afterprint", unmountPrint);
}
