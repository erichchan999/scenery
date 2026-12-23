// What a button is for, said when it's pointed at. Anything with a title gets
// it shown here, in the app's own lettering with its keys drawn as keys,
// rather than in the browser's box. The title stays the one place it's
// written (screen readers read it there): it's only off the element while the
// pointer rests on it, so the browser doesn't show it as well.

import { signal } from "@preact/signals";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

/** How long the pointer rests on a button before it's said (less than the browser waits), in ms... */
const WAIT = 420;
/** ...and on anything else: a card, the page. The pointer's there for something else, more often than not. */
const LONG_WAIT = 1000;
const BUTTON = "button, [role=button], [role=switch], [role=separator], a, input, select, label";
/** Going on to another button within this of one showing, the next shows at once. */
const STILL = 400;
/** Wider or taller than this, it's shown by the pointer instead of by the middle, or the foot. */
const BIG = 240;
/** Clear of what it's about, and of the window's edges. */
const GAP = 8;

interface Tip {
  text: string;
  /** It says what's written there already: any brackets in it are its own, not keys. */
  written: boolean;
  /** What it's about, in the window: it goes under that, or beside it in a menu or an upright toolbar, not to cover the next thing in it. */
  about: DOMRect;
  beside: boolean;
  /** The middle of the tooltip, across. */
  x: number;
}

const tip = signal<Tip | null>(null);

/** Keys in brackets at the end: one there's a name for, or any with Ctrl, Alt or Shift. */
const KEYS = /^([\s\S]*\S)\s*\((Enter|Esc|Delete key|wheel|\?|(?:(?:Ctrl|Alt|Shift)\+)+(?:Enter|wheel|\S))\)$/;

/** "Duplicate (Ctrl+D)" is what it says, "Duplicate", and its keys, Ctrl and D. Any other brackets ("(the file stays)", a draft's own) are part of what it says. */
export function withKeys(title: string): { text: string; keys: string[] } {
  const m = KEYS.exec(title);
  return m ? { text: m[1], keys: m[2].replace(/ key$/, "").split("+") } : { text: title, keys: [] };
}

/** Where on it what it says is written already: on a card, say, its text. */
const writtenOn = (el: HTMLElement, text: string) => [el, ...el.querySelectorAll<HTMLElement>("*")].filter((e) => e.textContent === text);

/** Whether all of what's written there can be read: none of it's cut off. */
const whole = (el: HTMLElement) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;

/** Watches the pointer and the keyboard for as long as the page is open. */
function watch(): () => void {
  let on: HTMLElement | null = null; // what the pointer's on, that has a title
  let title: string | null = null; // its title, while it's off it
  let pressed = false; // pressed since the pointer came to it: it has been understood
  let x = 0;
  let y = 0;
  let timer = 0;
  let last = -STILL;

  const take = () => {
    if (!on?.hasAttribute("title")) return;
    title = on.getAttribute("title");
    on.removeAttribute("title");
  };
  const hide = () => {
    if (!tip.value) return;
    tip.value = null;
    last = performance.now();
  };
  const leave = () => {
    clearTimeout(timer);
    redrawn.disconnect();
    hide();
    if (on && title !== null && !on.hasAttribute("title")) on.setAttribute("title", title);
    on = title = null;
  };
  // Drawn again with another title, the pointer still on it: that's the one to say (and keep off it).
  const redrawn = new MutationObserver(() => {
    if (!on?.hasAttribute("title")) return;
    take();
    if (tip.value && title) tip.value = { ...tip.value, text: title };
  });
  const say = (byPointer: boolean) => {
    if (!on?.isConnected) return leave();
    if (byPointer) {
      take();
      redrawn.observe(on, { attributes: true, attributeFilter: ["title"] });
    }
    const text = title ?? on.getAttribute("title");
    // Its menu's open: that says more, and is where this would go.
    if (!text || pressed || on.getAttribute("aria-expanded") === "true") return;
    const written = writtenOn(on, text);
    if (written.length > 0 && written.every(whole)) return; // no more than can be read there already
    const r = on.getBoundingClientRect();
    const about = byPointer && r.height > BIG ? new DOMRect(r.x, y - GAP, r.width, 4 * GAP) : r;
    tip.value = { text, written: written.length > 0, about, beside: !!on.closest('.menu, [role="toolbar"][aria-orientation="vertical"]'), x: byPointer && r.width > BIG ? x : r.left + r.width / 2 };
  };
  const come = (el: HTMLElement, byPointer: boolean) => {
    leave();
    on = el;
    pressed = false;
    const button = el.matches(BUTTON);
    timer = window.setTimeout(() => say(byPointer), !button ? LONG_WAIT : performance.now() - last < STILL ? 0 : WAIT);
  };

  const over = (e: PointerEvent) => {
    if (e.pointerType === "touch" || !(e.target instanceof Element)) return;
    move(e);
    const el = e.target.closest<HTMLElement>("[title]");
    if (on?.contains(e.target) && (!el || el === on || !on.contains(el))) return; // still on it
    if (el && !e.buttons) come(el, true);
    else leave();
  };
  const move = (e: PointerEvent) => {
    x = e.clientX;
    y = e.clientY;
  };
  const press = () => {
    pressed = true;
    hide();
  };
  const focus = (e: FocusEvent) => {
    if (e.target instanceof HTMLButtonElement && e.target.title && e.target.matches(":focus-visible")) come(e.target, false);
  };
  const blur = (e: FocusEvent) => {
    if (e.target === on) leave();
  };
  const listeners = [
    ["pointerover", over],
    ["pointermove", move],
    ["pointerdown", press],
    ["keydown", press],
    ["scroll", hide],
    ["focusin", focus],
    ["focusout", blur],
    ["blur", leave],
  ] as [string, (e: Event) => void][];
  document.documentElement.addEventListener("pointerleave", leave);
  for (const [type, f] of listeners) window.addEventListener(type, f, { capture: true, passive: true });
  return () => {
    leave();
    document.documentElement.removeEventListener("pointerleave", leave);
    for (const [type, f] of listeners) window.removeEventListener(type, f, { capture: true });
  };
}

/** The tooltip showing, if one is: under what it's about, or over it where there's no room under; or beside it. */
export function Tooltip() {
  useEffect(watch, []);
  const el = useRef<HTMLDivElement>(null);
  const t = tip.value;
  useLayoutEffect(() => {
    if (!el.current || !t) return;
    const { offsetWidth: w, offsetHeight: h, style } = el.current;
    const { left, right, top, bottom, height } = t.about;
    const within = (at: number, size: number, room: number) => Math.max(GAP, Math.min(at, room - size - GAP));
    let at = { x: t.x - w / 2, y: bottom + GAP };
    if (t.beside) at = { x: right + 2 * GAP + w > innerWidth ? left - 2 * GAP - w : right + 2 * GAP, y: top + (height - h) / 2 };
    else if (at.y + h > innerHeight - GAP) at.y = top - GAP - h;
    style.left = `${within(at.x, w, innerWidth)}px`;
    style.top = `${within(at.y, h, innerHeight)}px`;
  }, [t]);
  if (!t) return null;
  const { text, keys } = t.written ? { text: t.text, keys: [] } : withKeys(t.text);
  return (
    <div ref={el} class="tooltip" role="tooltip">
      <span>{text}</span>
      {keys.length > 0 && (
        <span class="tip-keys">
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </span>
      )}
    </div>
  );
}
