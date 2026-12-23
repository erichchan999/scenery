// Menus that open under a button (the File menu, each tab's own menu, the
// drafts, Notes and Comments in the Script tab's bar, ⋯ on a note or
// comment) and what they share: a press outside one or Esc closes it, a
// choice in it closes it, and pressing its button or items never takes the
// keyboard from where it is (the script, say). Opened with the keyboard
// (Enter, Space or ↓ on its button), it has the keyboard: ↑ ↓ go through it,
// Tab out of it closes it, and closed, it's back on its button.

import { createContext, type ComponentChildren, type JSX, type RefObject } from "preact";
import { useContext, useLayoutEffect, useRef, useState } from "preact/hooks";
import { composing, keep } from "../dom";
import { Caret, CheckIcon, MoreIcon } from "./icons";

/**
 * While `open`, Esc calls `close`, before anything else gets the key (so it
 * doesn't also clear the selection, say). Listening from the moment it's
 * drawn until the moment it goes, not a frame later: Esc can come first, and
 * a dialog opened from a menu would otherwise lose its first Esc to the menu.
 */
export function useEscape(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useLayoutEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || composing(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      latest.current();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [open]);
}

/** While `open`, a press outside `root`, or Esc, calls `close`. */
function useDismiss(open: boolean, close: () => void, root: RefObject<HTMLElement | null>) {
  useEscape(open, close);
  const latest = useRef(close);
  latest.current = close;
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) latest.current();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open]);
}

/** Closes the menu an item is in. */
const CloseMenu = createContext<() => void>(() => {});

/** What the button that opens a menu needs: spread it on the button. */
export interface Opener {
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  onMouseDown: (e: MouseEvent) => void;
  onClick: (e: MouseEvent) => void;
}

/** What ↑ ↓ go through in a menu. */
const itemsIn = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? [])];

/**
 * A menu named `label` and the button that opens it, in an element of class
 * `class`. `button` draws the button (and anything beside it that pressing
 * doesn't close the menu), given what it needs.
 */
export function Menu({
  class: cls,
  menuClass,
  label,
  button,
  children,
}: {
  class: string;
  /** The menu's own class, besides "menu". */
  menuClass?: string;
  label: string;
  button: (opener: Opener) => JSX.Element;
  children: ComponentChildren;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  /** Opened from the keyboard, not by a click. */
  const byKey = useRef(false);
  const close = () => {
    if (menu.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus();
    setOpen(false);
  };
  useDismiss(open, close, root);
  useLayoutEffect(() => {
    if (open && byKey.current) itemsIn(menu.current)[0]?.focus();
  }, [open]);
  const arrows = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key !== "ArrowDown" || !(e.target as HTMLElement).matches('[aria-haspopup="menu"]')) return;
      e.preventDefault();
      byKey.current = true;
      setOpen(true);
      return;
    }
    const items = itemsIn(menu.current);
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    items.at(to % items.length)?.focus();
  };
  const press = (e: MouseEvent) => {
    byKey.current = e.detail === 0;
    setOpen(!open);
  };
  /** The keyboard's gone on to something else. */
  const gone = (e: FocusEvent) => {
    if (e.relatedTarget && !root.current!.contains(e.relatedTarget as Node)) setOpen(false);
  };
  return (
    <div class={cls} ref={root} onKeyDown={arrows} onBlurCapture={gone}>
      {button({ "aria-haspopup": "menu", "aria-expanded": open, onMouseDown: keep, onClick: press })}
      {open && (
        <div ref={menu} class={menuClass ? `menu ${menuClass}` : "menu"} role="menu" aria-label={label}>
          <CloseMenu.Provider value={close}>{children}</CloseMenu.Provider>
        </div>
      )}
    </div>
  );
}

interface ItemProps {
  label: string;
  run: () => unknown;
  /** Before its label (one that's on or off has a tick there while it's on). In a menu, every item has one or none does. */
  icon?: JSX.Element;
  /** Its keys (or, in the drafts menu, when the draft was made), at its end. */
  keys?: string;
  title?: string;
  disabled?: boolean;
}

/** A menu item: chosen, it closes the menu and does what it says. `danger`: it deletes something. */
export function MenuAction({ label, run, icon, keys, title, disabled = false, danger = false }: ItemProps & { danger?: boolean }) {
  const close = useContext(CloseMenu);
  return (
    <button
      type="button"
      role="menuitem"
      class={danger ? "danger" : undefined}
      title={title}
      disabled={disabled}
      onMouseDown={keep}
      onClick={() => {
        close();
        void run();
      }}
    >
      {icon}
      <span>{label}</span>
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
}

/** A menu item that's on or off; `radio`: one of a few, of which one is on (with anything to show after its label). */
export function MenuCheck({ label, on, run, icon, keys, title, disabled = false, radio = false, children }: ItemProps & { on: boolean; radio?: boolean; children?: ComponentChildren }) {
  const close = useContext(CloseMenu);
  return (
    <button
      type="button"
      role={radio ? "menuitemradio" : "menuitemcheckbox"}
      aria-checked={on}
      title={title}
      disabled={disabled}
      onMouseDown={keep}
      onClick={() => {
        close();
        void run();
      }}
    >
      {(!on && icon) || <span class="check">{on && <CheckIcon />}</span>}
      <span>
        {label}
        {children}
      </span>
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
}

/** A menu's heading: what the items under it are. */
export function MenuHeading({ children }: { children: string }) {
  return (
    <div class="menu-heading" aria-hidden="true">
      {children}
    </div>
  );
}

/**
 * ⋯: what else can be done to a comment, reply or note. `back`: it's here
 * again after what it's on was edited, and takes the keyboard back, if
 * nothing has it now.
 */
export function MoreMenu({ label, back, children }: { label: string; back: boolean; children: ComponentChildren }) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (back && document.activeElement === document.body) button.current!.focus({ preventScroll: true });
  }, []);
  return (
    <Menu
      class="more"
      menuClass="more-menu"
      label={label}
      button={(opener) => (
        <button ref={button} type="button" class="icon-btn small comment-icon" aria-label={label} title="More" {...opener}>
          <MoreIcon />
        </button>
      )}
    >
      {children}
    </Menu>
  );
}

/** A tab's own menu, at the start of its toolbar: what the File menu has for that tab. */
export function TabMenu({ label, title, children }: { label: string; title: string; children: ComponentChildren }) {
  return (
    <Menu
      class="tab-menu"
      label={label}
      button={(opener) => (
        <button type="button" class="bar-btn tab-menu-button" aria-label={`${label} menu`} title={title} {...opener}>
          {label}
          <Caret />
        </button>
      )}
    >
      {children}
    </Menu>
  );
}

/** A menu in the Script tab's toolbar for what's beside the page (Notes, Comments): how many there are, and what can be done. */
export function MarginMenu({ label, icon, count, countLabel, children }: { label: string; icon: JSX.Element; count: number; countLabel: string; children: ComponentChildren }) {
  return (
    <Menu
      class="margin-menu"
      label={label}
      button={(opener) => (
        <button type="button" class="bar-btn margin-button" aria-label={count ? `${label}: ${countLabel}` : label} title={count ? countLabel : label} {...opener}>
          {icon}
          <span class="long">{label}</span>
          {count > 0 && <span class="count">{count}</span>}
        </button>
      )}
    >
      {children}
    </Menu>
  );
}
