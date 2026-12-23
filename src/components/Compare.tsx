// Two drafts side by side, scene by scene (the drafts menu → Compare
// drafts): each scene of the newer draft beside the same scene in the older,
// wherever it was; new scenes, scenes cut (OMITTED, as a revised script
// marks them), scenes moved; in a scene rewritten, its lines lined up, those
// changed tinted, and starred in the newer draft's margin as revision pages
// are. Nothing is compared word by word. Runs of scenes that are the same
// fold away. Copied, either side's script pastes into the script as script.
// See compare.ts, and SCOPE.md, "Comparing drafts".

import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { gliding } from "../dom";
import { board, tab } from "../store";
import { compareOpen } from "../dialogs";
import { compareDrafts, tally, type LineRow, type SceneRow, type Section } from "../compare";
import { atLeft, spaceBefore, type ScriptLine } from "../script";
import { copyFrom, copyLines } from "../scriptClip";
import { backToScript } from "../scriptHandle";
import type { Draft } from "../model";
import { Caret, ChevronDownIcon, ChevronUpIcon, CloseIcon, CompareIcon, UnfoldIcon } from "./icons";
import { CopyButton } from "./Body";
import { Marked } from "./Marked";
import { useEscape } from "./Menu";
import { useKeyboardIn } from "./Modal";

/** Back to the script, the caret where it was. */
function close() {
  compareOpen.value = null;
  if (tab.peek() === "script") backToScript();
}

/** Scenes the same, this many or more in a row, fold into one bar. */
const FOLD = 2;

type Side = "old" | "new";
const SIDES: readonly Side[] = ["old", "new"];

/** A scene's rows, both sides: its lines lined up where it was rewritten; one side's alone where it's new or was cut. */
function rowsOf(r: SceneRow): LineRow[] {
  if (r.kind === "changed") return r.lines;
  if (r.kind === "added") return r.new!.lines.map((_, k) => ({ kind: "added", old: null, new: k }));
  if (r.kind === "removed") return r.old!.lines.map((_, k) => ({ kind: "removed", old: k, new: null }));
  return r.new!.lines.map((_, k) => ({ kind: "same", old: k, new: k }));
}

const sceneName = (s: Section) => (s.number === 0 ? "Before the first scene" : `Scene ${s.number}`);

/** What became of a scene, said beside its number, and the colour it's said in. */
type Fate = ["new" | "cut" | "rewritten" | "moved", string];

/** What a scene's header says on each side of what became of it. */
function fates(r: SceneRow): Record<Side, Fate[]> {
  if (r.kind === "added") return { old: [], new: [["new", "New"]] };
  if (r.kind === "removed") return { old: [["cut", "Cut"]], new: [] };
  const out: Record<Side, Fate[]> = { old: [], new: [] };
  if (r.moved) {
    out.old.push(["moved", `Moved to ${r.new!.number}`]);
    out.new.push(["moved", `Moved from ${r.old!.number}`]);
  }
  if (r.kind === "changed") out.new.push(["rewritten", "Rewritten"]);
  return out;
}

/**
 * One scene, both sides, a row for each line. `base`: where its lines start
 * in each side's whole list (what's copied). `unfolded`: it's the first of
 * some just unfolded, so the keyboard goes on from here: the bar it was on
 * is gone.
 */
