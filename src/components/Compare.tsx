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
import { board, scriptSel, tab } from "../store";
import { compareOpen } from "../dialogs";
import { compareDrafts, tally, type LineRow, type SceneRow, type Section } from "../compare";
import { atLeft, caretAt, clampSel, spaceBefore, type ScriptLine } from "../script";
import { copyFrom, copyLines } from "../scriptClip";
import { scriptEditor } from "../scriptHandle";
import type { Draft } from "../model";
import { CloseIcon, CompareIcon, CopyIcon } from "./icons";

/** Back to the script, the caret where it was. */
function close() {
  compareOpen.value = null;
  const ed = scriptEditor;
  if (ed && tab.peek() === "script") ed.select(clampSel(ed.lines, scriptSel.peek() ?? caretAt(0, 0)), false);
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

/** Copy a scene (from its button), elements and all. */
function CopyScene({ s, label }: { s: Section; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      class="compare-copy"
      title="Copy this scene, to paste into the script"
      aria-label={label}
      onClick={() => {
        if (!copyLines(s.lines)) return;
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      <CopyIcon />
      <span>{done ? "Copied" : "Copy"}</span>
    </button>
  );
}

const sceneName = (s: Section) => (s.number === 0 ? "Before the first scene" : `Scene ${s.number}`);

/** What a scene's header says on each side: which scene it is there, and what became of it. */
function heads(r: SceneRow): Record<Side, string> {
  const old = r.old ? sceneName(r.old) : "";
  const now = r.new ? sceneName(r.new) : "";
  if (r.kind === "added") return { old: "", new: `${now} · New` };
  if (r.kind === "removed") return { old: `${old} · Cut`, new: "" };
  const what = r.kind === "changed" ? " · Rewritten" : "";
  if (r.moved) return { old: `${old} · Moved to ${r.new!.number}`, new: `${now} · Moved from ${r.old!.number}${what}` };
  return { old, new: `${now}${what}` };
}

/** One scene, both sides, a row for each line. `base`: where its lines start in each side's whole list (what's copied). */
function SceneView({ r, index, base }: { r: SceneRow; index: number; base: Record<Side, number> }) {
  const rows = rowsOf(r);
  const left = useMemo(() => ({ old: r.old ? atLeft(r.old.lines) : new Set<number>(), new: r.new ? atLeft(r.new.lines) : new Set<number>() }), [r]);
  const head = heads(r);
  const change = r.kind !== "same" || r.moved;
  const prev: Record<Side, ScriptLine | null> = { old: null, new: null };
  return (
    <section class={`compare-scene ${r.kind}${r.moved ? " moved" : ""}`} data-change={change ? index : undefined} aria-label={head.new || head.old}>
      <div class="compare-row compare-head">
        {SIDES.map((side) => {
          const s = r[side];
          return (
            <div key={side} class={`compare-cell ${side}`} data-side={side}>
              {s && (
                <>
                  <span class="compare-name">{head[side]}</span>
                  <CopyScene s={s} label={`Copy ${sceneName(s).toLowerCase()} of the ${side === "old" ? "older" : "newer"} draft`} />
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
                    {l.text}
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
  const first = rows[0].new!;
  const last = rows[rows.length - 1].new!;
  const which = first === last ? sceneName(first) : `${first.number === 0 ? "The opening" : `Scenes ${first.number}`}–${last.number}`;
  return (
    <button type="button" class="compare-fold" onClick={open} title="Show them">
      {which}: the same in both
    </button>
  );
}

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

  useLayoutEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", esc, true);
    panel.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", esc, true);
  }, []);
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
    copyFrom(e, root, flat[side], els);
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
      for (; k < end; k++) out.push(<SceneView key={k} r={rows[k]} index={k} base={bases[k]} />);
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
    body.current?.querySelector<HTMLElement>(`[data-change="${changes[next]}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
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
          <CompareIcon />
          Compare drafts
        </h2>
        <DraftPicker label="Older" value={older.id} drafts={drafts} set={(id) => (compareOpen.value = { ...open, older: id })} />
        <span class="compare-arrow" aria-hidden="true">
          →
        </span>
        <DraftPicker label="Newer" value={newer.id} drafts={drafts} set={(id) => (compareOpen.value = { ...open, newer: id })} />
        <p class="compare-summary" aria-live="polite">
          {older.id === newer.id ? "The same draft on both sides." : summary.length ? `Scenes: ${summary.join(", ")}` : "No changes: every scene is the same."}
        </p>
        <div class="compare-nav">
          <button type="button" disabled={!changes.length} onClick={() => go(-1)} title="The change before">
            ↑ Previous
          </button>
          <button type="button" disabled={!changes.length} onClick={() => go(1)} title="The next change">
            ↓ Next
          </button>
        </div>
        <button type="button" class="compare-close" onClick={close} title="Back to the script (Esc)" aria-label="Close">
          <CloseIcon />
        </button>
      </header>
      <div ref={body} class="compare-body" onPointerDown={down} onCopy={copy}>
        <div class="compare-row compare-names" aria-hidden="true">
          <div class="compare-cell old">{older.name}</div>
          <div class="compare-cell new">{newer.name}</div>
        </div>
        {out}
        {rows.length === 0 && <p class="compare-empty">Neither draft has any script yet.</p>}
      </div>
    </div>
  );
}
