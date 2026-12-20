// What this browser remembers between visits, apart from any project: the
// theme, the tabs last used, what's shown beside the page... Where there's
// no storage (some private windows), nothing is: each setting still
// applies while the page is open.

/** What's kept under `key`; null if nothing is (or nothing can be). */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What's kept under `key`, read as JSON; null if nothing readable is. */
export function recallJSON(key: string): unknown {
  try {
    return JSON.parse(recall(key) ?? "null");
  } catch {
    return null;
  }
}

/** Keep `value` under `key`, for next time. */
export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered next time; it still applies now.
  }
}
