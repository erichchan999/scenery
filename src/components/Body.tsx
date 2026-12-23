// What comments, replies and notes say, shown and written: text; script,
// drawn as on the page and written with the Script tab's own keys (and
// copied back into the script, elements and all); pictures; Spotify's
// player. See SCOPE.md, "Comments" and "Notes".

import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Block, Picture, Song } from "../model";
import { caretAt, clampSel, lineAt, type ElementType, type Script, type Sel } from "../script";
import { ScriptEditor, completion, picker } from "../scriptEditor";
import { readClip } from "../scriptClip";
import { copyBody, draws, readBodyClip, writeBody } from "../bodyClip";
import { cleanBody, isComing, isEmptyBody, spotifyLink, textBlock } from "../blocks";
import { pictureFiles, placeForPicture, whenIn } from "../pictures";
import { notice } from "../files";
import { pictureOpen } from "../dialogs";
import { TYPING_PAUSE, halfWritten } from "../store";
import { composing, keep, shortcutKey } from "../dom";
import { CheckIcon, CloseIcon, CopyIcon, PictureIcon, ScriptIcon, SpotifyIcon } from "./icons";
import { Marked } from "./Marked";
import { useEscape } from "./Menu";
import { useKeyboardIn, useOnceDrawn } from "./Modal";

/**
 * The script in a comment or note that has the keyboard, and the element of
 * the line its caret's in: the Script tab's element buttons work on it.
 */
export const snippetAt = signal<{ editor: ScriptEditor; type: ElementType } | null>(null);

/** Ctrl+Enter does it; Esc doesn't (an open list of elements or names, or the box for a Spotify link, closes first). */
export function postKeys(post: () => void, cancel: () => void) {
  return (e: KeyboardEvent) => {
    if (composing(e)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      post();
    } else if (e.key === "Escape" && !picker.value && !completion.value && !(e.target instanceof Element && e.target.closest(".spotify-ask"))) {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
  };
}

/** A text box as tall as what's in it. */
function GrowingText({
  value,
  set,
  placeholder,
  label,
  focus,
  keys,
  onFocus,
  onBlur,
  onPaste,
  onCopy,
  dataKey,
  extraClass,
}: {
  value: string;
  set: (v: string) => void;
  placeholder: string;
  label: string;
  focus?: boolean;
  keys?: (e: KeyboardEvent) => void;
  onFocus?: () => void;
  onBlur?: (e: FocusEvent) => void;
  onPaste?: (e: ClipboardEvent) => void;
  /** Copied from, or cut. */
  onCopy?: (e: ClipboardEvent) => void;
  dataKey?: number;
  extraClass?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [value]);
  useLayoutEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <textarea
      ref={ref}
      class={extraClass ? `comment-input ${extraClass}` : "comment-input"}
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      data-key={dataKey}
      onInput={(e) => set(e.currentTarget.value)}
      onKeyDown={keys}
      onFocus={onFocus}
      onBlur={onBlur}
      onPaste={onPaste}
      onCopy={onCopy}
      onCut={onCopy}
    />
  );
}

/**
 * A few lines of script to write, with the Script tab's own keys (Enter,
 * Tab, Ctrl+1…7, an element picked from the list) and its element buttons,
 * drawn small; its own undo.
 */
