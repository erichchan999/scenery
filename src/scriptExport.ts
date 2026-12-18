// The script in the two standard screenplay file formats other programs
// open: Final Draft (.fdx), the industry's own, and Fountain (.fountain),
// the open plain-text one. See SCOPE.md, "Print and export".

import { CONTINUED, continuedLines, inParens, isBlank, shown, type ScriptLine, type Script } from "./script";

// ---------- Final Draft ----------

const FDX_TYPE: Record<ScriptLine["type"], string> = {
  scene: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  shot: "Shot",
};

/** Text safe inside XML: its special characters escaped, and the control characters XML can't hold left out. */
const xml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * A Final Draft file: each line a paragraph of its element. Final Draft lays
 * it out in its own standard format and adds its own (CONT'D)s and (MORE)s,
 * so the automatic ones aren't written in.
 */
export function toFdx(lines: Script): string {
  const paragraphs = lines
    .filter((l) => !isBlank(l))
    .map((l) => {
      const text = l.type === "parenthetical" ? inParens(l.text) : shown(l).trim();
      return `    <Paragraph Type="${FDX_TYPE[l.type]}">\n      <Text>${xml(text)}</Text>\n    </Paragraph>`;
    });
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="1">',
    "  <Content>",
    ...paragraphs,
    "  </Content>",
    "</FinalDraft>",
    "",
  ].join("\n");
}

// ---------- Fountain ----------

/** Starts as Fountain recognises a scene heading. */
const SCENE_START = /^(?:int|ext|est|i\/e)[. ]/i;

/** Title page keys: a first line like these would be read as the title page. */
const TITLE_KEY = /^(?:title|credit|authors?|source|notes|draft date|date|contact(?: info)?|copyright|revision)\s*:/i;

/** `*` and `_` mark emphasis in Fountain: written as themselves. */
const escapeMarkup = (text: string) => text.replace(/([*_\\])/g, "\\$1");

const hasLetters = (t: string) => /\p{L}/u.test(t);
const isCaps = (t: string) => hasLetters(t) && t === t.toUpperCase();

/**
 * Would Fountain read this line of action as something else? Then it's
 * marked as action with "!": a scene heading's start, a transition (capitals
 * ending in TO:), or a character Fountain uses for markup at the start.
 */
function needsActionMark(text: string, first: boolean) {
  const t = text.trimStart();
  return SCENE_START.test(t) || (isCaps(t) && /TO:$/.test(t.trimEnd())) || /^[!@~=#>.\[\/]/.test(t) || /^\s*$/.test(t) || (first && TITLE_KEY.test(t));
}

/**
 * The script as Fountain: blank lines between elements, as Fountain wants,
 * and each element marked where Fountain wouldn't otherwise know it (a scene
 * heading without INT. or EXT. starts with ".", a transition that doesn't
 * end in TO: with ">", and so on). Fountain adds no (CONT'D)s of its own,
 * so the automatic ones are written in, as they print.
 */
export function toFountain(lines: Script): string {
  const continued = continuedLines(lines);
  const blocks: string[] = [];
  let speech: string[] | null = null; // the speech being written, if any
  let lastInSpeech: ScriptLine["type"] | null = null;

  const end = () => {
    if (speech) blocks.push(speech.join("\n"));
    speech = null;
    lastInSpeech = null;
  };
  const action = (text: string) => {
    end();
    blocks.push(needsActionMark(text, blocks.length === 0) ? `!${escapeMarkup(text)}` : escapeMarkup(text));
  };

  lines.forEach((line, i) => {
    if (isBlank(line)) return;
    const text = shown(line).trim();
    switch (line.type) {
      case "scene": {
        end();
        const t = text.replace(/^\.+/, "");
        blocks.push(SCENE_START.test(t) ? t : `.${t}`);
        break;
      }
      case "action":
        action(shown(line).trimEnd());
        break;
      case "shot":
        action(text);
        break;
      case "transition":
        end();
        blocks.push(isCaps(text) && /TO:$/.test(text) ? text : `> ${text}`);
        break;
      case "character": {
        end();
        const name = continued.has(i) ? `${text} ${CONTINUED}` : text;
        // Fountain knows a name by its capitals; one with no letters, or followed by no dialogue, is marked with "@".
        const next = lines.slice(i + 1).find((l) => !isBlank(l));
        const speaks = next?.type === "dialogue" || next?.type === "parenthetical";
        speech = [hasLetters(name.replace(/\(.*$/, "")) && speaks ? name : `@${name}`];
        lastInSpeech = "character";
        break;
      }
      case "parenthetical":
      case "dialogue": {
        if (!speech) {
          // No one to say it: it's written as action.
          action(line.type === "parenthetical" ? inParens(line.text) : text);
          break;
        }
        const s: string[] = speech;
        if (line.type === "parenthetical") s.push(inParens(line.text));
        else {
          // A second paragraph of dialogue: Fountain keeps it in the speech with a line of two spaces.
          if (lastInSpeech === "dialogue") s.push("  ");
          s.push(escapeMarkup(text));
        }
        lastInSpeech = line.type;
        break;
      }
    }
  });
  end();
  return blocks.join("\n\n") + "\n";
}
