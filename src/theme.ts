// Night or day: the app drawn dark or light. A choice for this browser, not
// part of the project, so a project looks the same whoever opens it. Each
// theme is a block of CSS variables in src/themes/, picked by
// <html data-theme="…">.

import { effect, signal } from "@preact/signals";

export type ThemeId = "dark" | "light";

/** Dark to begin with. */
const DEFAULT: ThemeId = "dark";

const THEME_KEY = "scenery.theme";

function readTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
    // Sketch, a theme there used to be, was drawn on white.
    if (saved === "sketch") return "light";
    return DEFAULT;
  } catch {
    return DEFAULT; // no storage here: the default
  }
}

export const theme = signal<ThemeId>(readTheme());

/** Switch theme, and remember it in this browser. */
export function setTheme(id: ThemeId) {
  theme.value = id;
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    // Not remembered next time; it still applies now.
  }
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
    meta.content = getComputedStyle(root).getPropertyValue("--panel").trim();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === THEME_KEY) theme.value = readTheme();
  });
}
