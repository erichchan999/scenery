// The Script tab's editor, while the tab is showing: for what works on the
// script from outside it (the toolbar, the comments in the margin, keys
// pressed on a button).

import type { ScriptEditor } from "./scriptEditor";

export let scriptEditor: ScriptEditor | null = null;

export function setScriptEditor(ed: ScriptEditor | null) {
  scriptEditor = ed;
}
