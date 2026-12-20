// Menus that open under a button (the File menu, each tab's own menu, the
// drafts, Notes and Comments in the Script tab's bar, ⋯ on a note or
// comment) and what they share: a press outside one or Esc closes it, a
// choice in it closes it, and pressing its button or items never takes the
// keyboard from where it is (the script, say).

import { createContext, type ComponentChildren, type JSX, type RefObject } from "preact";
import { useContext, useLayoutEffect, useRef, useState } from "preact/hooks";
import { keep } from "../dom";
import { MoreIcon } from "./icons";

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
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      latest.current();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [open]);
}

/** While `open`, a press outside `root`, or Esc, calls `close`. */
export function useDismiss(open: boolean, close: () => void, root: RefObject<HTMLElement | null>) {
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
  onClick: () => void;
}

/**
 * A menu and the button that opens it, in an element of class `class`.
 * `button` draws the button (and anything beside it that pressing doesn't
 * close the menu), given what it needs.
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
  label?: string;
  button: (opener: Opener) => JSX.Element;
  children: ComponentChildren;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(open, close, root);
  return (
    <div class={cls} ref={root}>
      {button({ "aria-haspopup": "menu", "aria-expanded": open, onMouseDown: keep, onClick: () => setOpen(!open) })}
      {open && (
        <div class={menuClass ? `menu ${menuClass}` : "menu"} role="menu" aria-label={label}>
          <CloseMenu.Provider value={close}>{children}</CloseMenu.Provider>
        </div>
      )}
    </div>
  );
}

interface ItemProps {
  label: string;
  run: () => unknown;
  /** Its keys (or, in the drafts menu, when the draft was made), at its end. */
  keys?: string;
  title?: string;
  disabled?: boolean;
}

/** A menu item: chosen, it closes the menu and does what it says. */
export function MenuAction({ label, run, keys, title, disabled = false }: ItemProps) {
  const close = useContext(CloseMenu);
  return (
    <button
      type="button"
      role="menuitem"
      title={title}
      disabled={disabled}
      onMouseDown={keep}
      onClick={() => {
        close();
        void run();
      }}
    >
      <span>{label}</span>
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
}

/** A menu item that's on or off; `radio`: one of a few, of which one is on (with anything to show after its label). */
export function MenuCheck({ label, on, run, keys, title, disabled = false, radio = false, children }: ItemProps & { on: boolean; radio?: boolean; children?: ComponentChildren }) {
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
      <span>
        <span class="check" aria-hidden="true">
          {on ? "✓" : ""}
        </span>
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

/** ⋯: what else can be done to a comment, reply or note. */
export function MoreMenu({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <Menu
      class="more"
      menuClass="more-menu"
      button={(opener) => (
        <button type="button" class="comment-icon" aria-label={label} title="More" {...opener}>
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
        <button type="button" class="tab-menu-button" aria-label={`${label} menu`} title={title} {...opener}>
          {label}
          <span class="draft-caret" aria-hidden="true">
            ▾
          </span>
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
      button={(opener) => (
        <button type="button" class="margin-button" aria-label={count ? `${label}: ${countLabel}` : label} title={count ? countLabel : label} {...opener}>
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
