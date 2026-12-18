import { theme, toggleTheme } from "../theme";

const Sun = () => (
  <svg class="sun" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="2.9" fill="none" stroke="currentColor" stroke-width="1.5" />
    <path
      d="M8 1.3v1.6M8 13.1v1.6M1.3 8h1.6M13.1 8h1.6M3.26 3.26l1.13 1.13M11.61 11.61l1.13 1.13M3.26 12.74l1.13-1.13M11.61 4.39l1.13-1.13"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />
  </svg>
);

const Moon = () => (
  <svg class="moon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M13.6 9.4A5.9 5.9 0 1 1 6.6 2.4a4.7 4.7 0 0 0 7 7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
  </svg>
);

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
      <Sun />
      <Moon />
    </button>
  );
}
