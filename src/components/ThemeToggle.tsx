import { keep } from "../dom";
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
      onMouseDown={keep}
      onClick={toggleTheme}
    >
      <span class="theme-knob" aria-hidden="true" />
      <SunIcon class="sun" />
      <MoonIcon class="moon" />
    </button>
  );
}
