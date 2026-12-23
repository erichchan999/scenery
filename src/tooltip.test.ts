import { describe, expect, it } from "vitest";
import { withKeys } from "./components/Tooltip";

describe("what a tooltip says, and its keys", () => {
  it("draws the keys at the end apart", () => {
    expect(withKeys("Duplicate (Ctrl+D)")).toEqual({ text: "Duplicate", keys: ["Ctrl", "D"] });
    expect(withKeys("Previous (Shift+Enter)")).toEqual({ text: "Previous", keys: ["Shift", "Enter"] });
    expect(withKeys("Close (Esc)")).toEqual({ text: "Close", keys: ["Esc"] });
    expect(withKeys("Side by side (Ctrl+\\)")).toEqual({ text: "Side by side", keys: ["Ctrl", "\\"] });
    expect(withKeys("Delete (Delete key)")).toEqual({ text: "Delete", keys: ["Delete"] });
    expect(withKeys("Note (Ctrl+Alt+N)")).toEqual({ text: "Note", keys: ["Ctrl", "Alt", "N"] });
    expect(withKeys("Zoom in (Ctrl+wheel)")).toEqual({ text: "Zoom in", keys: ["Ctrl", "wheel"] });
    expect(withKeys("Zoom in (wheel)")).toEqual({ text: "Zoom in", keys: ["wheel"] });
    expect(withKeys("Action (Ctrl+2)")).toEqual({ text: "Action", keys: ["Ctrl", "2"] });
    expect(withKeys("Mouse and keyboard (?)")).toEqual({ text: "Mouse and keyboard", keys: ["?"] });
  });

  it("leaves anything else as it's written", () => {
    expect(withKeys("Back to 100%")).toEqual({ text: "Back to 100%", keys: [] });
    expect(withKeys("The title page (the draft is locked)")).toEqual({ text: "The title page (the draft is locked)", keys: [] });
    expect(withKeys("Remove from this list (the file stays)")).toEqual({ text: "Remove from this list (the file stays)", keys: [] });
    // Words that only begin like a key's name.
    for (const t of ["Back to Blue (Alternate ending)", "On to White (Shift change)", "Back to Pink (Enter Ruth)", "Back to Red (Delete)", "On to Tan (A)"])
      expect(withKeys(t)).toEqual({ text: t, keys: [] });
  });
});
