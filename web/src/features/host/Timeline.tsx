"use client";

import { useEffect, useMemo, useRef } from "react";
import { Icon, roleColor } from "@/components/ui";
import { cn } from "@/lib/ui";
import { formatTime } from "@/lib/client";
import type { ID } from "@/lib/domain/types";
import { useHost } from "./HostContext";
import type { FloorLayout } from "./floorLayout";
import { blockBox, buildTimelineBlocks, hourTicks, timelineRange, timelineWidth, xOf, type TimelineBlock } from "./timelineModel";

const PX_PER_MIN = 2.4;
const LABEL_W = 64;
const HEADER_H = 30;
const ROW_H = 48;
const BLOCK_H = 38;

export interface TimelineProps {
  layout: FloorLayout;
  selectedTableIds: ReadonlySet<ID>;
  highlightIds: ReadonlySet<ID>;
  onSelectBlock: (block: TimelineBlock, el: HTMLElement) => void;
  onSelectTable: (tableId: ID, el: HTMLElement) => void;
}

function blockClasses(b: TimelineBlock): string {
  if (b.kind === "hold") return "border border-solid bg-bg-elevated text-status-blocked-text";
  if (b.kind === "visit") {
    if (b.status === "finished") return "border border-solid border-separator bg-fill text-text-secondary";
    return b.status === "over_time"
      ? "border-2 border-solid bg-status-over-turn-bg text-status-over-turn-text"
      : "border border-solid bg-status-seated-bg text-status-seated-text";
  }
  return "border-[1.5px] border-dashed bg-bg-elevated-2 text-text-primary";
}

