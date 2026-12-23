// Night or day: the app drawn dark or light. A choice for this browser, not
// part of the project, so a project looks the same whoever opens it. Each
// theme is a block of CSS variables in src/themes/, picked by
// <html data-theme="…">.

import { effect, signal } from "@preact/signals";
import { screen } from "./files";
import { recall, remember } from "./prefs";

export type ThemeId = "dark" | "light";

const THEME_KEY = "scenery.theme";

/** Light to begin with (index.html says the same, before anything's drawn). */
const readTheme = (): ThemeId => (recall(THEME_KEY) === "dark" ? "dark" : "light");

export const theme = signal<ThemeId>(readTheme());

/** Switch theme, and remember it in this browser. */
function setTheme(id: ThemeId) {
  theme.value = id;
  remember(THEME_KEY, id);
}

/** Night to day, or day to night. */
export const toggleTheme = () => setTheme(theme.value === "dark" ? "light" : "dark");

/** Draw the page in the chosen theme, now and whenever it changes, here or in another tab. */
export function applyTheme() {
  const meta = document.createElement("meta");
  meta.name = "theme-color"; // an installed app's title bar
  document.head.append(meta);
  effect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.value;
    // The colour of the top of the window, which it carries on: the sky's, on the start screen.
    meta.content = getComputedStyle(root).getPropertyValue(screen.value === "start" ? "--sky-top" : "--chrome").trim();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === THEME_KEY) theme.value = readTheme();
  });
}
