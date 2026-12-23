// What the Script tab offers to finish a line with, as you type at its end:
// INT./EXT. and the rest of a scene heading (a place already used, then a
// time of day), a character's name already used (and V.O. or O.S. after
// "("), a transition. See SCOPE.md, "Writing a script".

import { ELEMENT, speakerName, type Script } from "./script";

export const TIMES = ["DAY", "NIGHT", "CONTINUOUS", "LATER", "MOMENTS LATER", "MORNING", "AFTERNOON", "EVENING", "DAWN", "DUSK", "SAME"];
const SCENE_STARTS = ["INT. ", "EXT. ", "INT./EXT. ", "EST. "];
const EXTENSIONS = ["V.O.", "O.S.", "O.C."];
const TRANSITIONS = ["CUT TO:", "FADE IN:", "FADE OUT.", "FADE TO:", "DISSOLVE TO:", "SMASH CUT TO:", "MATCH CUT TO:", "JUMP CUT TO:", "FADE TO BLACK."];

export interface Completion {
  /** Where in the line's text the part being finished starts: a choice replaces the text from here on. */
  from: number;
  /** What it can be finished with, the likeliest first; each is shown as it goes in. */
  items: string[];
  /** Picking one with Enter also ends the line (a name, a time of day); otherwise you carry on typing it. */
  ends: boolean;
}

/** A scene heading's start: INT., EXT., INT./EXT., I/E... */
const HEADING_START = /^\s*(?:INT\.?\s*\/\s*EXT\.?|INT\/EXT\.?|I\/E\.?|INT\.|EXT\.|EST\.|INT|EXT|EST)\s+/i;

/** The " - " (or "–", "—") before a scene heading's time of day: its last one. */
const lastDash = (text: string) => [...text.matchAll(/\s[-–—]+\s+/g)].pop();

/** The parts of a scene heading after INT. or EXT.: its place and its time of day, in capitals. */
function headingParts(text: string): { place: string; time: string } | null {
  const start = text.match(HEADING_START);
  if (!start) return null;
  const rest = text.slice(start[0].length);
  const dash = lastDash(rest);
  const place = dash ? rest.slice(0, dash.index) : rest;
  const time = dash ? rest.slice(dash.index + dash[0].length) : "";
  return { place: place.trim().toUpperCase(), time: time.trim().toUpperCase() };
}

const unique = (items: string[]) => [...new Set(items.filter(Boolean))];

/**
 * Those of `items` that `typed` is the start of, each with its `ending`. One
 * typed in full already comes first, so that Enter keeps to it (MAYA, not
 * MAYA'S MOM); with nothing to add to it, and none longer, it isn't offered.
 */
function matching(items: string[], typed: string, ending = ""): string[] {
  const t = typed.toUpperCase();
  const whole = items.find((item) => item.trimEnd() === t.trimEnd());
  const longer = items.filter((item) => item !== whole && item.startsWith(t));
  const found = whole !== undefined && (ending || longer.length) ? [whole, ...longer] : longer;
  return found.map((item) => item + ending);
}

/**
 * Characters already in the script, likeliest next first: who spoke most
 * recently before this line comes second, after whoever spoke before them
 * (in a conversation the other one answers), then the rest from the most
 * recent back, then any who only speak later on.
 */
export function namesFor(lines: Script, index: number): string[] {
  const before: string[] = [];
  for (let i = index - 1; i >= 0; i--) {
    if (lines[i].type !== "character") continue;
    const name = speakerName(lines[i].text);
    if (name && !before.includes(name)) before.push(name);
  }
  if (before.length >= 2) [before[0], before[1]] = [before[1], before[0]];
  const after = lines
    .slice(index + 1)
    .filter((l) => l.type === "character")
    .map((l) => speakerName(l.text));
  return unique([...before, ...after]);
}

/** What the line can be finished with, with the caret at `offset`; null if nothing (or the caret isn't at its end). */
export function completionFor(lines: Script, index: number, offset: number): Completion | null {
  const line = lines[index];
  if (!line || offset !== line.text.length || !ELEMENT[line.type].caps) return null;
  const text = line.text;
  const others = lines.filter((_, i) => i !== index);
  let result: Completion | null = null;

  if (line.type === "scene") {
    const start = text.match(HEADING_START);
    if (!start) {
      // Typing INT. or EXT.: once something's typed (on an empty line Enter chooses an element).
      if (text.trim()) result = { from: 0, items: matching(SCENE_STARTS, text.trimStart()), ends: false };
    } else {
      const rest = text.slice(start[0].length);
      const dash = lastDash(rest);
      const used = others.filter((l) => l.type === "scene").map((l) => headingParts(l.text));
      if (dash) {
        // After the " - ": the time of day, offered straight away.
        const times = unique([...TIMES, ...used.map((p) => p?.time ?? "")]);
        const t = dash.index + dash[0].length;
        result = { from: start[0].length + t, items: matching(times, rest.slice(t)), ends: true };
      } else if (rest.trim()) {
        const places = unique(used.map((p) => p?.place ?? ""));
        result = { from: start[0].length, items: matching(places, rest, " - "), ends: false };
      }
    }
  } else if (line.type === "character") {
    const paren = text.lastIndexOf("(");
    if (paren >= 0 && !text.slice(paren).includes(")")) {
      result = { from: paren + 1, items: matching(EXTENSIONS, text.slice(paren + 1), ")"), ends: true };
    } else if (paren < 0 && text.trim()) {
      result = { from: 0, items: matching(namesFor(lines, index), text.trimStart()), ends: true };
    }
  } else if (line.type === "transition" && text.trim()) {
    const used = others.filter((l) => l.type === "transition").map((l) => l.text.trim().toUpperCase());
    result = { from: 0, items: matching(unique([...TRANSITIONS, ...used]), text.trimStart()), ends: true };
  }
  return result && result.items.length ? result : null;
}
