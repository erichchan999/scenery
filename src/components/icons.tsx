// The app's one family of icons: lines on a 24px square, all of one weight,
// in the text's colour. Every icon in the app comes from here (the script's
// elements, in ElementIcon.tsx, are drawn the same way). Most are from Lucide
// (lucide.dev), some of them first from Feather: their licences are in
// public/licenses.txt, which goes out with the app.

import type { ComponentChildren } from "preact";

interface Props {
  size?: number;
  class?: string;
}

/** The square an icon is drawn on. Bigger ones are drawn a little finer, so they all look one weight. */
export function Icon({ children, size = 16, class: cls }: Props & { children: ComponentChildren }) {
  return (
    <svg
      class={cls}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width={size >= 24 ? 1.6 : size >= 18 ? 1.8 : 2}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** An icon of these paths. */
const draw = (children: ComponentChildren) => (props: Props) => <Icon {...props}>{children}</Icon>;

/* ---------- Everywhere ---------- */

export const ChevronDownIcon = draw(<path d="m6 9 6 6 6-6" />);
export const ChevronUpIcon = draw(<path d="m18 15-6-6-6 6" />);
export const ChevronLeftIcon = draw(<path d="m15 18-6-6 6-6" />);
export const ChevronRightIcon = draw(<path d="m9 18 6-6-6-6" />);
export const PlusIcon = draw(<path d="M5 12h14M12 5v14" />);
export const MinusIcon = draw(<path d="M5 12h14" />);
export const CloseIcon = draw(<path d="M18 6 6 18M6 6l12 12" />);
export const CheckIcon = draw(<path d="M20 6 9 17l-5-5" />);
/** ⋯: what else can be done. */
export const MoreIcon = draw(
  <g fill="currentColor">
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
    <circle cx="5" cy="12" r="1" />
  </g>,
);
/** The small arrow at the end of a button that opens a menu. */
export const Caret = () => (
  <Icon size={14} class="caret">
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
export const SearchIcon = draw(
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.34-4.34" />
  </>,
);
export const WarningIcon = draw(<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01" />);
export const InfoIcon = draw(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4M12 8h.01" />
  </>,
);

/* ---------- Files ---------- */

const PAGE = "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5";

/** A page with a plus: a new project, or a new draft. */
export const NewIcon = draw(<path d={`${PAGE}M9 15h6M12 18v-6`} />);
export const OpenIcon = draw(
  <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />,
);
export const SaveIcon = draw(
  <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7" />,
);
export const SaveAsIcon = draw(
  <path d="M10 2v3a1 1 0 0 0 1 1h5M18 18v-6a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6M18 22H4a2 2 0 0 1-2-2V6M8 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9.172a2 2 0 0 1 1.414.586l2.828 2.828A2 2 0 0 1 22 6.828V16a2 2 0 0 1-2.01 2z" />,
);
/** A clock turned back: as it was last saved. */
export const RevertIcon = draw(<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2" />);
export const DownloadIcon = draw(<path d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5" />);
export const PrintIcon = draw(
  <>
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
    <rect x="6" y="14" width="12" height="8" rx="1" />
  </>,
);
export const ImportIcon = draw(
  <path d="M14 2v5a1 1 0 0 0 1 1h5M4 11V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1M4 15h8M9 18l3-3-3-3" />,
);
export const ExportIcon = draw(
  <path d="M14 2v5a1 1 0 0 0 1 1h5M4 9.344V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2H6a2 2 0 0 1-1.821-1.172M7 12l-3 3 3 3M4 15h8" />,
);

/* ---------- Changing things ---------- */

export const RenameIcon = draw(
  <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4" />,
);
export const DeleteIcon = draw(<path d="M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />);
/** Two sheets, one over the other: copy. */
export const CopyIcon = draw(
  <>
    <rect x="8" y="8" width="14" height="14" rx="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </>,
);
/** The same with a plus on it: another one like it. */
export const DuplicateIcon = draw(
  <>
    <rect x="8" y="8" width="14" height="14" rx="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2M15 12v6M12 15h6" />
  </>,
);

/* ---------- The app ---------- */

export const SunIcon = draw(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
  </>,
);
export const MoonIcon = draw(<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />);
/** Two panes side by side, and one alone. */
export const SideBySideIcon = draw(
  <>
    <rect x="2" y="4" width="20" height="16" rx="2.5" />
    <path d="M12 4v16" />
  </>,
);
export const OneSideIcon = draw(<rect x="2" y="4" width="20" height="16" rx="2.5" />);
/** Cards laid out in rows: the Cards tab. */
export const CardsIcon = draw(
  <>
    <rect x="2" y="4" width="9" height="7" rx="1.5" />
    <rect x="13" y="4" width="9" height="7" rx="1.5" />
    <rect x="2" y="13.5" width="9" height="7" rx="1.5" />
  </>,
);
/** A page of writing: the Script tab, and some script put in a note or comment. */
export const ScriptIcon = draw(<path d={`${PAGE}M16 13H8M16 17H8M10 9H8`} />);

/* ---------- Cards ---------- */

/** One card, written on. */
export const CardIcon = draw(
  <>
    <rect x="2" y="5" width="20" height="14" rx="2.5" />
    <path d="M6 10h8M6 14h5" />
  </>,
);
/** A name and a line across: a divider. */
export const DividerIcon = draw(
  <>
    <path d="M2 12h3M19 12h3" />
    <rect x="7" y="8.5" width="10" height="7" rx="1.75" />
  </>,
);
/** A mouse, its left button filled in: click there. */
export const MouseIcon = draw(
  <>
    <rect x="5" y="2" width="14" height="20" rx="7" />
    <path d="M12 2a7 7 0 0 0-7 7v1h7z" fill="currentColor" />
    <path d="M12 10h7" />
  </>,
);
/** An empty swatch, struck through: no colour. */
export const NoColourIcon = draw(
  <>
    <circle cx="12" cy="12" r="10.5" />
    <path d="M4.6 19.4 19.4 4.6" />
  </>,
);

/* ---------- The script ---------- */

export const LockedIcon = draw(
  <>
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </>,
);
/** A padlock on a draft that's locked, saying so. */
export const LockIcon = () => (
  <svg class="lock-icon" viewBox="0 0 24 24" width="13" height="13" aria-label="Locked" role="img">
    <title>Locked: only comments can be added</title>
    <rect x="3" y="11" width="18" height="11" rx="2.5" fill="currentColor" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
  </svg>
);
/** Two pages side by side: compare. */
export const CompareIcon = draw(
  <>
    <rect x="2" y="3" width="8.5" height="18" rx="1.75" />
    <rect x="13.5" y="3" width="8.5" height="18" rx="1.75" />
    <path d="M5 8h2.5M5 12h2.5M16.5 8H19M16.5 12H19M16.5 16h1.5" />
  </>,
);
/** A page with its name in the middle: the title page. */
export const TitlePageIcon = draw(<path d={`${PAGE}M9 13h6M10.5 16.5h3`} />);

/* ---------- Notes and comments ---------- */

const BUBBLE = "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z";

/** A speech bubble with a plus: comment. */
export const CommentIcon = draw(<path d={`${BUBBLE}M12 8v6M9 11h6`} />);
/** A speech bubble with writing in it: what's been said. */
export const CommentsIcon = draw(<path d={`${BUBBLE}M7 9h10M7 13h6`} />);
/** A sticky note with its corner turned: note. */
export const NoteIcon = draw(<path d="M15 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10zM15 21v-4a2 2 0 0 1 2-2h4M7.5 8h9M7.5 12h5" />);
export const ResolveIcon = draw(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="m16 9-5.5 5.5L8 12" />
  </>,
);
export const ReopenIcon = draw(<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" />);
/** A framed picture of hills and the sun: a picture. */
export const PictureIcon = draw(
  <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </>,
);
/** Sound waves in a circle, as Spotify's mark has them. */
export const SpotifyIcon = draw(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="M7 9.3c3.5-1.1 7.2-.7 10.2.9M7.8 12.9c2.8-.8 5.6-.5 8.1.8M8.6 16.3c2-.5 4-.3 5.8.6" />
  </>,
);

/* ---------- Exporting, and comparing drafts ---------- */

/** Lines pulled apart: show what's folded away between them. */
export const UnfoldIcon = draw(<path d="M12 22v-6M12 8V2M4 12H2M10 12H8M16 12h-2M22 12h-2M15 19l-3 3-3-3M15 5l-3-3-3 3" />);

/** The kinds of file a draft goes out as. Final Draft: a script's page, with its heading, a name and a speech. */
export const FinalDraftIcon = draw(<path d={`${PAGE}M8 12h7M11 15h2M9.5 18h5`} />);
/** Fountain: plain text. */
export const PlainTextIcon = draw(<path d={`${PAGE}M9 14v-1.5h6V14M12 12.5V18M11 18h2`} />);
/** Word. */
export const WordIcon = draw(<path d={`${PAGE}M8.2 12.5 10 18l2-4.5 2 4.5 1.8-5.5`} />);
/** Scenery's own: a hill across the page and a sun, as in its mark. */
export const SceneryIcon = draw(<path d={`${PAGE}M4 17.5c2.6-3.4 5-3.6 7.6-1.4s5.4 2.3 8.4-1.1M9 10h.01`} />);
