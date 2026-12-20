// Small line icons: for the Script tab's margins (comments, notes, and what
// they can say), and a few more. 16 by 16, drawn in the text's colour.

import type { JSX } from "preact";

export function Icon({ children, size = 16 }: { children: JSX.Element | JSX.Element[]; size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/** A speech bubble with a plus: comment. */
export const CommentIcon = () => (
  <Icon>
    <path d="M3.75 2.25h8.5a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H7.25l-3.25 3v-3h-.25a1.5 1.5 0 0 1-1.5-1.5v-5.5a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="M8 4.5v4M6 6.5h4" />
  </Icon>
);

/** A sticky note with its corner turned: note. */
export const NoteIcon = () => (
  <Icon>
    <path d="M3.25 2.25h9.5a1 1 0 0 1 1 1v6.5l-4 4h-6.5a1 1 0 0 1-1-1v-9.5a1 1 0 0 1 1-1z" />
    <path d="M13.75 9.75h-3a1 1 0 0 0-1 1v3" />
    <path d="M5 5.5h6M5 8h3.5" />
  </Icon>
);

/** A page with lines at a script's indents: some script. */
export const ScriptIcon = () => (
  <Icon>
    <path d="M4 1.75h8a1.25 1.25 0 0 1 1.25 1.25v10a1.25 1.25 0 0 1-1.25 1.25H4A1.25 1.25 0 0 1 2.75 13V3A1.25 1.25 0 0 1 4 1.75z" />
    <path d="M5 5h6M7 7.5h3M6 10h4.5" />
  </Icon>
);

/** A framed picture of hills and the sun: a picture. */
export const PictureIcon = () => (
  <Icon>
    <rect x="2" y="3" width="12" height="10" rx="1.5" />
    <circle cx="5.75" cy="6.25" r="1.1" />
    <path d="m2.5 11.5 3.25-3 2.5 2.25L10.5 8.5l3 3" />
  </Icon>
);

/** Sound waves in a circle, as Spotify's mark has them. */
export const SpotifyIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="6.25" />
    <path d="M4.75 6.25c2.25-.75 4.75-.5 6.75.6M5.25 8.6c1.85-.55 3.7-.35 5.35.5M5.75 10.85c1.35-.35 2.65-.2 3.85.4" />
  </Icon>
);

export const CheckIcon = () => (
  <Icon>
    <path d="m3 8.5 3.25 3.25L13 4.75" />
  </Icon>
);

export const MoreIcon = () => (
  <Icon>
    <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2.2" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon size={14}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
);

/** Two sheets, one over the other: copy. */
export const CopyIcon = () => (
  <Icon size={14}>
    <rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.25" />
    <path d="M10.75 5.25v-1.5a1.25 1.25 0 0 0-1.25-1.25h-5.75a1.25 1.25 0 0 0-1.25 1.25V9.5a1.25 1.25 0 0 0 1.25 1.25h1.5" />
  </Icon>
);

/** Two pages side by side: compare. */
export const CompareIcon = () => (
  <Icon>
    <rect x="1.75" y="2.75" width="5.5" height="10.5" rx="1" />
    <rect x="8.75" y="2.75" width="5.5" height="10.5" rx="1" />
    <path d="M3.25 5.5h2.5M3.25 8h2.5M10.25 5.5h2.5M10.25 8h2.5M10.25 10.5h1.5" />
  </Icon>
);

/** A padlock: the draft is locked. */
export const LockIcon = () => (
  <svg class="lock-icon" viewBox="0 0 16 16" width="13" height="13" aria-label="Locked" role="img">
    <title>Locked: only comments can be added</title>
    <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6" />
  </svg>
);
