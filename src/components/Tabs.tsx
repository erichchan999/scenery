import { layout, showLayout } from "../store";
import type { Layout } from "../model";

/** In the order they sit on screen: side by side, the cards are on the left. */
const LAYOUTS: readonly Layout[] = ["cards", "both", "script"];
const NAMES: Record<Layout, string> = { cards: "Cards", both: "Both", script: "Script" };
const TIPS: Record<Layout, string> = {
  cards: "Lay out the story's scenes on cards",
  both: "Cards and script side by side (Ctrl+\\)",
  script: "Write the screenplay",
};

/** Two panes side by side, for the Both button. */
const BothIcon = () => (
  <svg class="tab-icon" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">
    <rect x="0.75" y="0.75" width="14.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <line x1="8" y1="1" x2="8" y2="11" stroke="currentColor" stroke-width="1.5" />
  </svg>
);

/** Cards | Both | Script: the project's two tabs, alone or side by side. */
export function Tabs() {
  const onKeyDown = (e: KeyboardEvent) => {
    // Arrow keys go from tab to tab, as in any tab list.
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const i = LAYOUTS.indexOf(layout.value);
    const next = LAYOUTS[(i + (e.key === "ArrowRight" ? 1 : LAYOUTS.length - 1)) % LAYOUTS.length];
    showLayout(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <div class="tabs" role="tablist" aria-label="Views" onKeyDown={onKeyDown}>
      {LAYOUTS.map((l) => (
        <button
          type="button"
          key={l}
          id={`tab-${l}`}
          role="tab"
          aria-selected={layout.value === l}
          tabIndex={layout.value === l ? 0 : -1}
          title={TIPS[l]}
          onClick={() => showLayout(l)}
        >
          {l === "both" && <BothIcon />}
          {NAMES[l]}
        </button>
      ))}
    </div>
  );
}
