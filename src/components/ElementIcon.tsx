import type { JSX } from "preact";
import type { ElementType } from "../script";
import { Icon } from "./icons";

// An icon for each element of the script, for the toolbar and the picker:
// drawn as the app's other icons are (see icons.tsx). Seven in a row have to
// look one size and one weight, so none has much more ink than another, and
// their straight lines run along the middle of a pixel at 16px, to be sharp.

const PATHS: Record<ElementType, JSX.Element> = {
  // A clapperboard: a new scene.
  scene: <path d="M3.75 11.25h16.5v7a2 2 0 0 1-2 2H5.75a2 2 0 0 1-2-2zM3.75 11.25l-.55-2.05a1.6 1.6 0 0 1 1.13-1.96l12.5-3.35a1.6 1.6 0 0 1 1.96 1.13l.5 1.85M8.6 6.1l2.6 3.2M14.2 4.6l2.6 3.2" />,
  // A paragraph across the page: what happens.
  action: <path d="M3.75 5.25h16.5M3.75 9.75h16.5M3.75 14.25h16.5M3.75 18.75h9" />,
  // Someone: who speaks.
  character: (
    <>
      <circle cx="12" cy="8.25" r="4.5" />
      <path d="M19.5 20.25a7.5 7.5 0 0 0-15 0" />
    </>
  ),
  // Brackets: how it's said.
  parenthetical: <path d="M7.75 3.5S3.75 6 3.75 11.25s4 7.75 4 7.75M16.25 3.5s4 2.5 4 7.75-4 7.75-4 7.75M9.75 11.25h4.5" />,
  // A speech bubble: what's said.
  dialogue: <path d="M20.25 15.25a2 2 0 0 1-2 2H8l-3.05 2.8a.72.72 0 0 1-1.2-.53V5.75a2 2 0 0 1 2-2h12.5a2 2 0 0 1 2 2z" />,
  // On to the next scene: CUT TO:
  transition: <path d="M3.75 11.25h12M10.5 6l5.25 5.25-5.25 5.25M20.25 4v14.5" />,
  // A camera: one shot.
  shot: (
    <>
      <path d="m15.75 12.6 4.4 2.9a.4.4 0 0 0 .6-.34V7.34a.4.4 0 0 0-.6-.34l-4.4 2.9" />
      <rect x="2.25" y="5.25" width="13.5" height="12" rx="2" />
    </>
  ),
};

export const ElementIcon = ({ type }: { type: ElementType }) => <Icon class="el-icon">{PATHS[type]}</Icon>;
