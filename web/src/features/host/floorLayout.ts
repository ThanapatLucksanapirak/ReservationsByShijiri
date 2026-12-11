/**
 * Where each table is drawn on the host floor (grid units of the shared
 * 100 x 60 FloorCanvas). PURE.
 *
 * - "plan": the owner's real layout (Table.x / y / w / h) when its tables are big
 *   enough to carry the tile anatomy (name, status line, sub line).
 * - "grid": host-admin.md 1.4 fallback: "if config would force smaller, fall back to
 *   a tidy auto-grid by area rather than shrinking text". Areas are stacked in
 *   sortOrder; tables keep the room's reading order (top-to-bottom, left-to-right).
 */
import type { Area, ID, Table } from "@/lib/domain/types";
import { FLOOR_GRID, type FloorRect } from "@/components/floor";

export type FloorLayoutMode = "plan" | "grid";

export interface AreaBox {
  areaId: ID;
  name: string;
  rect: FloorRect;
}

export interface FloorLayout {
  mode: FloorLayoutMode;
  /** Table id -> rect in grid units (active tables only). */
  rects: Map<ID, FloorRect>;
  /** Tables in render (= tab) order: by area, then reading order. */
  order: ID[];
  areas: AreaBox[];
}

/** Smallest table edge (grid units) that still fits the tile anatomy at ~640 px canvas width. */
export const MIN_PLAN_EDGE = 13;

const MARGIN = 1;
const LABEL_BAND = 4.5;
const AREA_PAD = 1.2;
const AREA_GAP = 1.6;
const CELL_GAP = 1.8;

/** Reading order: rows of tables whose tops are within half a table of each other, then by x. */
export function readingOrder<T extends Pick<Table, "id" | "x" | "y" | "h" | "name">>(tables: readonly T[]): T[] {
  const sorted = [...tables].sort((a, b) => a.y - b.y || a.x - b.x || a.name.localeCompare(b.name));
  const rows: T[][] = [];
  for (const t of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(t.y - row[0].y) <= Math.max(2, row[0].h / 2)) row.push(t);
    else rows.push([t]);
  }
  return rows.flatMap((r) => r.sort((a, b) => a.x - b.x || a.name.localeCompare(b.name)));
}

function groupByArea(tables: readonly Table[], areas: readonly Area[]): { area: Pick<Area, "id" | "name">; tables: Table[] }[] {
  const sortedAreas = [...areas].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const groups = sortedAreas
    .map((area) => ({ area: { id: area.id, name: area.name }, tables: readingOrder(tables.filter((t) => t.areaId === area.id)) }))
    .filter((g) => g.tables.length > 0);
  const known = new Set(sortedAreas.map((a) => a.id));
  const orphans = tables.filter((t) => !known.has(t.areaId));
  if (orphans.length) groups.push({ area: { id: "area_other", name: "Other" }, tables: readingOrder(orphans) });
  return groups;
}

/** Column count for the auto-grid: about 1.4 columns per row of the room, 3..6. */
export function gridColumns(tableCount: number): number {
  return Math.min(6, Math.max(3, Math.ceil(Math.sqrt(tableCount * 1.4))));
}

function planLayout(groups: ReturnType<typeof groupByArea>): FloorLayout {
  const rects = new Map<ID, FloorRect>();
  const areas: AreaBox[] = [];
  for (const g of groups) {
    for (const t of g.tables) rects.set(t.id, { x: t.x, y: t.y, w: t.w, h: t.h });
    const minX = Math.min(...g.tables.map((t) => t.x));
    const minY = Math.min(...g.tables.map((t) => t.y));
    const maxX = Math.max(...g.tables.map((t) => t.x + t.w));
    const maxY = Math.max(...g.tables.map((t) => t.y + t.h));
    const x = Math.max(0, minX - AREA_PAD);
    const y = Math.max(0, minY - LABEL_BAND);
    areas.push({
      areaId: g.area.id,
      name: g.area.name,
      rect: { x, y, w: Math.min(FLOOR_GRID.w, maxX + AREA_PAD) - x, h: Math.min(FLOOR_GRID.h, maxY + AREA_PAD) - y },
    });
  }
  return { mode: "plan", rects, order: groups.flatMap((g) => g.tables.map((t) => t.id)), areas };
}

