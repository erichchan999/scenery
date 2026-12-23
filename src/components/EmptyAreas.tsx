// What the timeline and the scratch area show with no cards in them yet:
// places like those the cards will take, one after another in the timeline,
// anywhere at all in the scratch area, and how to put a card there. The
// pointer goes through all of it, to the area itself.

import type { ComponentChildren } from "preact";
import { useComputed } from "@preact/signals";
import { dragView } from "../drag";
import { MouseIcon } from "./icons";

const Hint = ({ children }: { children: ComponentChildren }) => (
  <p class="hint">
    <MouseIcon size={18} />
    <span>
      <b>Double-click</b> {children}
    </span>
  </p>
);

export function EmptyTimeline() {
  // A card held over it goes first, wherever it's let go.
  const held = useComputed(() => !!dragView.value?.marker).value;
  return (
    <div class={`flow-empty${held ? " held" : ""}`}>
      <div class="places" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <span key={n} class="place">
            {n}
          </span>
        ))}
      </div>
      <Hint>to add a scene, or drag cards up from Scratch.</Hint>
    </div>
  );
}

export const EmptyScratch = () => (
  <div class="scratch-empty">
    <div class="places" aria-hidden="true">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} class="place" />
      ))}
    </div>
    <Hint>to add an idea.</Hint>
  </div>
);
