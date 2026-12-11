"use client";

import { memo, type CSSProperties } from "react";
import { FloorCanvas, rectToPercent } from "@/components/floor";
import { Icon, roleColor, type IconName } from "@/components/ui";
import { cn } from "@/lib/ui";
import type { ID, Table } from "@/lib/domain/types";
import { tableStateFor } from "@/lib/client";
import { useHost } from "./HostContext";
import { comboLink, type FloorLayout } from "./floorLayout";
import { seatsText, tileModel, type TileFlag, type TileModel } from "./tileModel";

export interface FloorSeatDecor {
  /** Table id -> rank badge (1..3) shown on the first table of each top candidate. */
  badges: ReadonlyMap<ID, number>;
  /** Every table of the top candidates (accent ring). */
  ringed: ReadonlySet<ID>;
  /** Tables of the current pick (accent ring + stronger). */
  picked: ReadonlySet<ID>;
}

export interface FloorViewProps {
  layout: FloorLayout;
  selectedTableIds: ReadonlySet<ID>;
  seat: FloorSeatDecor | null;
  onTableClick: (tableId: ID, el: HTMLElement) => void;
  /** Fill the parent box (both width and height) instead of keeping the 5:3 aspect ratio. */
  fill?: boolean;
}

const FLAG_ICON: Record<TileFlag, { icon: IconName; cls: string; label: string }> = {
  late: { icon: "hourglass", cls: "bg-alert-late-bg text-alert-late-text", label: "Late" },
  allergy: { icon: "leaf", cls: "bg-alert-allergy-bg text-alert-allergy-text", label: "Allergy" },
  vip: { icon: "star", cls: "bg-alert-vip-bg text-alert-vip-text", label: "VIP" },
};

/** Border style / weight / fill per look (status carried by border, fill, glyph and words; colour is the 5th channel). */
function tileSurface(m: TileModel): { className: string; style: CSSProperties } {
  const color = roleColor(m.role);
  switch (m.look) {
    case "open":
      return { className: "border-2 border-solid bg-transparent", style: { borderColor: color } };
    case "reserved_soon":
    case "booked":
      return { className: "border-2 border-dashed bg-bg-elevated", style: { borderColor: color } };
    case "seated":
      return { className: "border-2 border-solid bg-status-seated-bg", style: { borderColor: color } };
    case "over_time":
      return { className: "border-[3px] border-solid bg-status-over-turn-bg", style: { borderColor: color } };
    case "held":
    case "inactive":
      return {
        className: "border-2 border-solid",
        style: {
          borderColor: color,
          backgroundImage: `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} 34%, transparent) 0 1.5px, transparent 1.5px 9px)`,
        },
      };
    default:
      return { className: "border-2 border-dashed bg-transparent border-separator-strong", style: {} };
  }
}

const TEXT_ROLE: Record<string, string> = {
  "status-available": "text-status-available-text",
  "status-reserved-soon": "text-status-reserved-soon-text",
  "status-seated": "text-status-seated-text",
  "status-over-turn": "text-status-over-turn-text",
  "status-blocked": "text-status-blocked-text",
  neutral: "text-text-secondary",
};

interface TileProps {
  table: Table;
  model: TileModel;
  round: boolean;
  selected: boolean;
  rank: number | null;
  ringed: boolean;
  picked: boolean;
  dim: boolean;
  seatMode: boolean;
  onClick: (tableId: ID, el: HTMLElement) => void;
}

