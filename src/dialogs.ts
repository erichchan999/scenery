import { signal } from "@preact/signals";

/** The mouse and keyboard help sheet. */
export const helpOpen = signal(false);

/** While a dialog is open, the board's own keys and clipboard are off. */
export const dialogOpen = () => helpOpen.value;

/** The board's title is being retyped in the top bar (click it, or straight after New board where there's no file dialog to name it). */
export const titleEditing = signal(false);
