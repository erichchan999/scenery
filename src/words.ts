// A few things put into words the same way wherever they're shown.

/** "1 note", "3 notes": `many` where the plural isn't `one` with an s. */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Today's date, written out: "21 December 2026". */
export const dateToday = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