const TableTile = memo(function TableTile({ table, model, round, selected, rank, ringed, picked, dim, seatMode, onClick }: TileProps) {
  const surface = tileSurface(model);
  const statusColor = TEXT_ROLE[model.role] ?? "text-text-secondary";
  const aria =
    (seatMode && rank ? `Suggestion ${rank}. ` : "") +
    (seatMode && picked ? "Picked. " : "") +
    model.ariaLabel;
  return (
    <button
      type="button"
      data-table={table.name}
      data-status={model.look}
      aria-label={aria}
      aria-pressed={seatMode ? picked : undefined}
      aria-current={!seatMode && selected ? "true" : undefined}
      onClick={(e) => onClick(table.id, e.currentTarget)}
      className={cn(
        "group absolute inset-0 flex flex-col overflow-visible text-left text-text-primary",
        "transition-[opacity,outline-color,box-shadow] duration-[var(--duration-fast)] ease-standard",
        "outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
        round ? "items-center justify-center rounded-full px-5 text-center" : "rounded-[12px] px-2.5 py-2 xl:px-3",
        surface.className,
        (selected || picked) && "outline-[3px] outline-solid outline-accent",
        ringed && !picked && "outline-2 outline-dashed outline-accent",
        picked && seatMode && "shadow-[0_0_0_7px_var(--accent-tint)]",
        dim && "opacity-40 hover:opacity-70",
        !seatMode && "hover:brightness-[1.06] active:scale-[0.99]",
      )}
      style={surface.style}
    >
      {rank ? (
        <span
          aria-hidden
          className="tabular absolute -left-2.5 -top-2.5 z-10 flex size-6 items-center justify-center rounded-full bg-accent text-caption font-bold text-text-on-accent shadow-elev-1"
        >
          {rank}
        </span>
      ) : null}
      <span className={cn("flex w-full min-w-0 items-start gap-1", round ? "justify-center" : "justify-between")}>
        <span className="tabular shrink-0 whitespace-nowrap text-headline font-bold leading-tight xl:text-title-3">{table.name}</span>
        {!round && (
          <span className="flex min-w-0 shrink items-center justify-end gap-1 overflow-hidden">
            {model.flags.slice(0, 2).map((f) => (
              <span key={f} className={cn("flex size-5 items-center justify-center rounded-[6px]", FLAG_ICON[f].cls)}>
                <Icon name={FLAG_ICON[f].icon} size={13} strokeWidth={2} />
              </span>
            ))}
            <span className="tabular truncate text-caption font-semibold text-text-secondary">{seatsText(table)}</span>
          </span>
        )}
      </span>
      {!round && <span className="min-h-0 flex-1" />}
      <span className={cn("tabular flex min-w-0 max-w-full items-center gap-1 text-subhead font-semibold leading-tight", statusColor)}>
        <Icon name={model.icon} size={14} strokeWidth={2.2} className="shrink-0" />
        <span className="truncate">{round ? model.statusText.replace(/ (left|over)$/, "") : model.statusText}</span>
      </span>
      {/* Key fact first; the detail after "·" drops out whole (wraps into the hidden second line) before anything truncates. */}
      <span
        className={cn(
          "flex h-[1lh] max-w-full flex-wrap overflow-hidden text-footnote leading-tight",
          round && "justify-center",
          model.subLate ? "text-alert-late-text" : "text-text-secondary",
        )}
      >
        {model.sub.split(" · ").map((part, i) => (
          <span key={i} className={cn("whitespace-nowrap", i === 0 && "min-w-0 max-w-full truncate")}>
            {i > 0 ? `\u00a0· ${part}` : part}
          </span>
        ))}
      </span>
      {model.progress !== null && !round && (
        <span aria-hidden className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-fill">
          <span
            className="block h-full rounded-full"
            style={{ width: `${Math.round(model.progress * 100)}%`, background: roleColor(model.role) }}
          />
        </span>
      )}
    </button>
  );
});

export function FloorView({ layout, selectedTableIds, seat, onTableClick, fill = false }: FloorViewProps) {
  const { snap, date, isToday, nowMs } = useHost();
  const tables = layout.order
    .map((id) => snap.config.tables.find((t) => t.id === id))
    .filter((t): t is Table => !!t)
    .map((t) => ({ ...t, ...layout.rects.get(t.id)! }));

  const models = new Map(tables.map((t) => [t.id, tileModel(snap, t, tableStateFor(snap, t.id), { date, isToday, nowMs })]));

  // Combination links for parties occupying several tables (today only).
  const links: { key: string; rect: ReturnType<typeof comboLink> }[] = [];
  if (isToday) {
    for (const v of snap.visits) {
      if (v.status !== "seated" || v.tableIds.length < 2) continue;
      for (let i = 1; i < v.tableIds.length; i++) {
        const a = layout.rects.get(v.tableIds[i - 1]);
        const b = layout.rects.get(v.tableIds[i]);
        if (a && b) links.push({ key: `${v.id}:${i}`, rect: comboLink(a, b) });
      }
    }
  }
  // Seat-mode: the picked combination is drawn joined too.
  if (seat && seat.picked.size > 1) {
    const ids = [...seat.picked];
    for (let i = 1; i < ids.length; i++) {
      const a = layout.rects.get(ids[i - 1]);
      const b = layout.rects.get(ids[i]);
      if (a && b) links.push({ key: `pick:${i}`, rect: comboLink(a, b) });
    }
  }

  return (
    <FloorCanvas
      tables={tables}
      aria-label={isToday ? "Floor plan" : "Floor plan for the viewed day"}
      style={fill ? { aspectRatio: "auto", height: "100%" } : undefined}
      renderTable={(t) => {
        const m = models.get(t.id)!;
        const rank = seat?.badges.get(t.id) ?? null;
        const ringed = !!seat?.ringed.has(t.id);
        const picked = !!seat?.picked.has(t.id);
        return (
          <TableTile
            table={t}
            model={m}
            round={t.shape === "round"}
            selected={!seat && selectedTableIds.has(t.id)}
            rank={rank}
            ringed={ringed}
            picked={picked}
            dim={!!seat && !ringed && !picked}
            seatMode={!!seat}
            onClick={onTableClick}
          />
        );
      }}
    >
      {layout.areas.map((a) => (
        <div
          key={a.areaId}
          aria-hidden
          className="pointer-events-none absolute rounded-[14px] border border-dashed border-separator"
          style={rectToPercent(a.rect)}
        >
          <span className="absolute left-2.5 top-1 max-w-[calc(100%-20px)] truncate text-caption font-semibold leading-none text-text-secondary">
            {a.name}
          </span>
        </div>
      ))}
      {links.map((l) =>
        l.rect ? (
          <span key={l.key} aria-hidden className="pointer-events-none absolute rounded-full bg-accent" style={rectToPercent(l.rect)} />
        ) : null,
      )}
    </FloorCanvas>
  );
}
