/**
 * Shared floor-plan geometry (Boss, Checkpoint 1). Pure: no React, no DOM.
 * Table.x / y / w / h are in grid units on a FLOOR_GRID.w x FLOOR_GRID.h canvas
 * (x, y = top-left corner). Both the host floor and the admin layout editor use
 * these helpers so the two views can never drift apart.
 */
export const FLOOR_GRID = { w: 100, h: 60 } as const;

export interface FloorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** CSS percentages for an absolutely-positioned child of the canvas. */
export function rectToPercent(rect: FloorRect): { left: string; top: string; width: string; height: string } {
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  return {
    left: pct(rect.x, FLOOR_GRID.w),
    top: pct(rect.y, FLOOR_GRID.h),
    width: pct(rect.w, FLOOR_GRID.w),
    height: pct(rect.h, FLOOR_GRID.h),
  };
}

/** Keep a rect fully inside the canvas (whole grid units). */
export function clampRect(rect: FloorRect): FloorRect {
  const w = Math.min(Math.max(1, Math.round(rect.w)), FLOOR_GRID.w);
  const h = Math.min(Math.max(1, Math.round(rect.h)), FLOOR_GRID.h);
  const x = Math.min(Math.max(0, Math.round(rect.x)), FLOOR_GRID.w - w);
  const y = Math.min(Math.max(0, Math.round(rect.y)), FLOOR_GRID.h - h);
  return { x, y, w, h };
}

/** Convert a pointer position inside the canvas element to grid units (not clamped, not rounded). */
export function pointToGrid(
  clientX: number,
  clientY: number,
  canvas: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  return {
    x: canvas.width > 0 ? ((clientX - canvas.left) / canvas.width) * FLOOR_GRID.w : 0,
    y: canvas.height > 0 ? ((clientY - canvas.top) / canvas.height) * FLOOR_GRID.h : 0,
  };
}

export function rectCenter(rect: FloorRect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function rectsOverlap(a: FloorRect, b: FloorRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