export function Timeline({ layout, selectedTableIds, highlightIds, onSelectBlock, onSelectTable }: TimelineProps) {
  const { snap, date, isToday, nowMs, tz, clockReady } = useHost();
  const scrollRef = useRef<HTMLDivElement>(null);

  const blocks = useMemo(() => buildTimelineBlocks(snap, date, nowMs), [snap, date, nowMs]);
  const range = useMemo(
    () =>
      timelineRange(
        snap.config.servicePeriods,
        date,
        tz,
        blocks.map((b) => ({ startMs: b.startMs, endMs: Math.max(b.endMs, b.overUntilMs ?? 0) })),
      ),
    [snap.config.servicePeriods, date, tz, blocks],
  );
  const width = timelineWidth(range, PX_PER_MIN);
  const ticks = hourTicks(range, tz);
  const rows = layout.order;
  const rowIndex = new Map(rows.map((id, i) => [id, i] as const));
  const tableName = (id: ID) => snap.config.tables.find((t) => t.id === id)?.name ?? "?";
  const showNow = isToday && clockReady && nowMs >= range.startMs && nowMs <= range.endMs;
  const nowX = showNow ? xOf(nowMs, range, PX_PER_MIN) : null;

  // Put "now" about a third in from the left when the view opens or the date changes (not on every poll).
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !clockReady) return;
    const key = `${date}`;
    if (scrolledFor.current === key) return;
    scrolledFor.current = key;
    const target = nowX !== null ? nowX - (el.clientWidth - LABEL_W) / 3 : 0;
    el.scrollLeft = Math.max(0, target);
  }, [date, nowX, clockReady]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[16px] bg-bg-elevated shadow-elev-1">
      {range.closed && (
        <p className="hairline-b px-4 py-2 text-footnote text-text-secondary">Closed on this day. Times show a typical evening.</p>
      )}
      <div
        ref={scrollRef}
        role="region"
        aria-label="Timeline. Scroll sideways for later times."
        tabIndex={0}
        className="relative min-h-0 flex-1 overflow-auto outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
      >
        <div className="relative" style={{ width: LABEL_W + width, height: HEADER_H + rows.length * ROW_H }}>
          {/* hour header */}
          <div className="material-bar hairline-b sticky top-0 z-20 flex" style={{ height: HEADER_H }}>
            <div className="sticky left-0 z-10 shrink-0 bg-bg-elevated" style={{ width: LABEL_W }} />
            <div className="relative" style={{ width }}>
              {ticks
                .filter((t) => nowX === null || Math.abs(xOf(t.ms, range, PX_PER_MIN) - nowX) > 34)
                .map((t) => (
                <span
                  key={t.ms}
                  // A tick at the very start would be half hidden under the sticky table column: left-align it instead.
                  className={cn(
                    "tabular absolute top-1.5 whitespace-nowrap text-caption font-semibold text-text-secondary",
                    xOf(t.ms, range, PX_PER_MIN) < 20 ? "pl-1" : "-translate-x-1/2",
                  )}
                  style={{ left: xOf(t.ms, range, PX_PER_MIN) }}
                >
                  {t.label}
                </span>
              ))}
              {nowX !== null && (
                <span
                  aria-hidden
                  className="tabular absolute top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-1.5 text-caption font-bold text-text-on-accent"
                  style={{ left: nowX }}
                >
                  {formatTime(nowMs, tz).replace(/ [AP]M$/, "")}
                </span>
              )}
            </div>
          </div>

          {/* rows: sticky table labels + grid */}
          {rows.map((id) => (
            <div key={id} className="flex hairline-b" style={{ height: ROW_H }}>
              <button
                type="button"
                onClick={(e) => onSelectTable(id, e.currentTarget)}
                aria-label={`Table ${tableName(id)} details`}
                className={cn(
                  "tabular sticky left-0 z-10 flex shrink-0 items-center bg-bg-elevated pl-3 text-subhead font-bold hairline-r",
                  "outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]",
                  selectedTableIds.has(id) ? "text-accent" : "text-text-primary",
                )}
                style={{ width: LABEL_W }}
              >
                {tableName(id)}
              </button>
              <div
                aria-hidden
                className="relative"
                style={{
                  width,
                  backgroundImage: `repeating-linear-gradient(90deg, var(--separator) 0 1px, transparent 1px ${15 * PX_PER_MIN}px)`,
                  backgroundPosition: `${xOf(ticks[0]?.ms ?? range.startMs, range, PX_PER_MIN) % (15 * PX_PER_MIN)}px 0`,
                  opacity: 0.55,
                }}
              />
            </div>
          ))}

          {/* hour lines */}
          {ticks.map((t) => (
            <span
              key={`l${t.ms}`}
              aria-hidden
              className="pointer-events-none absolute w-px bg-separator-strong"
              style={{ left: LABEL_W + xOf(t.ms, range, PX_PER_MIN), top: HEADER_H, bottom: 0 }}
            />
          ))}

          {/* blocks: one button each, in time order (tab order = time order) */}
          {blocks.map((b) => {
            const row = rowIndex.get(b.tableId);
            if (row === undefined) return null;
            const runsTo = Math.max(b.endMs, b.overUntilMs ?? 0);
            const box = blockBox(b.startMs, runsTo, range, PX_PER_MIN);
            const tailLeft = b.overUntilMs ? xOf(b.endMs, range, PX_PER_MIN) - box.left : null;
            const color = roleColor(b.role);
            const selected =
              (b.reservationId && highlightIds.has(b.reservationId)) || (b.visitId && highlightIds.has(b.visitId));
            return (
              <button
                key={b.key}
                type="button"
                aria-label={b.ariaLabel + (b.conflict ? ". The table may still be occupied." : "")}
                onClick={(e) => onSelectBlock(b, e.currentTarget)}
                className={cn(
                  // No overflow-hidden: the label is sticky so it stays readable when the block starts under the table column.
                  "absolute z-[5] flex items-center rounded-[8px] px-2 text-left text-footnote font-semibold",
                  "outline-offset-2 focus-visible:z-[15] focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
                  blockClasses(b),
                  selected && "outline-[3px] outline-solid outline-accent",
                )}
                style={{
                  left: LABEL_W + box.left,
                  width: box.width,
                  top: HEADER_H + row * ROW_H + (ROW_H - BLOCK_H) / 2,
                  height: BLOCK_H,
                  borderColor: b.kind === "visit" && b.status === "finished" ? undefined : color,
                  backgroundImage:
                    b.kind === "hold"
                      ? `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} 30%, transparent) 0 1.5px, transparent 1.5px 8px)`
                      : undefined,
                }}
              >
                {tailLeft !== null && (
                  <span
                    aria-hidden
                    className="absolute inset-y-0 right-0 rounded-r-[7px] bg-status-over-turn-bg"
                    style={{
                      left: Math.max(0, tailLeft),
                      backgroundImage: `repeating-linear-gradient(135deg, color-mix(in srgb, ${roleColor("status-over-turn")} 30%, transparent) 0 1.5px, transparent 1.5px 7px)`,
                    }}
                  />
                )}
                <span className="sticky flex min-w-0 max-w-full items-center gap-1" style={{ left: LABEL_W + 8 }}>
                  {b.conflict && <Icon name="alert" size={14} strokeWidth={2.2} className="relative shrink-0 text-status-over-turn-text" />}
                  {b.status === "late" && <Icon name="hourglass" size={14} strokeWidth={2.2} className="relative shrink-0 text-alert-late-text" />}
                  <span className="tabular relative truncate">{b.label}</span>
                </span>
              </button>
            );
          })}

          {nowX !== null && (
            <div
              aria-hidden
              // Under the blocks (z-5, opaque fills): the now-line never crosses a block's label.
              className="pointer-events-none absolute z-[4] w-0.5 bg-accent"
              style={{ left: LABEL_W + nowX - 1, top: HEADER_H, bottom: 0 }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