function SnippetEditor({ lines, set, focus, label = "Script" }: { lines: Script; set: (lines: Script) => void; focus?: boolean; label?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const changed = useRef(set);
  changed.current = set;
  useLayoutEffect(() => {
    type Step = { lines: Script; sel: Sel | null };
    const undos: Step[] = [];
    let redos: Step[] = [];
    let current = lines;
    let typing: { key: string; time: number } | null = null;
    /** The toolbar shows the element of the line the caret's in here. */
    const report = (sel: Sel | null) => {
      if (!sel || document.activeElement !== ed.root) return;
      const type = current[Math.min(lineAt(sel), current.length - 1)]?.type;
      const at = snippetAt.peek();
      if (type && (at?.editor !== ed || at.type !== type)) snippetAt.value = { editor: ed, type };
    };
    const back = (from: Step[], to: Step[]) => {
      const step = from.pop();
      if (!step) return;
      to.push({ lines: current, sel: ed.selection() });
      typing = null;
      current = step.lines;
      ed.render(current);
      ed.select(clampSel(current, step.sel ?? caretAt(0, 0)));
      changed.current(current);
      report(ed.selection()); // the line may be another element with the caret where it was
    };
    const ed: ScriptEditor = new ScriptEditor(
      holder.current!,
      {
        edit(next, before, after, key) {
          const time = Date.now();
          if (!key || !typing || typing.key !== key || time - typing.time > TYPING_PAUSE) undos.push({ lines: current, sel: before });
          typing = key ? { key, time } : null;
          redos = [];
          current = next;
          changed.current(next);
          report(after);
        },
        undo: () => back(undos, redos),
        redo: () => back(redos, undos),
        selected: report,
      },
      { className: "snippet-text", label, completions: false },
    );
    const gone = () => {
      if (snippetAt.peek()?.editor === ed) snippetAt.value = null;
    };
    ed.root.addEventListener("focus", () => report(ed.selection()));
    ed.root.addEventListener("blur", gone);
    ed.render(lines);
    if (focus) {
      const last = lines.length - 1;
      ed.select(caretAt(last, lines[last].text.length));
    }
    return () => {
      gone();
      ed.destroy();
    };
  }, []);
  return <div ref={holder} class="snippet" />;
}

/** A button that copies something (`copy`: whether it could): it says it has, for a moment (and, with `idle`, what it does until then). */
export function CopyButton({ copy, class: cls, title, label, idle }: { copy: () => boolean; class: string; title: string; label: string; idle?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useLayoutEffect(() => () => clearTimeout(timer.current), []);
  const run = () => {
    if (!copy()) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  };
  const said = copied ? "Copied" : idle;
  return (
    <button type="button" class={cls} title={copied ? undefined : title} aria-label={label} onMouseDown={keep} onClick={run}>
      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
      {said && <span>{said}</span>}
    </button>
  );
}

/** Some script, as it would read on the page: copied (with the button, or Ctrl+C), it pastes into the script as script. */
function ScriptView({ b }: { b: Extract<Block, { type: "script" }> }) {
  return (
    <div ref={draws(b)} class="block-script">
      <div class="snippet read">
        {b.lines.map((l, i) => (
          <div key={i} class="ln" data-type={l.type}>
            {l.text ? <Marked text={l.text} style={l.style} /> : "\u00a0"}
          </div>
        ))}
      </div>
      <CopyButton copy={() => copyBody([b])} class="block-copy" title="Copy it, to paste into the script" label="Copy the script" />
    </div>
  );
}

/** A picture or a song: copied whole, with its button, or with what's selected round it (see bodyClip.ts). */
function Embed({ b, children }: { b: Picture | Song; children: ComponentChildren }) {
  return (
    <div ref={draws(b)} class={`block-embed ${b.type}`}>
      {children}
      <CopyButton copy={() => copyBody([b])} class="block-copy" title="Copy it, to paste into a comment or note" label={b.type === "image" ? "Copy the picture" : "Copy the song"} />
    </div>
  );
}

/** The tallest a picture is shown in a card, in pixels. */
const PICTURE_TALL = 260;

/** A picture, its own size or as big as the card lets it be: bigger, on a click. */
function PictureView({ b }: { b: Picture }) {
  const open = (e: MouseEvent) => {
    window.getSelection()?.removeAllRanges(); // Ctrl+C copies the picture, not words left selected
    (e.currentTarget as HTMLElement).focus({ preventScroll: true }); // to come back to: in Safari, a click doesn't
    pictureOpen.value = b;
  };
  // Its size is said before it's drawn, so the cards below don't move as it is.
  const scale = Math.min(1, PICTURE_TALL / (b.height || PICTURE_TALL));
  return (
    <Embed b={b}>
      <button type="button" class="block-picture" title="Look at it bigger" onClick={open}>
        <img src={b.src} alt={b.alt} width={Math.round(b.width * scale) || undefined} height={Math.round(b.height * scale) || undefined} decoding="async" draggable={false} />
      </button>
    </Embed>
  );
}

/** Spotify's own player for a song, album, playlist or podcast. */
function SpotifyFrame({ b }: { b: Song }) {
  const link = spotifyLink(b.url);
  if (!link) return null;
  return (
    <Embed b={b}>
      <iframe
        class="block-spotify"
        src={link.embed}
        title={`Spotify ${link.kind}`}
        height={152}
        loading="lazy"
        allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms"
        referrerpolicy="no-referrer"
      />
    </Embed>
  );
}

/** Under a comment or note that's on nothing any more: what it was on, if that's known (cut short, but not in the middle of an emoji). */
export function OnNothing({ what, quote }: { what: string; quote: string }) {
  const letters = Array.from(quote);
  const said = letters.length > 80 ? `${letters.slice(0, 79).join("")}…` : quote;
  return <p class="comment-gone">{quote ? `${what} is gone: “${said}”` : `${what} is gone.`}</p>;
}

/** What a comment, reply or note says. */
export function BodyView({ body }: { body: readonly Block[] }) {
  return (
    <div class="body-view">
      {body.map((b, i) =>
        b.type === "text" ? (
          <p key={i} ref={draws(b)} class="body-text">
            {b.text}
          </p>
        ) : b.type === "script" ? (
          <ScriptView key={i} b={b} />
        ) : b.type === "image" ? (
          <PictureView key={i} b={b} />
        ) : (
          <SpotifyFrame key={i} b={b} />
        ),
      )}
    </div>
  );
}

// ---------- Writing ----------

interface Item {
  key: number;
  block: Block;
}
let keys = 1;
const item = (block: Block): Item => ({ key: keys++, block });
const join = (a: string, b: string) => (a && b ? `${a}\n${b}` : a + b);

/** Text first and last, and between any two blocks that aren't text, to write in; text next to text joined. */
function normalize(items: readonly Item[]): Item[] {
  const out: Item[] = [];
  for (const x of items) {
    const last = out[out.length - 1];
    if (x.block.type === "text") {
      if (last?.block.type === "text") out[out.length - 1] = { key: last.key, block: textBlock(join(last.block.text, x.block.text)) };
      else out.push(x);
      continue;
    }
    if (last?.block.type !== "text") out.push(item(textBlock("")));
    out.push(x);
  }
  if (out[out.length - 1]?.block.type !== "text") out.push(item(textBlock("")));
  return out;
}

/** The text a picture on its way took the place of: it's back, if the picture can't be shown. */
const tookPlaceOf = new WeakMap<Block, string>();

/** A picture on its way: nothing to see till it's in. (Its box gone before that, it's put in when it's open again.) */
function Coming({ place, put, fail }: { place: Block; put: (picture: Block) => void; fail: (why: string) => void }) {
  useLayoutEffect(() => {
    let here = true;
    whenIn(place).then(
      (picture) => here && put(picture),
      (e: Error) => here && fail(e.message),
    );
    return () => void (here = false);
  }, []);
  return null;
}

const BLANK_SCRIPT: Script = [{ type: "action", text: "" }];

/** A place in the text to put something in: `at` characters into text `key`, taking the place of what's selected as far as `to`. */
interface Place {
  key: number;
  at: number;
  to?: number;
}

function Remove({ label, run }: { label: string; run: () => void }) {
  return (
    <button type="button" class="block-remove" title={label} aria-label={label} onMouseDown={keep} onClick={run}>
      <CloseIcon />
    </button>
  );
}

/**
 * What a comment, reply or note says, being written: text, and below it
 * buttons to put in some script, a picture or a song where the caret is
 * (each with text after it, to go on writing). A picture can be pasted or
 * dropped in too; lines copied from a script, pasted, come in as script;
 * a Spotify link, pasted, as its player. `children` go at the end of the
 * row of buttons: what posts it.
 */
export function BodyEditor({
  initial,
  set,
  placeholder,
  label,
  focus,
  startScript,
  children,
}: {
  initial: readonly Block[];
  set: (body: Block[]) => void;
  placeholder: string;
  label: string;
  focus?: boolean;
  /** What the first script put in starts as (the lines a comment's on); a blank line of action, otherwise. */
  startScript?: () => Script | null;
  children: ComponentChildren;
}) {
  const [items, setItems] = useState<Item[]>(() => normalize(initial.map(item)));
  const current = useRef(items);
  const report = useRef(set);
  report.current = set;
  const root = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);
  /** Where the keyboard was last, for what's put in once it's gone (see `placeOf`). */
  const where = useRef<Place | null>(null);
  /** What's just been put in, to give the keyboard to as it's drawn. */
  const [fresh, setFresh] = useState<number | null>(null);
  /** What's put in that Backspace or Delete next to it picked out: pressed again, it's taken out. */
  const [armed, setArmed] = useState<number | null>(null);
  /** What's typed in each song still waiting for its link (it isn't its link until Enter or Add). */
  const typed = useRef(new Map<number, string>());
  const onceDrawn = useOnceDrawn();

  /** What it says: a song waiting with a good link typed in it is that song, posted as it is. */
  const blocksOf = (list: readonly Item[]): Block[] =>
    list.map((x) => {
      if (x.block.type !== "spotify" || x.block.url) return x.block;
      const l = spotifyLink(typed.current.get(x.key) ?? "");
      return l ? { type: "spotify", url: l.url } : x.block;
    });

  const change = (fn: (list: Item[]) => Item[]) => {
    const next = fn(current.current);
    if (next === current.current) return;
    current.current = next;
    setItems(next);
    report.current(blocksOf(next));
  };

  /** Where something goes with the keyboard in `el`: where the caret is in text, or straight after something put in (some script being written, say). */
  const placeOf = (el: EventTarget | null): Place | null => {
    const part = el instanceof Element ? el.closest<HTMLElement>("[data-key]") : null;
    const key = Number(part?.dataset.key);
    if (!part || !root.current?.contains(part) || !current.current.some((x) => x.key === key)) return null;
    if (part instanceof HTMLTextAreaElement) return { key, at: part.selectionStart };
    const after = textNext(key, 1);
    return after ? { key: after.key, at: 0 } : null;
  };
  const caret = () => placeOf(document.activeElement) ?? where.current;

  /** Put blocks in where the caret is (or was), splitting the text there; at the end, if there's no caret. The text they took the place of. */
  const insert = (blocks: Block[], at = caret()): string => {
    let over = "";
    change((list) => {
      const added = blocks.map(item);
      const i = at ? list.findIndex((x) => x.key === at.key) : -1;
      const tail = item(textBlock(""));
      let next: Item[];
      if (i < 0) {
        const end = list.length - 1; // the text at the end
        next = [...list.slice(0, end), list[end], ...added, tail];
      } else {
        const t = list[i].block.type === "text" ? (list[i].block as { text: string }).text : "";
        const { at: from, to = from } = at!;
        const before = t.slice(0, from).trimEnd();
        const after = t.slice(to).trimStart();
        over = t.slice(before.length, t.length - after.length);
        tail.block = textBlock(after);
        next = [...list.slice(0, i), { key: list[i].key, block: textBlock(before) }, ...added, tail, ...list.slice(i + 1)];
      }
      where.current = { key: tail.key, at: 0 };
      // The keyboard to what's put in, if it takes typing (some script, a song's link); otherwise to the text after it.
      setFresh((added.find((x) => x.block.type === "script" || (x.block.type === "spotify" && !x.block.url)) ?? tail).key);
      return normalize(next);
    });
    return over;
  };

  /**
   * What was copied from a comment or note, pasted at a place in the text:
   * its first words go on from those before it, and those after it go on
   * from its last, the caret between them.
   */
  const pasteBody = (body: readonly Block[], { key, at, to = at }: Place) => {
    const blocks = body.slice();
    const lead = blocks[0].type === "text" ? (blocks.shift() as { text: string }).text : "";
    const last = blocks[blocks.length - 1];
    const trail = last.type === "text" ? (blocks.pop() as { text: string }).text : "";
    const tail = item(textBlock(trail));
    change((list) =>
      normalize(
        list.flatMap((x) => {
          if (x.key !== key || x.block.type !== "text") return [x];
          const t = x.block.text;
          tail.block = textBlock(trail + (trail ? t.slice(to) : t.slice(to).trimStart()));
          return [{ key, block: textBlock((t.slice(0, at) + lead).trimEnd()) }, ...blocks.map(item), tail];
        }),
      ),
    );
    where.current = { key: tail.key, at: trail.length };
    onceDrawn(() => focusText(tail.key, trail.length, true));
  };

  /** The text before or after one, to go on to with the arrow keys or take something out from. */
  const textNext = (key: number, step: -1 | 1): Item | undefined => {
    const list = current.current;
    for (let i = list.findIndex((x) => x.key === key) + step; i >= 0 && i < list.length; i += step) if (list[i].block.type === "text") return list[i];
    return undefined;
  };
  /** Give the keyboard to text `key`, its caret `at` characters in (or at its end); `scroll`: scrolled to, if it's out of sight. */
  const focusText = (key: number, at: number | "end", scroll = false) => {
    const el = root.current?.querySelector<HTMLTextAreaElement>(`textarea[data-key="${key}"]`);
    if (!el) return;
    el.focus({ preventScroll: !scroll });
    const p = at === "end" ? el.value.length : Math.min(at, el.value.length);
    el.setSelectionRange(p, p);
  };

  /**
   * Something put in taken out, and the text either side of it joined into
   * the one before (with `over` between them, if that's what it took the
   * place of). The caret stays where it was in the text; if the keyboard was
   * in what's gone, it's back at the end of the text before it.
   */
  const takeOut = (key: number, over?: string) => {
    const [a, b] = [textNext(key, -1), textNext(key, 1)];
    if (a?.block.type !== "text" || b?.block.type !== "text") return;
    const [before, after] = [a.block.text, b.block.text];
    const text = over === undefined ? join(before, after) : before + over + after;
    const el = document.activeElement;
    const held = root.current?.querySelector(`.body-embed[data-key="${key}"]`)?.contains(el);
    const p = placeOf(el);
    const at = held ? before.length : p?.key === b.key ? text.length - after.length + p.at : p?.key === a.key ? p.at : null;
    change((list) => list.filter((x) => x.key !== key && x !== b).map((x) => (x === a ? { key: a.key, block: textBlock(text) } : x)));
    if (at === null) return;
    where.current = { key: a.key, at };
    onceDrawn(() => focusText(a.key, at));
  };

  /**
   * Keys in the text, as in one box: ↑ on its first line and ↓ on its last
   * go on to the text before or after what's put in between; Backspace at
   * its start (Delete at its end) picks out what's put in just before (after)
   * it, and again takes it out, the text either side joined.
   */
  const textKeys = (key: number) => (e: KeyboardEvent) => {
    if (composing(e)) return;
    const el = e.currentTarget as HTMLTextAreaElement;
    const list = current.current;
    const i = list.findIndex((x) => x.key === key);
    const collapsed = el.selectionStart === el.selectionEnd;
    const atStart = collapsed && el.selectionStart === 0;
    const atEnd = collapsed && el.selectionEnd === el.value.length;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
    if (plain && e.key === "ArrowUp" && collapsed && !el.value.slice(0, el.selectionStart).includes("\n")) {
      const t = textNext(key, -1);
      if (t) {
        e.preventDefault();
        focusText(t.key, "end", true);
      }
    } else if (plain && e.key === "ArrowDown" && collapsed && !el.value.slice(el.selectionEnd).includes("\n")) {
      const t = textNext(key, 1);
      if (t) {
        e.preventDefault();
        focusText(t.key, 0, true);
      }
    } else if (plain && ((e.key === "Backspace" && atStart) || (e.key === "Delete" && atEnd))) {
      const embed = list[i + (e.key === "Backspace" ? -1 : 1)];
      if (!embed || embed.block.type === "text") return;
      e.preventDefault();
      if (armed !== embed.key) return setArmed(embed.key);
      setArmed(null);
      takeOut(embed.key);
    } else if (armed !== null && !["Shift", "Control", "Meta"].includes(e.key) && !((e.ctrlKey || e.metaKey) && ["c", "x"].includes(shortcutKey(e)))) setArmed(null);
  };

  /** Ctrl+C with something put in picked out (see `textKeys`) copies it; Ctrl+X takes it out too, to paste somewhere else. */
  const copyArmed = (e: ClipboardEvent) => {
    const el = e.currentTarget as HTMLTextAreaElement;
    if (el.selectionStart !== el.selectionEnd) return; // words are selected: it's those
    const picked = current.current.find((x) => x.key === armed);
    const body = picked ? cleanBody([picked.block]) : [];
    if (!picked || !body.length || !e.clipboardData) return;
    e.preventDefault();
    writeBody(e.clipboardData, body);
    if (e.type !== "cut") return;
    setArmed(null);
    takeOut(picked.key);
  };
  const setBlock = (key: number, block: Block) => change((list) => list.map((x) => (x.key === key ? { key, block } : x)));

  const addScript = () => {
    const first = !current.current.some((x) => x.block.type === "script");
    insert([{ type: "script", lines: (first && startScript?.()) || BLANK_SCRIPT }]);
  };

  /** Pictures put in where the caret is: each has its place at once, so what's typed before it's in goes after it. */
  const addPictures = (list: File[], at = caret()) => {
    const places = list.map(placeForPicture);
    tookPlaceOf.set(places[places.length - 1], insert(places, at));
  };

  /** A song put in where the caret is: its link to paste in it, or it to take out again (×). */
  const addSpotify = () => insert([{ type: "spotify", url: "" }]);

  /** The song waiting for its link has one: its player. The keyboard goes on to the text after it. */
  const setSong = (key: number, url: string) => {
    setBlock(key, { type: "spotify", url });
    const next = textNext(key, 1);
    if (next) onceDrawn(() => focusText(next.key, 0, true));
  };

  /** A link typed in a song waiting for one: if it's good, what's posted has the song. */
  const typeSong = (key: number, text: string) => {
    typed.current.set(key, text);
    report.current(blocksOf(current.current));
  };

  /** Pasted into text: what's copied from a comment or note, a picture, lines of script or a Spotify link each come in as what they are, in place of any text selected. */
  const onPaste = (key: number) => (e: ClipboardEvent) => {
    const data = e.clipboardData;
    const el = e.currentTarget as HTMLTextAreaElement;
    if (!data) return;
    const at = { key, at: el.selectionStart, to: el.selectionEnd };
    const body = readBodyClip(data);
    if (body?.some((b) => b.type !== "text")) {
      e.preventDefault();
      pasteBody(body, at);
      return;
    }
    const pictures = pictureFiles(data.files);
    if (pictures.length) {
      e.preventDefault();
      addPictures(pictures, at);
      return;
    }
    const lines = readClip(data);
    if (lines && lines.length > 1) {
      e.preventDefault();
      insert([{ type: "script", lines }], at);
      return;
    }
    const l = spotifyLink(data.getData("text/plain"));
    if (l) {
      e.preventDefault();
      insert([{ type: "spotify", url: l.url }], at);
    }
  };

  // What's just been put in gets the keyboard (script, as it's drawn; text, here).
  useLayoutEffect(() => {
    if (fresh === null) return;
    focusText(fresh, 0);
    setFresh(null);
  }, [fresh]);

  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;

  return (
    <div
      class="body-editor"
      ref={root}
      onBlurCapture={(e) => (where.current = placeOf(e.target) ?? where.current)}
      onMouseDown={(e) => {
        setArmed(null);
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        const last = current.current[current.current.length - 1];
        if (last) focusText(last.key, "end", true);
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer!.dropEffect = "copy";
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        const pictures = pictureFiles(e.dataTransfer?.files);
        if (pictures.length) addPictures(pictures);
        else notice.value = "Only pictures can be dropped into a comment or note.";
      }}
    >
      {items.map((x, i) => {
        const b = x.block;
        if (b.type === "text") {
          // Empty text between what's put in takes no room until it has the keyboard; the last is where writing goes on.
          const gap = b.text === "" && items.length > 1 && i < items.length - 1;
          return (
            <GrowingText
              key={x.key}
              dataKey={x.key}
              value={b.text}
              set={(v) => setBlock(x.key, textBlock(v))}
              placeholder={items.length === 1 ? placeholder : ""}
              label={i === 0 ? label : `${label}, more`}
              focus={i === 0 && focus}
              extraClass={gap ? "gap" : undefined}
              keys={textKeys(x.key)}
              onPaste={onPaste(x.key)}
              onCopy={copyArmed}
              onBlur={() => setArmed(null)}
            />
          );
        }
        if (isComing(b)) {
          const fail = (why: string) => {
            takeOut(x.key, tookPlaceOf.get(b));
            notice.value = why;
          };
          return <Coming key={x.key} place={b} put={(picture) => setBlock(x.key, picture)} fail={fail} />;
        }
        const pick = armed === x.key ? " armed" : "";
        if (b.type === "script") {
          return (
            <div key={x.key} data-key={x.key} class={`body-embed${pick}`}>
              <SnippetEditor lines={b.lines} set={(lines) => setBlock(x.key, { type: "script", lines })} focus={x.key === fresh} />
              <Remove label="Take out this script" run={() => takeOut(x.key)} />
            </div>
          );
        }
        if (b.type === "spotify" && !b.url) {
          return (
            <div key={x.key} data-key={x.key} class={`body-embed spotify-waiting${pick}`}>
              <SpotifyAsk add={(url) => setSong(x.key, url)} close={() => takeOut(x.key)} typed={(text) => typeSong(x.key, text)} />
              <Remove label="Take out this song" run={() => takeOut(x.key)} />
            </div>
          );
        }
        return (
          <div key={x.key} data-key={x.key} class={`body-embed${pick}`}>
            {b.type === "image" ? <PictureView b={b} /> : <SpotifyFrame b={b} />}
            <Remove label={b.type === "image" ? "Take out this picture" : "Take out this song"} run={() => takeOut(x.key)} />
          </div>
        );
      })}
      {/* Pressing anything along the foot leaves the keyboard, and the caret, in what's being written. */}
      <div class="body-foot" onMouseDown={keep}>
        <div class="block-add" role="group" aria-label="Put in">
          <button type="button" class="icon-btn small" aria-label="Script" title="Some script, where the caret is: a change you'd make, a scene, lines of dialogue" onClick={addScript}>
            <ScriptIcon />
          </button>
          <button type="button" class="icon-btn small" aria-label="Image" title="A picture, where the caret is (or paste one, or drop it here)" onClick={() => files.current?.click()}>
            <PictureIcon />
          </button>
          <button type="button" class="icon-btn small" aria-label="Spotify" title="A song, album or playlist on Spotify, where the caret is" onClick={addSpotify}>
            <SpotifyIcon />
          </button>
          <input
            ref={files}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-label="Pictures"
            onChange={(e) => {
              const chosen = pictureFiles(e.currentTarget.files);
              e.currentTarget.value = "";
              if (chosen.length) addPictures(chosen);
            }}
          />
        </div>
        {children}
      </div>
    </div>
  );
}

/** What ends the writing: posting it (`action`, or Ctrl+Enter), once it says something, or not (Cancel, or Esc). */
export function PostOrCancel({ action, ready, post, cancel }: { action: string; ready: boolean; post: () => void; cancel: () => void }) {
  return (
    <div class="comment-actions">
      <button type="button" class="btn small primary" disabled={!ready} title={`${action} (Ctrl+Enter)`} onClick={post}>
        {action}
      </button>
      <button type="button" class="btn small quiet" onClick={cancel}>
        Cancel
      </button>
    </div>
  );
}

/**
 * What's being written for `what`: kept half written (see `halfWritten`)
 * till it's posted (`run`) or not (`leave`). Posted with a picture in it
 * still on its way, it goes once that's in.
 */
export function useWriting(what: string, initial: readonly Block[], post: (body: Block[]) => void, cancel: () => void) {
  const [body, setBody] = useState<Block[]>((halfWritten.get(what) ?? initial).slice());
  /** To be posted, with this many pictures. */
  const [waiting, setWaiting] = useState<number | null>(null);
  const pictures = body.filter((b) => b.type === "image").length;
  const coming = body.some(isComing);
  const ready = !isEmptyBody(body);
  const write = (b: Block[]) => {
    halfWritten.set(what, b);
    setBody(b);
  };
  const run = () => {
    if (!ready) return;
    if (coming) return setWaiting(pictures);
    halfWritten.delete(what);
    post(body);
  };
  useLayoutEffect(() => {
    if (waiting === null || coming) return;
    setWaiting(null);
    if (pictures >= waiting) run(); // not without one that can't be shown (which it says)
  });
  const leave = () => {
    halfWritten.delete(what);
    cancel();
  };
  return { body, ready, write, run, leave };
}

/**
 * What a comment, reply or note says, being written (or changed): `action`
 * (or Ctrl+Enter) posts it, once it says something; Cancel (or Esc) doesn't.
 * `what` it's for keeps it half written (see `halfWritten`).
 */
export function WriteBody({
  what,
  initial = [],
  label,
  action,
  post,
  cancel,
  startScript,
}: {
  what: string;
  initial?: readonly Block[];
  label: string;
  action: string;
  post: (body: Block[]) => void;
  cancel: () => void;
  startScript?: () => Script | null;
}) {
  const { body, ready, write, run, leave } = useWriting(what, initial, post, cancel);
  return (
    <div class="comment-edit" onKeyDownCapture={postKeys(run, leave)}>
      <BodyEditor initial={body} set={write} placeholder={label} label={label} focus startScript={startScript}>
        <PostOrCancel action={action} ready={ready} post={run} cancel={leave} />
      </BodyEditor>
    </div>
  );
}

/**
 * A song put in, waiting for its link: a box to paste it in (pasted, it's
 * the player at once; typed, Enter or Add). Esc takes it out again.
 */
function SpotifyAsk({ add, close, typed }: { add: (url: string) => void; close: () => void; typed: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [bad, setBad] = useState(false);
  useLayoutEffect(() => input.current?.focus({ preventScroll: true }), []);
  const take = (text: string) => {
    const l = spotifyLink(text);
    if (l) add(l.url);
    else setBad(true);
  };
  return (
    <div class="spotify-ask">
      <SpotifyIcon />
      <input
        ref={input}
        type="url"
        value={link}
        placeholder="Paste a Spotify link"
        aria-label="Spotify link"
        aria-invalid={bad}
        onInput={(e) => {
          setLink(e.currentTarget.value);
          setBad(false);
          typed(e.currentTarget.value);
        }}
        onPaste={(e) => {
          const l = spotifyLink(e.clipboardData?.getData("text/plain") ?? "");
          if (!l) return;
          e.preventDefault();
          add(l.url);
        }}
        onKeyDown={(e) => {
          if (composing(e)) return;
          if (e.key === "Enter") {
            e.preventDefault();
            take(link);
          } else if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
      />
      {link && (
        <button type="button" class="btn small" onClick={() => take(link)}>
          Add
        </button>
      )}
      {bad && <p class="comment-hint">That isn't a link to Spotify: in Spotify, Share → Copy link.</p>}
    </div>
  );
}

/** A picture, as big as the window lets it be: Esc or a click puts it away. */
export function PictureViewer() {
  const p = pictureOpen.value!;
  const viewer = useRef<HTMLDivElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  const close = () => (pictureOpen.value = null);
  useEscape(true, close);
  useLayoutEffect(() => shut.current!.focus(), []);
  useKeyboardIn(viewer);
  return (
    <div ref={viewer} class="picture-viewer" role="dialog" aria-modal="true" aria-label={p.alt || "Picture"} tabIndex={-1} onClick={close}>
      <img src={p.src} alt={p.alt} />
      <button ref={shut} type="button" class="icon-btn" aria-label="Close" title="Close (Esc)">
        <CloseIcon size={20} />
      </button>
    </div>
  );
}
