import { describe, expect, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, clampSplit, fitRects, toWorld, wheelPixels, zoomAt } from "./geometry";

const cam = { pan: { x: 30, y: -20 }, zoom: 0.8 };

describe("zoomAt", () => {
  it("keeps the point under the cursor in place", () => {
    const cursor = { x: 412, y: 233 };
    const before = toWorld(cursor, cam);
    const after = toWorld(cursor, zoomAt(cam, cursor, 1.7));
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it("stays within the zoom limits", () => {
    expect(zoomAt(cam, { x: 0, y: 0 }, 100).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(cam, { x: 0, y: 0 }, 0.001).zoom).toBe(MIN_ZOOM);
  });

  it("doesn't move anything when already at a limit", () => {
    const atMax = { pan: { x: 5, y: 6 }, zoom: MAX_ZOOM };
    expect(zoomAt(atMax, { x: 300, y: 200 }, 2)).toEqual(atMax);
  });
});

describe("fitRects", () => {
  const viewport = { w: 1000, h: 500 };
  const onScreen = (c: { pan: { x: number; y: number }; zoom: number }, r: { x: number; y: number; w: number; h: number }) => ({
    left: r.x * c.zoom + c.pan.x,
    top: r.y * c.zoom + c.pan.y,
    right: (r.x + r.w) * c.zoom + c.pan.x,
    bottom: (r.y + r.h) * c.zoom + c.pan.y,
  });

  it("puts every rect inside the viewport, padding included", () => {
    const rects = [
      { x: -800, y: 100, w: 200, h: 124 },
      { x: 2400, y: 1900, w: 200, h: 124 },
    ];
    const c = fitRects(rects, viewport, 40);
    for (const r of rects) {
      const s = onScreen(c, r);
      expect(s.left).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(s.top).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(s.right).toBeLessThanOrEqual(960 + 1e-9);
      expect(s.bottom).toBeLessThanOrEqual(460 + 1e-9);
    }
  });

  it("centres the cards and never zooms past 100%", () => {
    const c = fitRects([{ x: 0, y: 0, w: 200, h: 100 }], viewport);
    expect(c.zoom).toBe(1);
    const s = onScreen(c, { x: 0, y: 0, w: 200, h: 100 });
    expect((s.left + s.right) / 2).toBeCloseTo(500);
    expect((s.top + s.bottom) / 2).toBeCloseTo(250);
  });

  it("resets to 100% when there are no cards", () => {
    expect(fitRects([], viewport).zoom).toBe(1);
  });
});

describe("wheelPixels", () => {
  it("converts line and page deltas to pixels", () => {
    expect(wheelPixels({ deltaX: 0, deltaY: 3, deltaMode: 1 }, 600)).toEqual({ x: 0, y: 48 });
    expect(wheelPixels({ deltaX: 1, deltaY: 0, deltaMode: 2 }, 600)).toEqual({ x: 600, y: 0 });
    expect(wheelPixels({ deltaX: 5, deltaY: -7, deltaMode: 0 }, 600)).toEqual({ x: 5, y: -7 });
  });
});

describe("clampSplit", () => {
  it("keeps both panes usable", () => {
    expect(clampSplit(0)).toBe(0.15);
    expect(clampSplit(1)).toBe(0.85);
    expect(clampSplit(0.5)).toBe(0.5);
  });
});
