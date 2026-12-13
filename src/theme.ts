// Which theme the app is drawn in: a choice for this browser, not part of the
// board, so a board looks the same whoever opens it. Each theme is a block of
// CSS variables in src/themes/, picked by <html data-theme="…">.

import { effect, signal } from "@preact/signals";

/** The themes, in the order the pickers list them. The first is the default. */
export const THEMES = [
  { id: "dark", name: "Dark" },
  { id: "light", name: "Light" },
  { id: "sketch", name: "Sketch" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

const THEME_KEY = "scenery.theme";

function readTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.find((t) => t.id === saved)?.id ?? THEMES[0].id;
  } catch {
    return THEMES[0].id; // no storage here: the default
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
