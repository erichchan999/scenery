// What comments, replies and notes say: a run of blocks, each some text,
// some lines of script (elements and all), a picture, or a song or playlist
// on Spotify. See SCOPE.md, "Comments" and "Notes".

import type { Block } from "./model";
import { ELEMENTS, lineOf, linesToText, type ElementType, type ScriptLine } from "./script";

export const textBlock = (text: string): Block => ({ type: "text", text });

/** Just some text, as a body: nothing at all, if it's blank. */
export const textBody = (text: string): Block[] => (text.trim() ? [textBlock(text)] : []);

const blank = (l: ScriptLine) => l.text.trim() === "";

/**
 * A body as it's kept: text trimmed, blank text and script with nothing
 * written in it left out, text next to text joined into one, and script
 * without the blank lines at either end of it.
 */
export function cleanBody(body: readonly Block[]): Block[] {
  const out: Block[] = [];
  for (const b of body) {
    if (b.type === "text") {
      const text = b.text.replace(/\r\n?/g, "\n").trim();
      if (!text) continue;
      const last = out[out.length - 1];
      if (last?.type === "text") out[out.length - 1] = textBlock(`${last.text}\n\n${text}`);
      else out.push(textBlock(text));
    } else if (b.type === "script") {
      let from = 0;
      let to = b.lines.length;
      while (from < to && blank(b.lines[from])) from++;
      while (to > from && blank(b.lines[to - 1])) to--;
      if (from < to) out.push({ type: "script", lines: b.lines.slice(from, to).map((l) => lineOf(l.type, l.text, l.style)) });
    } else if (b.type === "spotify" && !b.url) {
      // A song not yet put in (its link still to paste): nothing.
      continue;
    } else {
      out.push(b);
    }
  }
  return out;
}

/** It says nothing: no text, no script, no picture, no song. */
export const isEmptyBody = (body: readonly Block[]) => cleanBody(body).length === 0;

/** The two say the same. */
export const sameBody = (a: readonly Block[], b: readonly Block[]) => a === b || JSON.stringify(cleanBody(a)) === JSON.stringify(cleanBody(b));

/** What it says, as plain text: its text, its script as it would read on the page, [picture], [Spotify]. */
export function bodyText(body: readonly Block[]): string {
  return body
    .map((b) => (b.type === "text" ? b.text : b.type === "script" ? linesToText(b.lines) : b.type === "image" ? `[Picture${b.alt ? `: ${b.alt}` : ""}]` : `[Spotify: ${b.url}]`))
    .filter((t) => t.trim())
    .join("\n\n");
}

/** Its first line of text, cut short if it's long: "A note about the bus…". */
export function bodySummary(body: readonly Block[], max = 60): string {
  const first = bodyText(cleanBody(body)).split("\n").find((l) => l.trim()) ?? "";
  const t = first.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

// ---------- Spotify ----------

const SPOTIFY_KINDS = ["track", "album", "playlist", "episode", "show", "artist"] as const;
export type SpotifyKind = (typeof SPOTIFY_KINDS)[number];

export interface SpotifyLink {
  kind: SpotifyKind;
  id: string;
  /** The link as Spotify gives it to share: https://open.spotify.com/track/… */
  url: string;
  /** Its player, to show in a frame. */
  embed: string;
}

const kinds = SPOTIFY_KINDS.join("|");
const WEB = new RegExp(`^(?:https?://)?open\\.spotify\\.com/(?:intl-[a-z]{2}(?:-[a-z]{2})?/)?(?:embed/)?(?:user/[^/?#]+/)?(${kinds})/([A-Za-z0-9]{8,40})(?:[/?#].*)?$`, "i");
const URI = new RegExp(`^spotify:(${kinds}):([A-Za-z0-9]{8,40})$`, "i");

/** A link to something on Spotify (as its Share → Copy link gives it, or a spotify: address); null if it isn't one. */
export function spotifyLink(text: string): SpotifyLink | null {
  const t = text.trim();
  const m = WEB.exec(t) ?? URI.exec(t);
  if (!m) return null;
  const kind = m[1].toLowerCase() as SpotifyKind;
  const id = m[2];
  return { kind, id, url: `https://open.spotify.com/${kind}/${id}`, embed: `https://open.spotify.com/embed/${kind}/${id}` };
}

// ---------- Reading ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const size = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/** Pictures the project keeps itself, as data: an address anywhere else could tell someone it was looked at. */
const PICTURE = /^data:image\/(?:png|jpeg|gif|webp|avif|bmp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/;
export const isPictureData = (src: string) => PICTURE.test(src);

/** Lines of script as saved, forgivingly. */
export function readLines(data: unknown): ScriptLine[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isObject).map((l) =>
    lineOf(
      ELEMENTS.includes(l.type as ElementType) ? (l.type as ElementType) : "action",
      // One element is one line of text: a line break inside one would make two.
      str(l.text).replace(/\r\n?|\n/g, " "),
      typeof l.style === "string" && /^[0-7]*$/.test(l.style) ? l.style : undefined,
    ),
  );
}

/** A body as saved, forgivingly: whatever isn't a block it knows is left out. */
export function readBody(data: unknown): Block[] {
  const out: Block[] = [];
  for (const b of Array.isArray(data) ? data : []) {
    if (!isObject(b)) continue;
    if (b.type === "text") out.push(textBlock(str(b.text).replace(/\r\n?/g, "\n")));
    else if (b.type === "script") out.push({ type: "script", lines: readLines(b.lines) });
    else if (b.type === "image" && isPictureData(str(b.src))) out.push({ type: "image", src: str(b.src).replace(/\s+/g, ""), alt: str(b.alt), width: size(b.width), height: size(b.height) });
    else if (b.type === "spotify") {
      const link = spotifyLink(str(b.url));
      if (link) out.push({ type: "spotify", url: link.url });
    }
  }
  return cleanBody(out);
}
