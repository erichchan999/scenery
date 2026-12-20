// Reading what was saved (a project file, something copied) forgivingly:
// whatever isn't what's expected is taken as nothing.

/** An object (not a list, not null). */
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A list; an empty one, for anything else. */
export const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);

/** Some text; "", for anything else. */
export const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A number that is one (not NaN, not infinite). */
export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