function SceneView({ r, index, base, unfolded }: { r: SceneRow; index: number; base: Record<Side, number>; unfolded?: boolean }) {
  const scene = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (unfolded) scene.current!.focus({ preventScroll: true });
  }, []);
  const rows = rowsOf(r);
  const left = useMemo(() => ({ old: r.old ? atLeft(r.old.lines) : new Set<number>(), new: r.new ? atLeft(r.new.lines) : new Set<number>() }), [r]);
  const fate = fates(r);
  const label = [sceneName((r.new ?? r.old)!), ...(r.new ? fate.new : fate.old).map(([, what]) => what)].join(" · ");
  const change = r.kind !== "same" || r.moved;
  const prev: Record<Side, ScriptLine | null> = { old: null, new: null };
  return (
    <section ref={scene} class={`compare-scene ${r.kind}${r.moved ? " moved" : ""}`} data-change={change ? index : undefined} aria-label={label} tabIndex={unfolded ? -1 : undefined}>
      <div class="compare-row compare-head">
        {SIDES.map((side) => {
          const s = r[side];
          return (
            <div key={side} class={`compare-cell ${side}`} data-side={side}>
              {s && (
                <>
                  <span class="compare-name">{sceneName(s)}</span>
                  {fate[side].map(([kind, what]) => (
                    <span key={kind} class={`compare-fate ${kind}`}>
                      {what}
                    </span>
                  ))}
                  <CopyButton
                    copy={() => copyLines(s.lines)}
                    class="compare-copy"
                    title="Copy this scene, to paste into the script"
                    label={`Copy ${sceneName(s).toLowerCase()} of the ${side === "old" ? "older" : "newer"} draft`}
                    idle="Copy"
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      {rows.map((row, n) => {
        // As much space before the row as either side's line wants.
        let space = 0;
        for (const side of SIDES) {
          const k = row[side];
          const l = k === null ? null : r[side]!.lines[k];
          if (l) {
            space = Math.max(space, spaceBefore(l.type, prev[side]?.type ?? null));
            prev[side] = l;
          }
        }
        return (
          <div key={n} class={`compare-row ${row.kind}`} style={space ? { "--space": String(space) } : undefined}>
            {SIDES.map((side) => {
              const k = row[side];
              const s = r[side];
              if (k === null || !s) {
                const omitted = side === "new" && r.kind === "removed" && n === 0;
                return (
                  <div key={side} class={`compare-cell ${side} empty`} data-side={side}>
                    {omitted && <div class="compare-omitted">OMITTED</div>}
                  </div>
                );
              }
              const l = s.lines[k];
              const mark = row.kind === "same" ? "" : row.kind === "changed" ? " changed" : side === "new" ? " added" : " removed";
              return (
                <div key={side} class={`compare-cell ${side}${mark}`} data-side={side}>
                  <div class="ln" data-type={l.type} data-i={base[side] + k} data-at-left={left[side].has(k) ? "" : undefined}>
                    <Marked text={l.text} style={l.style} />
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}

/** Scenes the same, folded into a bar: a click unfolds them. */
function Folded({ rows, open }: { rows: SceneRow[]; open: () => void }) {
  const first = rows[0].new!.number;
  const last = rows[rows.length - 1].new!.number;
  const from = Math.max(first, 1);
  const which = `${first === 0 ? "The opening and scene" : "Scene"}${from === last ? ` ${last}` : `s ${from}–${last}`}`;
  return (
    <button type="button" class="compare-fold" onClick={open} title="Show them">
      <span>
        <UnfoldIcon size={14} />
        {which}: the same in both
      </span>
    </button>
  );
}

/** Which draft a side shows, over it. */
function DraftPicker({ label, value, drafts, set }: { label: string; value: string; drafts: readonly Draft[]; set: (id: string) => void }) {
  return (
    <label class="compare-pick">
      <span>{label}</span>
      <select value={value} aria-label={label} onChange={(e) => set(e.currentTarget.value)}>
        {drafts.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <Caret />
    </label>
  );
}

/** The comparison, over the window: Esc or Close to go back to the script. */
export function CompareDrafts() {
  const open = compareOpen.value!;
  const drafts = board.value.drafts;
  const older = drafts.find((d) => d.id === open.older) ?? drafts[0];
  const newer = drafts.find((d) => d.id === open.newer) ?? drafts[drafts.length - 1];
  const rows = useMemo(() => compareDrafts(older.script, newer.script), [older.script, newer.script]);
  const counts = tally(rows);
  // Each side's lines, in the order they're drawn (folded ones too), and where each scene's start among them.
  const { flat, bases } = useMemo(() => {
    const flat: Record<Side, ScriptLine[]> = { old: [], new: [] };
    const bases = rows.map((r) => {
      const at = { old: flat.old.length, new: flat.new.length };
      if (r.old) flat.old.push(...r.old.lines);
      if (r.new) flat.new.push(...r.new.lines);
      return at;
    });
    return { flat, bases };
  }, [rows]);
  const [unfolded, setUnfolded] = useState<ReadonlySet<number>>(new Set());
  const body = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(-1);
  const panel = useRef<HTMLDivElement>(null);

  useEscape(true, close);
  useKeyboardIn(panel);
  useLayoutEffect(() => {
    setUnfolded(new Set());
    setAt(-1);
    body.current?.scrollTo({ top: 0 });
  }, [older.id, newer.id]);

  // While selecting on one side, the other can't be: what's copied is that side's script, in order.
  const down = (e: PointerEvent) => {
    const side = (e.target as Element).closest<HTMLElement>(".compare-cell")?.dataset.side;
    const el = body.current!;
    if (side) el.dataset.selecting = side;
    else delete el.dataset.selecting;
  };
  const copy = (e: ClipboardEvent) => {
    const root = body.current!;
    const side = (root.dataset.selecting as Side | undefined) ?? "new";
    const els: (Element | undefined)[] = [];
    for (const el of root.querySelectorAll<HTMLElement>(`.compare-cell.${side} .ln[data-i]`)) els[Number(el.dataset.i)] = el;
    copyFrom(e, flat[side], els);
  };

  const out: JSX.Element[] = [];
  for (let k = 0; k < rows.length; ) {
    const r = rows[k];
    if (r.kind === "same" && !r.moved) {
      let end = k;
      while (end < rows.length && rows[end].kind === "same" && !rows[end].moved) end++;
      if (end - k >= FOLD && !unfolded.has(k)) {
        const start = k;
        out.push(<Folded key={`fold${k}`} rows={rows.slice(k, end)} open={() => setUnfolded(new Set([...unfolded, start]))} />);
        k = end;
        continue;
      }
      for (; k < end; k++) out.push(<SceneView key={k} r={rows[k]} index={k} base={bases[k]} unfolded={unfolded.has(k)} />);
      continue;
    }
    out.push(<SceneView key={k} r={r} index={k} base={bases[k]} />);
    k++;
  }
  const changes = rows.map((r, k) => (r.kind !== "same" || r.moved ? k : -1)).filter((k) => k >= 0);

  const go = (step: 1 | -1) => {
    if (!changes.length) return;
    const now = changes.indexOf(at);
    const next = now < 0 ? (step === 1 ? 0 : changes.length - 1) : (now + step + changes.length) % changes.length;
    setAt(changes[next]);
    body.current?.querySelector<HTMLElement>(`[data-change="${changes[next]}"]`)?.scrollIntoView({ block: "start", behavior: gliding() });
  };

  const summary = [
    counts.changed && `${counts.changed} rewritten`,
    counts.added && `${counts.added} new`,
    counts.removed && `${counts.removed} cut`,
    counts.moved && `${counts.moved} moved`,
  ].filter(Boolean);

  return (
    <div ref={panel} class="compare" role="dialog" aria-modal="true" aria-labelledby="compare-title" tabIndex={-1}>
      <header class="compare-bar">
        <h2 id="compare-title">
          <CompareIcon size={18} />
          Compare drafts
        </h2>
        <p class="compare-summary" aria-live="polite">
          {older.id === newer.id ? "The same draft on both sides." : summary.length ? `Scenes: ${summary.join(", ")}` : "No changes: every scene is the same."}
        </p>
        <div class="compare-nav">
          <button type="button" class="bar-btn" disabled={!changes.length} onClick={() => go(-1)} title="The change before">
            <ChevronUpIcon />
            Previous
          </button>
          <button type="button" class="bar-btn" disabled={!changes.length} onClick={() => go(1)} title="The next change">
            <ChevronDownIcon />
            Next
          </button>
        </div>
        <button type="button" class="icon-btn" onClick={close} title="Back to the script (Esc)" aria-label="Close">
          <CloseIcon size={18} />
        </button>
      </header>
      <div ref={body} class="compare-body" onPointerDown={down} onCopy={copy}>
        <div class="compare-row compare-picks">
          <DraftPicker label="Older" value={older.id} drafts={drafts} set={(id) => (compareOpen.value = { ...open, older: id })} />
          <DraftPicker label="Newer" value={newer.id} drafts={drafts} set={(id) => (compareOpen.value = { ...open, newer: id })} />
        </div>
        {out}
        {rows.length === 0 && <p class="compare-empty">Neither draft has any script yet.</p>}
      </div>
    </div>
  );
}
