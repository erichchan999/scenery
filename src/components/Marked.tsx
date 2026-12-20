// Text of the script as it's marked: its bold, italic and underlined runs
// in spans the stylesheet gives those looks (see ScriptLine.style).

import { markClass, runsOf } from "../script";

export function Marked({ text, style }: { text: string; style?: string }) {
  if (!style || !/[1-7]/.test(style)) return <>{text}</>;
  return (
    <>
      {runsOf(text, style).map((r, i) =>
        r.mark ? (
          <span key={i} class={markClass(r.mark)}>
            {r.text}
          </span>
        ) : (
          r.text
        ),
      )}
    </>
  );
}
