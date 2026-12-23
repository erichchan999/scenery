// Reading what was saved (a project file, something copied) forgivingly:
// whatever isn't what's expected is taken as nothing.

/** An object (not a list, not null). */
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A list; an empty one, for anything else. */
export const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);

/** Some text; "", for anything else. */
export const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Text from elsewhere with its lines ended as they are here: Windows' line ends, and the soft returns copied from Pages, Keynote or PowerPoint. */
export const newlines = (text: string) => text.replace(/\r\n?|[\v\u2028\u2029]/g, "\n");

/** Text without what can't be seen in it, such as a web page's marks for where a word may be split: a word with one in it wouldn't be found. */
export const seen = (text: string) => text.replace(/[\u00ad\u200b\u2060\ufeff]/g, "");

/** A number that is one (not NaN, not infinite). */
export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
