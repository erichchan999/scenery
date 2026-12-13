import { THEMES, setTheme, theme } from "../theme";

/** The themes as File menu items. Picking one leaves the menu open, so you can try each in turn. */
export function ThemeMenuItems() {
  return (
    <div role="group" aria-labelledby="theme-menu-heading">
      <div id="theme-menu-heading" class="menu-heading">
        Theme
      </div>
      {THEMES.map((t) => (
        <button type="button" role="menuitemradio" key={t.id} aria-checked={theme.value === t.id} onClick={() => setTheme(t.id)}>
          <span>{t.name}</span>
          <span class="menu-check" aria-hidden="true">
            {theme.value === t.id ? "✓" : ""}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The themes as a row of buttons, for the start screen. */
export function ThemePicker() {
  return (
    <div class="theme-picker" role="radiogroup" aria-labelledby="theme-picker-label">
      <span id="theme-picker-label">Theme</span>
      {THEMES.map((t) => (
        <button type="button" role="radio" key={t.id} aria-checked={theme.value === t.id} onClick={() => setTheme(t.id)}>
          {t.name}
        </button>
      ))}
    </div>
  );
}
