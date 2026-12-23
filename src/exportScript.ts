// The script in the two standard screenplay file formats other programs
// open: Final Draft (.fdx), the industry's own, and Fountain (.fountain),
// the open plain-text one. See SCOPE.md, "Print and export".

import {
  BOLD,
  CONTINUED,
  ITALIC,
  UNDERLINE,
  atLeft,
  continuedLines,
  isBlank,
  isCaps,
  looksLikeSceneHeading,
  printed,
  runsOf,
  shown,
  trimMarked,
  type MarkedText,
  type ScriptLine,
  type Script,
} from "./script";
import { DEFAULT_CREDIT, hasTitlePage, type TitlePage } from "./model";
import { isCue } from "./importScript";
import { fieldLines, titlePageRows, titlePageText } from "./titlePage";

/** The script's title page and the title on it (the project's); left out if there's nothing on it. */
export interface Front {
  title: string;
  page: TitlePage;
  /** Put in even with nothing on it but the title (as the Script tab shows it). */
  always?: boolean;
}

/** There's a title page to write. */
export const withFront = (front: Front | undefined): front is Front => !!front && (!!front.always || hasTitlePage(front.page));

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
export const xml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** How Final Draft names a mark: "Bold+Underline". */
const fdxStyle = (mark: number) => [mark & BOLD ? "Bold" : "", mark & ITALIC ? "Italic" : "", mark & UNDERLINE ? "Underline" : ""].filter(Boolean).join("+");

/**
 * The title page as Final Draft keeps it: a paragraph a line, the empty ones
 * spacing it out as it prints (the title a third of the way down, contact
 * details at the bottom left with the draft just above them, on the right).
 */
function fdxTitlePage({ title, page }: Front): string[] {
  const t = titlePageText(title, page);
  const para = (text: string, align: "Left" | "Center" | "Right") =>
    `      <Paragraph Alignment="${align}" FirstIndent="0.00" Leading="Regular" LeftIndent="1.50" RightIndent="7.50" SpaceBefore="0" Spacing="1" StartsNewPage="No">\n        <Text>${xml(text)}</Text>\n      </Paragraph>`;
  const { top, gap, bottom } = titlePageRows(t);
  return [
    "  <TitlePage>",
    "    <Content>",
    ...Array.from({ length: top }, () => para("", "Center")),
    ...t.middle.map((l) => para(l, "Center")),
    ...Array.from({ length: bottom.length ? gap : 0 }, () => para("", "Left")),
    ...bottom.map(([l, a]) => para(l, a === "left" ? "Left" : "Right")),
    "    </Content>",
    "  </TitlePage>",
  ];
}

/**
 * A Final Draft file: each line a paragraph of its element, and the title
 * page if there is one. Final Draft lays it out in its own standard format
 * (two blank lines before a scene heading, and so on) and adds its own
 * (CONT'D)s and (MORE)s, so the automatic ones aren't written in.
 */
export function toFdx(lines: Script, front?: Front): string {
  const left = atLeft(lines);
  const paragraphs = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => !isBlank(l))
    .map(({ l, i }) => {
      const t = trimMarked(printed(l));
      // Bold, italic and underlined runs, each a Text of its own.
      const runs = runsOf(t.text, t.style).map((r) => `      <Text${r.mark ? ` Style="${fdxStyle(r.mark)}"` : ""}>${xml(r.text)}</Text>`);
      // A transition at the left margin as a General paragraph, which Final Draft puts there.
      return `    <Paragraph Type="${left.has(i) ? "General" : FDX_TYPE[l.type]}">\n${runs.join("\n")}\n    </Paragraph>`;
    });
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="1">',
    "  <Content>",
    ...paragraphs,
    "  </Content>",
    ...(withFront(front) ? fdxTitlePage(front) : []),
    "</FinalDraft>",
    "",
  ].join("\n");
}

// ---------- Fountain ----------

/** Title page keys: a first line like these would be read as the title page. */
const TITLE_KEY = /^(?:title|credit|authors?|source|notes|draft date|date|contact(?: info)?|copyright|revision)\s*:/i;

