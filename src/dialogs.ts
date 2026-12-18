import { signal } from "@preact/signals";

/** The mouse and keyboard help sheet. */
export const helpOpen = signal(false);

/** File → Script → Title page. */
export const titlePageOpen = signal(false);

/** While a dialog is open, the board's own keys and clipboard are off. */
export const dialogOpen = () => helpOpen.value || titlePageOpen.value;

/** The board's title is being retyped in the top bar (after a click on it, or straight after New board). */
export const titleEditing = signal(false);