function gridLayout(groups: ReturnType<typeof groupByArea>): FloorLayout {
  const count = groups.reduce((n, g) => n + g.tables.length, 0);
  const cols = gridColumns(count);
  const rowsPer = groups.map((g) => Math.ceil(g.tables.length / cols));
  const totalRows = rowsPer.reduce((a, b) => a + b, 0);
  const A = groups.length;
  const innerW = FLOOR_GRID.w - 2 * MARGIN - 2 * AREA_PAD;
  const cellW = (innerW - (cols - 1) * CELL_GAP) / cols;
  const fixedH = 2 * MARGIN + A * (LABEL_BAND + AREA_PAD) + (A - 1) * AREA_GAP + (totalRows - A) * CELL_GAP;
  // Rows never taller than ~0.62 of a cell's width (keeps tiles landscape like real tables).
  const cellH = Math.min((FLOOR_GRID.h - fixedH) / Math.max(1, totalRows), cellW * 0.62);

  const rects = new Map<ID, FloorRect>();
  const areas: AreaBox[] = [];
  let y = MARGIN;
  groups.forEach((g, gi) => {
    const rows = rowsPer[gi];
    const areaH = LABEL_BAND + rows * cellH + (rows - 1) * CELL_GAP + AREA_PAD;
    areas.push({ areaId: g.area.id, name: g.area.name, rect: { x: MARGIN, y, w: FLOOR_GRID.w - 2 * MARGIN, h: areaH } });
    g.tables.forEach((t, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = MARGIN + AREA_PAD + c * (cellW + CELL_GAP);
      const cy = y + LABEL_BAND + r * (cellH + CELL_GAP);
      if (t.shape === "round") {
        // Drawn as a rounded "stadium" a little narrower than the cell: reads as round, keeps room for the words.
        const w = Math.min(cellW, Math.max(cellH, cellW * 0.86));
        rects.set(t.id, { x: cx + (cellW - w) / 2, y: cy, w, h: cellH });
      } else {
        rects.set(t.id, { x: cx, y: cy, w: cellW, h: cellH });
      }
    });
    y += areaH + AREA_GAP;
  });
  return { mode: "grid", rects, order: groups.flatMap((g) => g.tables.map((t) => t.id)), areas };
}

/** Pick plan or grid and place every ACTIVE table (inactive tables are hidden on the host floor). */
export function floorLayout(tables: readonly Table[], areas: readonly Area[], force?: FloorLayoutMode): FloorLayout {
  const active = tables.filter((t) => t.active);
  const groups = groupByArea(active, areas);
  if (active.length === 0) return { mode: "grid", rects: new Map(), order: [], areas: [] };
  const smallest = Math.min(...active.map((t) => Math.min(t.w, t.h)));
  const mode: FloorLayoutMode = force ?? (smallest >= MIN_PLAN_EDGE ? "plan" : "grid");
  return mode === "plan" ? planLayout(groups) : gridLayout(groups);
}

/**
 * Thin bar joining two tables of a combination that a party occupies, in grid units.
 * Horizontal when the tables sit side by side, vertical when stacked; null when they are apart.
 */
export function comboLink(a: FloorRect, b: FloorRect, thickness = 0.9): FloorRect | null {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const overlapY = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
  const gapX = right.x - (left.x + left.w);
  if (overlapY > 0 && gapX >= -0.01 && gapX <= 6) {
    const cy = Math.max(left.y, right.y) + overlapY / 2;
    return { x: left.x + left.w - 0.6, y: cy - thickness / 2, w: Math.max(0, gapX) + 1.2, h: thickness };
  }
  const [top, bottom] = a.y <= b.y ? [a, b] : [b, a];
  const overlapX = Math.min(top.x + top.w, bottom.x + bottom.w) - Math.max(top.x, bottom.x);
  const gapY = bottom.y - (top.y + top.h);
  if (overlapX > 0 && gapY >= -0.01 && gapY <= 6) {
    const cx = Math.max(top.x, bottom.x) + overlapX / 2;
    return { x: cx - thickness / 2, y: top.y + top.h - 0.6, w: thickness, h: Math.max(0, gapY) + 1.2 };
  }
  return null;
}
