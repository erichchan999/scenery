// A tab's own menu, at the left of its toolbar: what the File menu had for
// it (the Script tab's importing, title page, printing and exporting; the
// Cards tab's beat sheet).

import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { useDismiss } from "./Comments";
import { keep } from "./Body";

export function TabMenu({ label, title, children }: { label: string; title: string; children: (close: () => void) => JSX.Element }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);
  return (
    <div class="tab-menu" ref={root}>
      <button type="button" class="tab-menu-button" aria-haspopup="menu" aria-expanded={open} aria-label={`${label} menu`} title={title} onMouseDown={keep} onClick={() => setOpen(!open)}>
        {label}
        <span class="draft-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div class="menu" role="menu" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
