import { theme, toggleTheme } from "../theme";
import { MoonIcon, SunIcon } from "./icons";

/** Day or night, as a sun and a moon with a knob on the one in use: the top bar's, and the start screen's. */
export function ThemeToggle() {
  const dark = theme.value === "dark";
  return (
    <button
      type="button"
      role="switch"
      class="theme-toggle"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={(e) => {
        toggleTheme();
        // After a mouse click, let go of focus: otherwise Enter, the board's
        // key for editing the selected card, would flip it again.
        if (e.detail > 0) e.currentTarget.blur();
      }}
    >
      <span class="theme-knob" aria-hidden="true" />
      <SunIcon class="sun" />
      <MoonIcon class="moon" />
    </button>
  );
}
