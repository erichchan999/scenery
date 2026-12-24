// A few things put into words (and names) the same way wherever they're shown.

/** "1 note", "3 notes": `many` where the plural isn't `one` with an s. */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Today's date, written out: "21 December 2026". */
export const dateToday = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/** A name none of `taken` is, whatever their capitals: `base`, or "base 2", "base 3"... */
export function unusedName(base: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** A file's name without its extension: "Big Fish.fdx" → "Big Fish". */
export const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, "").trim();

/** What went wrong, as the browser says it; and which kind of thing that was. */
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const errorName = (e: unknown) => (e instanceof Error ? e.name : "");
