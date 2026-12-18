import { showTab, tab } from "../store";
import { TABS, type Tab } from "../model";

const NAMES: Record<Tab, string> = { cards: "Cards", script: "Script" };
const TIPS: Record<Tab, string> = {
  cards: "Lay out the story's scenes on cards",
  script: "Write the screenplay",
};

/** Cards | Script: the project's two tabs, which have nothing to do with each other. */
export function Tabs() {
  const onKeyDown = (e: KeyboardEvent) => {
    // Arrow keys go from tab to tab, as in any tab list.
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab.value) + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    showTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <div class="tabs" role="tablist" aria-label="Views" onKeyDown={onKeyDown}>
      {TABS.map((t) => (
        <button
          type="button"
          key={t}
          id={`tab-${t}`}
          role="tab"
          aria-selected={tab.value === t}
          tabIndex={tab.value === t ? 0 : -1}
          title={TIPS[t]}
          onClick={() => showTab(t)}
        >
          {NAMES[t]}
        </button>
      ))}
    </div>
  );
}
