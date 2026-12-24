import { render } from "preact";
import { App } from "./components/App";
import { Tooltip } from "./components/Tooltip";
import { autoSave, startUp } from "./files";
import { notice } from "./dialogs";
import { hasFiles } from "./dom";
import { installBodyClipboard } from "./bodyClip";
import { installClipboard } from "./cardClipboard";
import { APP_NAME } from "./appName";
import { SCRATCH_CARD, TIMELINE_CARD, TIMELINE_GAP } from "./model";
import { elementStyles } from "./script";
import { applyTheme } from "./theme";
import "./styles/fonts.css";
import "./styles/base.css";
import "./styles/chrome.css";
import "./styles/start.css";
import "./styles/cards.css";
import "./styles/script.css";
import "./styles/margin.css";
import "./styles/dialogs.css";
import "./styles/compare.css";
import "./styles/contrast.css";
import "./styles/print.css";
import "./themes/dark.css";
import "./themes/light.css";

// The layout code's sizes, for the stylesheet.
const rootStyle = document.documentElement.style;
rootStyle.setProperty("--tl-w", `${TIMELINE_CARD.w}px`);
rootStyle.setProperty("--tl-h", `${TIMELINE_CARD.h}px`);
rootStyle.setProperty("--tl-gap", `${TIMELINE_GAP}px`);
rootStyle.setProperty("--sc-w", `${SCRATCH_CARD.w}px`);
rootStyle.setProperty("--sc-h", `${SCRATCH_CARD.h}px`);
// Where each element of the script sits on the page.
const elements = document.createElement("style");
elements.textContent = [elementStyles(".script-text"), elementStyles(".compare-cell"), elementStyles(".script-page", true)].join("\n");
document.head.append(elements);
applyTheme();

// A file dropped anywhere but the script's page (which imports it) does
// nothing, rather than the browser opening it in place of the app.
for (const type of ["dragover", "drop"] as const) {
  window.addEventListener(type, (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
}

// A bug shouldn't fail silently: say so, in the banner under the top bar.
function reportError(reason: unknown) {
  const text = reason instanceof Error ? reason.message : String(reason ?? "unknown error");
  if (text.includes("ResizeObserver loop")) return; // harmless browser noise
  const saving = autoSave.value ? "Your project keeps saving as usual; if" : "If";
  notice.value = `Something went wrong in ${APP_NAME} (${text}). ${saving} anything looks wrong, Ctrl+Z may put it right.`;
}
window.addEventListener("error", (e) => reportError(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => reportError(e.reason));

// On the website (not when opened from disk): installable as an app, and
// still opens when you're offline.
if (location.protocol === "https:" || location.hostname === "localhost") {
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "manifest.webmanifest";
  document.head.append(manifest);
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("Offline support isn't available:", e));
    });
  }
}

render(<App />, document.getElementById("app")!);
// Over everything, dialogs and all.
const tips = document.createElement("div");
document.body.append(tips);
render(<Tooltip />, tips);
installClipboard();
installBodyClipboard();
void startUp();
