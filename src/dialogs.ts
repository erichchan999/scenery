import { signal } from "@preact/signals";
import type { Board, Picture, Tab } from "./model";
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
export const pictureOpen = signal<Picture | null>(null);

/** What's asked before something goes that can't simply be put back (a draft deleted, say). */
export interface Question {
  /** What would be done: "Delete “Draft 2”?" */
  title: string;
  /** What goes with it, and whether it can be taken back. */
  detail: string;
  /** What the button that does it says; the other's Cancel. */
  action: string;
  answer: (yes: boolean) => void;
}
export const question = signal<Question | null>(null);

/** A passing message, e.g. a file that couldn't be opened. Dismissable. */
export const notice = signal<string | null>(null);

/** Ask before doing something: true once told to go ahead, false if not. */
export function ask(q: Omit<Question, "answer">): Promise<boolean> {
  question.peek()?.answer(false); // one at a time: something else has come up
  return new Promise((resolve) => {
    question.value = {
      ...q,
      answer: (yes) => {
        question.value = null;
        resolve(yes);
      },
    };
  });
}

/** While a dialog is open, the board's own keys and clipboard are off. */
export const dialogOpen = () =>
  helpOpen.value !== null ||
  titlePageOpen.value ||
  exportOpen.value ||
  renameDraftOpen.value ||
  importOffer.value !== null ||
  compareOpen.value !== null ||
  pictureOpen.value !== null ||
  question.value !== null;

/** The board's title is being retyped in the top bar (after a click on it). */
export const titleEditing = signal(false);

/** Rename the board to what's typed in its title field, if that's open. */
export function finishTitle() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.classList.contains("board-title-input")) el.blur();
}
