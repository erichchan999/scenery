import logo from "../logo.svg";

/**
 * Scenery's mark: painted hills, one flat behind another, and a low sun. The
 * same in either theme, as on the browser's tab and the installed app's icon
 * (drawn from the same file: see scripts/make-icons.mjs).
 */
export const Logo = ({ size }: { size: number }) => <img class="logo" src={logo} width={size} height={size} alt="" draggable={false} />;
