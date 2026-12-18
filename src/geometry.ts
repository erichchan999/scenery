import type { Point } from "./model";

/** Where the scratch area is looking: screen = world * zoom + pan. */
export interface Camera {
  pan: Point;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2;
export const MIN_SPLIT = 0.15;
export const MAX_SPLIT = 0.85;
export const DEFAULT_SPLIT = 0.45;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const clampZoom = (z: number) => clamp(z, MIN_ZOOM, MAX_ZOOM);
export const clampSplit = (s: number) => clamp(s, MIN_SPLIT, MAX_SPLIT);

/** Side by side: the cards' share of the width. */
export const MIN_SIDE_SPLIT = 0.2;
export const MAX_SIDE_SPLIT = 0.8;
export const DEFAULT_SIDE_SPLIT = 0.5;
export const clampSideSplit = (s: number) => clamp(s, MIN_SIDE_SPLIT, MAX_SIDE_SPLIT);

/** A point on screen (relative to the scratch viewport) in world units. */
export function toWorld(p: Point, cam: Camera): Point {
  return { x: (p.x - cam.pan.x) / cam.zoom, y: (p.y - cam.pan.y) / cam.zoom };
}

/** Zoom by `factor`, keeping whatever is under `anchor` in the same spot on screen. */
export function zoomAt(cam: Camera, anchor: Point, factor: number): Camera {
  const zoom = clampZoom(cam.zoom * factor);
  const k = zoom / cam.zoom;
  return {
    zoom,
    pan: { x: anchor.x - (anchor.x - cam.pan.x) * k, y: anchor.y - (anchor.y - cam.pan.y) * k },
  };
}

/** A camera that shows every rect, centred, never zooming in past 100%. */
export function fitRects(rects: Rect[], viewport: { w: number; h: number }, padding = 40): Camera {
  if (rects.length === 0) return { pan: { x: padding, y: padding }, zoom: 1 };
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  const w = maxX - minX;
  const h = maxY - minY;
  const zoom = clampZoom(Math.min(1, (viewport.w - 2 * padding) / w, (viewport.h - 2 * padding) / h));
  return {
    zoom,
    pan: { x: (viewport.w - w * zoom) / 2 - minX * zoom, y: (viewport.h - h * zoom) / 2 - minY * zoom },
  };
}

/** Wheel deltas in pixels, whatever unit the device reported them in. */
export function wheelPixels(e: { deltaX: number; deltaY: number; deltaMode: number }, pageHeight: number): Point {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pageHeight : 1;
  return { x: e.deltaX * unit, y: e.deltaY * unit };
}

/** How far the script's page zooms out and in. */
export const MIN_SCRIPT_ZOOM = 0.5;
export const MAX_SCRIPT_ZOOM = 2;
export const clampScriptZoom = (z: number) => clamp(z, MIN_SCRIPT_ZOOM, MAX_SCRIPT_ZOOM);
