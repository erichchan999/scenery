import { describe, expect, it } from "vitest";
import { withKeys } from "./components/Tooltip";

describe("what a tooltip says, and its keys", () => {
  it("draws the keys at the end apart", () => {
    expect(withKeys("Duplicate (Ctrl+D)")).toEqual({ text: "Duplicate", keys: ["Ctrl", "D"] });
    expect(withKeys("Previous (Shift+Enter)")).toEqual({ text: "Previous", keys: ["Shift", "Enter"] });
    expect(withKeys("Close (Esc)")).toEqual({ text: "Close", keys: ["Esc"] });
    expect(withKeys("Side by side (Ctrl+\\)")).toEqual({ text: "Side by side", keys: ["Ctrl", "\\"] });
    expect(withKeys("Delete (Delete key)")).toEqual({ text: "Delete", keys: ["Delete"] });
  });

  it("leaves anything else as it's written", () => {
    expect(withKeys("Back to 100%")).toEqual({ text: "Back to 100%", keys: [] });
    expect(withKeys("The title page (the draft is locked)")).toEqual({ text: "The title page (the draft is locked)", keys: [] });
    expect(withKeys("Remove from this list (the file stays)")).toEqual({ text: "Remove from this list (the file stays)", keys: [] });
  });
});
