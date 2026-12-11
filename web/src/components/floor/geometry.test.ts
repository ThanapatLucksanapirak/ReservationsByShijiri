import { describe, expect, it } from "vitest";
import { FLOOR_GRID, clampRect, pointToGrid, rectCenter, rectToPercent, rectsOverlap } from "./geometry";

describe("floor geometry", () => {
  it("maps grid units to percentages of the 100 x 60 canvas", () => {
    expect(rectToPercent({ x: 50, y: 30, w: 10, h: 6 })).toEqual({ left: "50%", top: "50%", width: "10%", height: "10%" });
  });
  it("clamps a rect inside the canvas and rounds to whole units", () => {
    expect(clampRect({ x: 95.4, y: -3, w: 14, h: 9 })).toEqual({ x: FLOOR_GRID.w - 14, y: 0, w: 14, h: 9 });
    expect(clampRect({ x: 2, y: 58, w: 0, h: 500 })).toEqual({ x: 2, y: 0, w: 1, h: 60 });
  });
  it("converts a pointer position to grid units", () => {
    expect(pointToGrid(150, 80, { left: 100, top: 50, width: 500, height: 300 })).toEqual({ x: 10, y: 6 });
    expect(pointToGrid(1, 1, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
  it("finds centres and overlaps (touching edges do not overlap)", () => {
    expect(rectCenter({ x: 6, y: 24, w: 14, h: 9 })).toEqual({ x: 13, y: 28.5 });
    expect(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 10, h: 10 })).toBe(true);
  });
});
