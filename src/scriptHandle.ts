// The Script tab's editor, while the tab is showing: for what works on the
// script from outside it (the toolbar, the comments in the margin, keys
// pressed on a button, the find panel, the drafts compared).

import { scriptSel } from "./store";
import { caretAt, type Sel } from "./script";
import type { ScriptEditor } from "./scriptEditor";

export let scriptEditor: ScriptEditor | null = null;

export function setScriptEditor(ed: ScriptEditor | null) {
  scriptEditor = ed;
}

/** Where the script's caret (or selection) was last: at its start, before it's been anywhere. */
export const lastSel = (): Sel => scriptSel.peek() ?? caretAt(0, 0);

/** Back to the script, if it's showing: the caret (or selection) at `sel`, or where it was last. */
export function backToScript(sel: Sel = lastSel()) {
  scriptEditor?.select(sel, false);
}
