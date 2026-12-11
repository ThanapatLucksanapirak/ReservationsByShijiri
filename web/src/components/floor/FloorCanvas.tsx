import type { CSSProperties, ReactNode, Ref } from "react";
import { cn } from "@/lib/ui/cn";
import { FLOOR_GRID, rectToPercent, type FloorRect } from "./geometry";

export interface FloorCanvasProps<T extends FloorRect & { id: string }> {
  /** Anything with id + x / y / w / h in grid units (a domain Table or an admin draft). */
  tables: readonly T[];
  /**
   * Render ONE table. The result is placed in a box positioned and sized from the
   * table's rect, so return an element with `className="absolute inset-0"` or
   * `h-full w-full` (normally a <button>). Tab order follows the `tables` order.
   */
  renderTable: (table: T) => ReactNode;
  /** Extra layers drawn in the same coordinate space (combo links, now-line, drag ghost). */
  children?: ReactNode;
  /** Accessible name of the group, e.g. "Floor plan, Dining room". */
  "aria-label": string;
  className?: string;
  style?: CSSProperties;
  /** The positioned element (use with pointToGrid for dragging). */
  canvasRef?: Ref<HTMLDivElement>;
}

/**
 * Shared floor-plan surface: a 100 x 60 aspect-ratio box that scales with its
 * container width; tables are absolutely positioned by percentage, so there is
 * no measuring and no layout jump. Purely presentational: the host floor
 * (features/host) and the admin layout editor (features/admin) each render
 * their own table tile through `renderTable`.
 */
export function FloorCanvas<T extends FloorRect & { id: string }>({
  tables,
  renderTable,
  children,
  className,
  style,
  canvasRef,
  "aria-label": ariaLabel,
}: FloorCanvasProps<T>) {
  return (
    <div
      ref={canvasRef}
      role="group"
      aria-label={ariaLabel}
      data-floor-canvas=""
      className={cn("relative w-full select-none", className)}
      style={{ aspectRatio: `${FLOOR_GRID.w} / ${FLOOR_GRID.h}`, ...style }}
    >
      {tables.map((table) => (
        <div key={table.id} data-table-id={table.id} className="absolute" style={rectToPercent(table)}>
          {renderTable(table)}
        </div>
      ))}
      {children}
    </div>
  );
}