/** What a line starts with when it's marked as what it is (or as a note, or to be left out). */
const MARK = /^[!@~=#>.\[\/]/;

/** Capitals ending in TO:, as Fountain recognises a transition. */
const isCut = (t: string) => isCaps(t) && /TO:$/.test(t);

/** `*` and `_` mark emphasis in Fountain: written as themselves. */
const escapeMarkup = (text: string) => text.replace(/([*_\\])/g, "\\$1");

/** Text with its bold (**), italic (*) and underlined (_) runs marked as Fountain marks them, and everything else escaped. */
const markRuns = (text: string, style: string) =>
  runsOf(text, style)
    .map((r) => {
      const core = r.text.trim();
      if (!r.mark || !core) return escapeMarkup(r.text);
      const lead = r.text.slice(0, r.text.length - r.text.trimStart().length);
      const trail = r.text.slice(r.text.trimEnd().length);
      const stars = "*".repeat((r.mark & BOLD ? 2 : 0) + (r.mark & ITALIC ? 1 : 0));
      const under = r.mark & UNDERLINE ? "_" : "";
      return `${lead}${under}${stars}${escapeMarkup(core)}${stars}${under}${trail}`;
    })
    .join("");

/**
 * The same, with no slash just before a star: that would start a boneyard,
 * and what's marked would be left out. A slash that would be there goes with
 * what's straight after it instead, or is plain if nothing is.
 */
function fountainMarked({ text, style }: MarkedText): string {
  const out = markRuns(text, style);
  if (!out.includes("/*")) return out;
  const marks = [...style];
  for (let i = marks.length - 1; i >= 0; i--) if (text[i] === "/") marks[i] = /\S/.test(text[i + 1] ?? "") ? marks[i + 1] : "0";
  return markRuns(text, marks.join(""));
}

/**
 * Would Fountain read this line of action as something else? Then it's
 * marked as action with "!": a scene heading's start, a transition (capitals
 * ending in TO:), or a character Fountain uses for markup at the start.
 */
function needsActionMark(text: string, first: boolean) {
  const t = text.trim();
  return !t || looksLikeSceneHeading(t) || isCut(t) || MARK.test(t) || (first && TITLE_KEY.test(t));
}

/** Would Fountain know this name, with what's said under it, as one? Else it's marked with "@". */
const readsAsName = (name: string, first: boolean) => isCue(name) && !looksLikeSceneHeading(name) && !MARK.test(name) && !(first && TITLE_KEY.test(name));

/** The title page as Fountain's keys at the top of the file, with a blank line after them. */
function fountainTitlePage({ title, page }: Front): string {
  // (An empty line would end the title page.)
  const entry = (key: string, text: string[]) => {
    const lines = text.filter((l) => l.trim()).map(escapeMarkup);
    return lines.length > 1 ? `${key}:\n${lines.map((l) => `    ${l}`).join("\n")}` : `${key}: ${lines[0] ?? ""}`;
  };
  const out = [entry("Title", [title.trim()])];
  const authors = fieldLines(page.authors);
  if (authors.length) out.push(entry("Credit", [page.credit.trim() || DEFAULT_CREDIT]), entry(authors.length > 1 ? "Authors" : "Author", authors));
  const fields: [string, string][] = [
    ["Source", page.source],
    ["Draft date", page.draft],
    ["Contact", page.contact],
  ];
  for (const [key, text] of fields) if (fieldLines(text).length) out.push(entry(key, fieldLines(text)));
  return out.join("\n") + "\n\n";
}

/**
 * The script as Fountain: the title page's keys first, if it has one; blank
 * lines between elements, as Fountain wants, and each element marked where
 * Fountain wouldn't otherwise know it (a scene heading without INT. or EXT.
 * starts with ".", a transition that doesn't end in TO: with ">", and so on).
 * Fountain adds no (CONT'D)s of its own, so the automatic ones are written
 * in, as they print.
 */
export function toFountain(lines: Script, front?: Front): string {
  const titled = withFront(front);
  const continued = continuedLines(lines);
  const left = atLeft(lines);
  const blocks: string[] = [];
  let speech: string[] | null = null; // the speech being written, if any
  let lastInSpeech: ScriptLine["type"] | null = null;

  const end = () => {
    if (speech) blocks.push(speech.join("\n"));
    speech = null;
    lastInSpeech = null;
  };
  const action = (t: MarkedText) => {
    end();
    blocks.push(needsActionMark(t.text, blocks.length === 0 && !titled) ? `!${fountainMarked(t)}` : fountainMarked(t));
  };

  lines.forEach((line, i) => {
    if (isBlank(line)) return;
    const text = shown(line).trim();
    switch (line.type) {
      case "scene": {
        end();
        const t = text.replace(/^\.+/, "");
        blocks.push(looksLikeSceneHeading(t) ? escapeMarkup(t) : `.${escapeMarkup(t)}`);
        break;
      }
      case "action":
        action(trimMarked(printed(line), false));
        break;
      case "shot":
        action(trimMarked(printed(line)));
        break;
      case "transition":
        // At the left margin as action (Fountain's transitions are at the right).
        if (left.has(i)) {
          action(trimMarked(printed(line)));
          break;
        }
        end();
        blocks.push(isCut(text) && !MARK.test(text) && !looksLikeSceneHeading(text) ? escapeMarkup(text) : `> ${escapeMarkup(text)}`);
        break;
      case "character": {
        end();
        const name = escapeMarkup(continued.has(i) ? `${text} ${CONTINUED}` : text);
        // Fountain knows a name by its capitals, with what's said under it.
        const next = lines.slice(i + 1).find((l) => !isBlank(l));
        const speaks = next?.type === "dialogue" || next?.type === "parenthetical";
        speech = [speaks && readsAsName(name, blocks.length === 0 && !titled) ? name : `@${name}`];
        lastInSpeech = "character";
        break;
      }
      case "parenthetical":
      case "dialogue": {
        if (!speech) {
          // No one to say it: it's written as action.
          action(trimMarked(printed(line)));
          break;
        }
        const s: string[] = speech;
        if (line.type === "parenthetical") s.push(fountainMarked(printed(line)));
        else {
          // A second paragraph of dialogue: Fountain keeps it in the speech with a line of two spaces.
          if (lastInSpeech === "dialogue") s.push("  ");
          s.push(fountainMarked(trimMarked(printed(line))));
        }
        lastInSpeech = line.type;
        break;
      }
    }
  });
  end();
  return (titled ? fountainTitlePage(front!) : "") + blocks.join("\n\n") + "\n";
}
