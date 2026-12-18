import type { JSX } from "preact";
import type { ElementType } from "../script";

// An icon for each element of the script, for the toolbar and the picker:
// drawn in lines on a 16px square, in the text's colour.

const PATHS: Record<ElementType, JSX.Element> = {
  // A clapperboard: a new scene.
  scene: (
    <>
      <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="1.25" />
      <path d="M1.75 6.25h12.5M5.25 2.25l2 4M9.25 2.25l2 4" />
    </>
  ),
  // A paragraph across the page: what happens.
  action: <path d="M2 3.5h12M2 6.5h12M2 9.5h12M2 12.5h7.5" />,
  // Someone: who speaks.
  character: (
    <>
      <circle cx="8" cy="5.25" r="2.75" />
      <path d="M2.75 14.25c.6-2.9 2.75-4.5 5.25-4.5s4.65 1.6 5.25 4.5" />
    </>
  ),
  // Brackets: how it's said.
  parenthetical: <path d="M5.5 2.25C3.5 3.85 2.5 5.75 2.5 8s1 4.15 3 5.75M10.5 2.25c2 1.6 3 3.5 3 5.75s-1 4.15-3 5.75M6.75 8h2.5" />,
  // A speech bubble: what's said.
  dialogue: <path d="M3.75 2.25h8.5a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H7.25l-3.25 3v-3h-.25a1.5 1.5 0 0 1-1.5-1.5v-5.5a1.5 1.5 0 0 1 1.5-1.5z" />,
  // On to the next scene: CUT TO:
  transition: <path d="M2 8h9.25M8 4.5 11.5 8 8 11.5M14 2.75v10.5" />,
  // A camera: one shot.
  shot: (
    <>
      <rect x="1.75" y="4.25" width="8.75" height="7.5" rx="1.25" />
      <path d="m10.5 7 3.75-2.25v6.5L10.5 9" />
    </>
  ),
};

export function ElementIcon({ type }: { type: ElementType }) {
  return (
    <svg
      class="el-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {PATHS[type]}
    </svg>
  );
}
