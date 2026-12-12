import { render } from "preact";
import { App } from "./components/App";
import { autoSave, notice, startUp } from "./files";
import { installClipboard } from "./clipboard";
import { APP_NAME } from "./appName";
import "./styles.css";

// A bug shouldn't fail silently: say so, in the banner under the top bar.
function reportError(reason: unknown) {
  const text = reason instanceof Error ? reason.message : String(reason ?? "unknown error");
  if (text.includes("ResizeObserver loop")) return; // harmless browser noise
  const saving = autoSave.value ? "Your board keeps saving as usual; if" : "If";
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
installClipboard();
void startUp();
