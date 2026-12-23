// The scenery behind the start screen: painted flats, cut from board, one
// standing behind another as on a stage. The same world as the app's mark
// (src/logo.svg), on a clear morning in Light and a clear night in Dark. The
// shapes are in sceneryPaths.ts, the paint and the movement in start.css.

import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import {
  BANDS,
  FIRS,
  FIRS_LEFT,
  FIRS_ON_THE_RISE,
  FIRS_RIGHT,
  HILLS,
  HILLS_SHADE,
  HOUSE,
  MOUNTAINS,
  MOUNTAIN_SHADE,
  NEAREST,
  RISE,
  RISE_SHADE,
  ROAD,
  STARS,
  WOODS,
  type Fir,
} from "../sceneryPaths";

/** It has been set since the page opened: it slides into place the once, and is simply there after that. */
let standing = false;

/** One thing hung in the scene. Its drawing reaches far outside its box: that's only 1em across, where its middle is. */
const Piece = ({ class: cls, children }: { class: string; children: ComponentChildren }) => (
  <svg class={cls} viewBox="0 0 100 100" aria-hidden="true">
    {children}
  </svg>
);

/** A flat's face, and under it the light on its cut edge. What stands behind that edge is drawn before it. */
const Face = ({ d }: { d: string }) => (
  <>
    <path class="edge" d={d} />
    <path d={d} />
  </>
);

const Firs = ({ at }: { at: readonly Fir[] }) => (
  <>
    {at.map(([kind, x, y, height]) => (
      <path key={x} d={FIRS[kind]} transform={`translate(${x} ${y}) scale(${height / 100} ${Math.abs(height) / 100})`} />
    ))}
  </>
);

const House = () => (
  <g transform={`translate(${HOUSE}) scale(1.15)`}>
    <path class="wall-side" d="M18 0v-16h27V0z" />
    <path class="wall" d="M0 0v-16L9-27l9 11V0z" />
    <path class="roof" d="M35-37h5v9h-5zM9-30h33.5L48-14.5H19.5L9-27-1.8-14-4-16z" />
    <path class="window" d="M5.5-14h7v8h-7z" />
    <path class="pane" d="M24-11.5h5v5h-5zM34-11.5h5v5h-5z" />
  </g>
);

/** `children` stand in it, behind the wooded hills: the name, on the title card. */
export function Scenery({ children }: { children?: ComponentChildren }) {
  const [setting] = useState(!standing);
  useEffect(() => {
    standing = true;
  }, []);
  return (
    <div class={`scenery${setting ? " setting" : ""}`}>
      <Piece class="sky">
        {BANDS.map((d) => (
          <path key={d} class="band" d={d} />
        ))}
        <g class="stars">
          {STARS.map(([x, y, r]) => (
            <circle key={x} cx={x} cy={y} r={r} />
          ))}
        </g>
      </Piece>
      <Piece class="sun">
        <circle class="halo" r="124" />
        <circle class="halo" r="84" />
        <circle r="52" />
      </Piece>
      <Piece class="moon">
        <circle class="halo" r="96" />
        <circle class="halo" r="66" />
        <circle r="40" />
        <path class="craters" d="M-23-12a10 9 0 1 0 20 0 10 9 0 1 0-20 0M6 9a7 6.5 0 1 0 14 0 7 6.5 0 1 0-14 0M-13 19a4.5 4 0 1 0 9 0 4.5 4 0 1 0-9 0" />
      </Piece>
      <Piece class="flat mountains">
        <Face d={MOUNTAINS} />
        <path class="shade" d={MOUNTAIN_SHADE} />
      </Piece>
      {children}
      <Piece class="flat hills">
        <path d={WOODS} />
        <Face d={HILLS} />
        <path class="shade" d={HILLS_SHADE} />
      </Piece>
      <Piece class="flat rise">
        <Firs at={FIRS_ON_THE_RISE} />
        <House />
        <Face d={RISE} />
        <path class="shade" d={RISE_SHADE} />
        <path class="road" d={ROAD} />
      </Piece>
      <Piece class="flat nearest">
        <Firs at={FIRS_LEFT} />
        <Firs at={FIRS_RIGHT} />
        <Face d={NEAREST} />
      </Piece>
    </div>
  );
}
