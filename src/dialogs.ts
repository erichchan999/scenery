import { signal } from "@preact/signals";
import type { Board, Tab } from "./model";
import type { DraftImport } from "./importDraft";

/** The mouse and keyboard help sheet: the help for which tab. */
export const helpOpen = signal<Tab | null>(null);

/** The drafts menu → Title page. */
export const titlePageOpen = signal(false);

/** The drafts menu → Export: which kind of file to export the draft as. */
export const exportOpen = signal(false);

/** The Script tab's drafts menu → Rename draft. */
export const renameDraftOpen = signal(false);

/** What importing another project file's drafts would do, waiting for which of them (the drafts menu → Import new draft…). */
export interface ImportOffer {
  /** The file's name. */
  name: string;
  /** Its project. */
  board: Board;
  plan: DraftImport[];
}
export const importOffer = signal<ImportOffer | null>(null);

/** Two drafts compared side by side, scene by scene (the drafts menu → Compare drafts): the older's id, and the newer's. */
export const compareOpen = signal<{ older: string; newer: string } | null>(null);

/** A picture in a note or comment, shown as big as the window lets it be. */
export const pictureOpen = signal<{ src: string; alt: string } | null>(null);

/** While a dialog is open, the board's own keys and clipboard are off. */
export const dialogOpen = () =>
  helpOpen.value !== null || titlePageOpen.value || exportOpen.value || renameDraftOpen.value || importOffer.value !== null || compareOpen.value !== null || pictureOpen.value !== null;

/** The board's title is being retyped in the top bar (after a click on it, or straight after New board). */
export const titleEditing = signal(false);
