// When something was done (a comment written, a project changed), shown short.

/** "3:04 PM" today, "Dec 20" this year, "Dec 20, 2025" before; "" if `at` (a time as files keep it, or in milliseconds) isn't one. */
export function shortWhen(at: string | number, now = new Date()): string {
  const t = new Date(at);
  if (!at || Number.isNaN(t.getTime())) return "";
  if (t.toDateString() === now.toDateString()) return t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return t.toLocaleDateString(undefined, t.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** When it was done, short, and all of it on hover; nothing if that isn't known. */
export function When({ at }: { at: string }) {
  const short = shortWhen(at);
  if (!short) return null;
  return (
    <time dateTime={at} title={new Date(at).toLocaleString()}>
      {short}
    </time>
  );
}
