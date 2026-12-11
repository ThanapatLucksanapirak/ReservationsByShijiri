"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  Badge,
  Banner,
  Button,
  Field,
  Icon,
  IconButton,
  SegmentedControl,
  Select,
  Stepper,
  Switch,
  TextField,
} from "@/components/ui";
import { FLOOR_GRID, FloorCanvas, clampRect, pointToGrid, rectToPercent, type FloorRect } from "@/components/floor";
import { formatTime } from "@/lib/domain/time";
import type { Area, ID, StaffSnapshot, Table, TableCombination } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { Group, GroupError, NumberInput, SectionFrame } from "../parts";
import {
  TABLE_PRESETS,
  comboName,
  fieldId,
  findFreeSpot,
  floorTotals,
  moveItem,
  newTempId,
  nextTableName,
  nudgeRect,
  overlappingPairs,
  sameTableSet,
  selectFloor,
  suggestComboSeats,
  type FloorDraft,
  type TablePreset,
} from "../model";
import { useConfigSection, type BlockedItem } from "../useConfigSection";

const SHAPES: { value: Table["shape"]; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "rect", label: "Long" },
  { value: "round", label: "Round" },
];

const seatsText = (t: Pick<Table, "minSeats" | "maxSeats">) =>
  t.minSeats === t.maxSeats ? `${t.maxSeats}` : `${t.minSeats}–${t.maxSeats}`;

interface DragState {
  id: ID;
  mode: "move" | "resize";
  start: { x: number; y: number };
  rect: FloorRect;
  moved: boolean;
}

/** Upcoming reservations per table (from the live snapshot) for a delete warning. */
function upcomingByTable(snap: StaffSnapshot | undefined): Map<ID, { code: string; startsAt: string }[]> {
  const out = new Map<ID, { code: string; startsAt: string }[]>();
  if (!snap) return out;
  const now = Date.parse(snap.clock.now);
  const byId = new Map(snap.reservations.map((r) => [r.id, r]));
  for (const lock of snap.reservationTables) {
    if (Date.parse(lock.endsAt) <= now) continue;
    const r = byId.get(lock.reservationId);
    if (!r) continue;
    const list = out.get(lock.tableId) ?? [];
    if (!list.some((x) => x.code === r.code)) list.push({ code: r.code, startsAt: r.startsAt });
    out.set(lock.tableId, list);
  }
  return out;
}

function areaBoxes(draft: FloorDraft): { area: Area; rect: FloorRect }[] {
  return draft.areas
    .map((area) => {
      const ts = draft.tables.filter((t) => t.areaId === area.id);
      if (ts.length === 0) return null;
      const minX = Math.min(...ts.map((t) => t.x));
      const minY = Math.min(...ts.map((t) => t.y));
      const maxX = Math.max(...ts.map((t) => t.x + t.w));
      const maxY = Math.max(...ts.map((t) => t.y + t.h));
      const x = Math.max(0, minX - 1.2);
      const y = Math.max(0, minY - 4.5);
      return { area, rect: { x, y, w: Math.min(FLOOR_GRID.w - x, maxX - x + 1.2), h: Math.min(FLOOR_GRID.h - y, maxY - y + 1.2) } };
    })
    .filter((b): b is { area: Area; rect: FloorRect } => b !== null);
}

export function FloorSection({ locationId }: { locationId: ID }) {
  const s = useConfigSection(locationId, "floor", selectFloor, { ordered: true });
  const { draft, setDraft, errors, config, snapshot, conflict, base } = s;
  const [selectedId, setSelectedId] = useState<ID | null>(null);
  const [combineMode, setCombineMode] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);
  const [highlightCombo, setHighlightCombo] = useState<ID | null>(null);
  const [announce, setAnnounce] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClick = useRef(false);
  const hintId = useId();
  const selectedRef = useRef<HTMLDivElement>(null);
  const conflictRef = useRef<HTMLDivElement>(null);
  // Bring a save conflict into view (it is announced by the banner's role="alert").
  useEffect(() => {
    if (conflict?.length) conflictRef.current?.focus({ preventScroll: false });
  }, [conflict]);

  const upcoming = useMemo(() => upcomingByTable(snapshot), [snapshot]);
  const tz = config?.location.timeZone ?? "America/New_York";

  const updateTable = useCallback(
    (id: ID, patch: Partial<Table>) => setDraft((d) => ({ ...d, tables: d.tables.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
    [setDraft],
  );
  const updateCombo = useCallback(
    (id: ID, patch: Partial<TableCombination>) =>
      setDraft((d) => ({ ...d, combinations: d.combinations.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    [setDraft],
  );

  const tableIndex = useMemo(() => new Map((draft?.tables ?? []).map((t, i) => [t.id, i])), [draft]);
  const tableById = useMemo(() => new Map((draft?.tables ?? []).map((t) => [t.id, t])), [draft]);
  const overlaps = useMemo(() => (draft ? overlappingPairs(draft.tables.filter((t) => t.active)) : []), [draft]);
  const overlapIds = useMemo(() => new Set(overlaps.flatMap(([a, b]) => [a.id, b.id])), [overlaps]);
  const totals = draft ? floorTotals(draft) : null;
  const selected = selectedId ? tableById.get(selectedId) ?? null : null;
  const highlighted = useMemo(() => {
    const c = draft?.combinations.find((x) => x.id === highlightCombo);
    return new Set(c?.tableIds ?? []);
  }, [draft, highlightCombo]);

  const pickedTables = picked.map((id) => tableById.get(id)).filter((t): t is Table => !!t);
  const suggestion = suggestComboSeats(pickedTables);
  const duplicateCombo = draft?.combinations.find((c) => sameTableSet(c.tableIds, picked));

  function select(id: ID) {
    setSelectedId(id);
  }

  function addTable(preset: TablePreset) {
    if (!draft) return;
    const p = TABLE_PRESETS[preset];
    const areaId = (selected && selected.areaId) || draft.areas[0]?.id;
    if (!areaId) {
      setNote("Add an area first, then add tables to it.");
      return;
    }
    const spot = findFreeSpot(draft.tables, p.w, p.h);
    const id = newTempId("tbl");
    const name = nextTableName(draft.tables);
    const priority = Math.max(0, ...draft.tables.map((t) => (Number.isFinite(t.priority) ? t.priority : 0))) + 1;
    setDraft((d) => ({
      ...d,
      tables: [
        ...d.tables,
        {
          id,
          locationId,
          areaId,
          name,
          minSeats: p.minSeats,
          maxSeats: p.maxSeats,
          combinable: true,
          onlineBookable: true,
          active: true,
          priority,
          shape: p.shape,
          ...spot,
        },
      ],
    }));
    setSelectedId(id);
    setAnnounce(`${name} added at ${spot.x}, ${spot.y}. Drag it, or use the arrow keys when it is focused.`);
  }

  function deleteTable(t: Table) {
    const combos = draft?.combinations.filter((c) => c.tableIds.includes(t.id)) ?? [];
    setDraft((d) => ({
      ...d,
      tables: d.tables.filter((x) => x.id !== t.id),
      combinations: d.combinations.filter((c) => !c.tableIds.includes(t.id)),
    }));
    setSelectedId(null);
    setNote(
      `${t.name} removed${combos.length ? ` with ${combos.length === 1 ? "its combination" : `${combos.length} combinations`} (${combos.map((c) => c.name).join(", ")})` : ""}. Save to apply, or Discard to undo.`,
    );
  }

  function restoreBlocked(items: BlockedItem[]) {
    if (!base) return;
    setDraft((d) => {
      let tables = d.tables;
      let combinations = d.combinations;
      for (const b of items) {
        if (b.type === "table") {
          const orig = base.tables.find((t) => t.id === b.id);
          if (!orig) continue;
          tables = tables.some((t) => t.id === b.id) ? tables.map((t) => (t.id === b.id ? { ...t, active: true } : t)) : [...tables, orig];
        } else {
          const orig = base.combinations.find((c) => c.id === b.id);
          if (!orig) continue;
          combinations = combinations.some((c) => c.id === b.id)
            ? combinations.map((c) => (c.id === b.id ? { ...c, active: true } : c))
            : [...combinations, orig];
        }
      }
      // Bring back combinations of restored tables too, if they were removed with them.
      for (const c of base.combinations) {
        if (!combinations.some((x) => x.id === c.id) && items.some((b) => b.type === "table" && c.tableIds.includes(b.id))) {
          combinations = [...combinations, c];
        }
      }
      // Put restored rows back where they were so the draft matches the saved order again.
      const order = (ids: ID[]) => (x: { id: ID }) => {
        const i = ids.indexOf(x.id);
        return i === -1 ? Number.MAX_SAFE_INTEGER : i;
      };
      const tOrder = order(base.tables.map((t) => t.id));
      const cOrder = order(base.combinations.map((c) => c.id));
      tables = [...tables].sort((a, b) => tOrder(a) - tOrder(b));
      combinations = [...combinations].sort((a, b) => cOrder(a) - cOrder(b));
      return { ...d, tables, combinations };
    });
    s.clearConflict();
  }

  // ------------------------------------------------------------ pointer drag
  function onPointerDown(e: PointerEvent<HTMLElement>, t: Table, mode: DragState["mode"]) {
    if (combineMode || e.button !== 0 || !canvasRef.current) return;
    const box = canvasRef.current.getBoundingClientRect();
    dragRef.current = { id: t.id, mode, start: pointToGrid(e.clientX, e.clientY, box), rect: { x: t.x, y: t.y, w: t.w, h: t.h }, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (mode === "resize") e.stopPropagation();
  }
  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const d = dragRef.current;
    if (!d || !canvasRef.current) return;
    const box = canvasRef.current.getBoundingClientRect();
    const p = pointToGrid(e.clientX, e.clientY, box);
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (!d.moved && Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) return;
    d.moved = true;
    const r =
      d.mode === "move"
        ? clampRect({ ...d.rect, x: d.rect.x + dx, y: d.rect.y + dy })
        : clampRect({ ...d.rect, w: Math.max(4, Math.min(FLOOR_GRID.w - d.rect.x, d.rect.w + dx)), h: Math.max(4, Math.min(FLOOR_GRID.h - d.rect.y, d.rect.h + dy)) });
    updateTable(d.id, r);
  }
  function onPointerUp() {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d?.moved) return;
    suppressClick.current = true;
    setSelectedId(d.id);
    const t = tableById.get(d.id);
    if (t) setAnnounce(d.mode === "move" ? `${t.name} moved to ${t.x}, ${t.y}.` : `${t.name} resized to ${t.w} by ${t.h}.`);
  }

  function onTileClick(t: Table) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (combineMode) {
      if (!t.combinable || !t.active) {
        setAnnounce(`${t.name} can't be combined. Turn on "Can combine" in its settings first.`);
        return;
      }
      setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : p.length >= 3 ? p : [...p, t.id]));
      return;
    }
    select(t.id);
  }

  function onTileKey(e: KeyboardEvent<HTMLButtonElement>, t: Table) {
    const step = e.shiftKey ? 5 : 1;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = delta[e.key];
    if (!move || combineMode) return;
    e.preventDefault();
    const r = nudgeRect(t, move[0], move[1]);
    updateTable(t.id, r);
    setSelectedId(t.id);
    setAnnounce(`${t.name} at ${r.x}, ${r.y}.`);
  }

  function createCombination() {
    if (pickedTables.length < 2 || duplicateCombo) return;
    const priority = Math.max(0, ...(draft?.combinations ?? []).map((c) => (Number.isFinite(c.priority) ? c.priority : 0))) + 1;
    const combo: TableCombination = {
      id: newTempId("combo"),
      locationId,
      name: comboName(pickedTables),
      tableIds: pickedTables.map((t) => t.id),
      ...suggestion,
      onlineBookable: true,
      priority,
      active: true,
    };
    setDraft((d) => ({ ...d, combinations: [...d.combinations, combo] }));
    setAnnounce(`Combination ${combo.name} added, seats ${combo.minSeats} to ${combo.maxSeats}.`);
    setPicked([]);
    setCombineMode(false);
  }

  const areaOptions = (draft?.areas ?? []).map((a) => ({ value: a.id, label: a.name || "Untitled area" }));

  return (
    <SectionFrame locationId={locationId} slug="floor" width="full" state={s} loading={!draft || !config} loadError={s.loadError}>
      {draft && config && totals && (
        <div className="@container flex max-w-[1240px] flex-col gap-6">
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
          <p id={hintId} className="sr-only">
            Arrow keys move the table one unit, Shift plus arrow moves five. Enter selects it.
          </p>

          {conflict && conflict.length > 0 && (
            <div ref={conflictRef} tabIndex={-1} className="scroll-mt-24 rounded-md outline-none">
            <Banner
              tone="error"
              title="Not saved: some tables still have bookings"
              action={
                <Button variant="gray" size="sm" onClick={() => restoreBlocked(conflict)}>
                  Keep {conflict.length === 1 ? conflict[0].name : "them"}
                </Button>
              }
              onDismiss={s.clearConflict}
            >
              <ul className="mt-1 flex flex-col gap-1">
                {conflict.map((b) => (
                  <li key={b.id} data-testid="conflict-item">
                    <b>{b.name}</b> {b.reason}
                    {b.reservations.length > 0 && (
                      <span className="tabular">
                        {" "}
                        ({b.reservations.map((r) => `${r.code} at ${formatTime(r.startsAt, tz)}`).join(", ")})
                      </span>
                    )}
                    . Move {b.reservations.length === 1 ? "it" : "them"} to another table on the host floor first, then delete {b.name}.
                  </li>
                ))}
              </ul>
            </Banner>
            </div>
          )}
          {note && (
            <Banner tone="info" onDismiss={() => setNote(null)}>
              {note}
            </Banner>
          )}

          {/* ---------------- canvas + inspector ---------------- */}
          <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_288px] @6xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Floor tools">
                <span className="mr-1 text-subhead font-semibold text-text-secondary">Add table</span>
                {(Object.keys(TABLE_PRESETS) as TablePreset[]).map((p) => (
                  <Button key={p} variant="gray" size="sm" leading={<Icon name="plus" size={16} />} onClick={() => addTable(p)} disabled={combineMode}>
                    {TABLE_PRESETS[p].label}
                  </Button>
                ))}
                <span className="mx-1 h-6 w-px bg-separator" aria-hidden="true" />
                <Button
                  variant={combineMode ? "filled" : "tinted"}
                  size="sm"
                  aria-pressed={combineMode}
                  onClick={() => {
                    setCombineMode((m) => !m);
                    setPicked([]);
                  }}
                >
                  {combineMode ? "Done combining" : "Combine tables"}
                </Button>
              </div>

              {combineMode && (
                <div role="status" className="flex flex-wrap items-center gap-3 rounded-md bg-accent-tint px-4 py-2.5">
                  <p className="min-w-0 flex-1 text-subhead text-text-primary">
                    {pickedTables.length === 0
                      ? "Pick 2 or 3 tables that can be combined."
                      : `${comboName(pickedTables)}${pickedTables.length >= 2 ? ` · seats ${suggestion.minSeats}–${suggestion.maxSeats}` : " · pick one or two more"}`}
                    {duplicateCombo && pickedTables.length >= 2 && <span className="block text-footnote text-warning-text">{duplicateCombo.name} already exists.</span>}
                  </p>
                  <Button size="sm" onClick={createCombination} disabled={pickedTables.length < 2 || !!duplicateCombo}>
                    Create combination
                  </Button>
                </div>
              )}

              <div className="rounded-lg bg-bg-elevated p-2 shadow-elev-1 ring-1 ring-separator">
                <FloorCanvas
                  tables={draft.tables}
                  canvasRef={canvasRef}
                  aria-label={`Floor plan editor, ${totals.tables} tables`}
                  className="rounded-[10px] bg-bg-grouped [background-image:radial-gradient(circle,var(--separator-strong)_1px,transparent_1.2px)] [background-size:5%_8.333%]"
                  renderTable={(t) => {
                    const isSel = t.id === selectedId && !combineMode;
                    const isPicked = picked.includes(t.id);
                    const overlap = overlapIds.has(t.id);
                    const canPick = t.combinable && t.active;
                    const area = draft.areas.find((a) => a.id === t.areaId)?.name ?? "No area";
                    return (
                      <>
                        <button
                          type="button"
                          data-table={t.name}
                          aria-label={`${t.name}, ${seatsText(t)} seats, ${area}${t.active ? "" : ", inactive"}${overlap ? ", overlaps another table" : ""}. Position ${t.x}, ${t.y}, size ${t.w} by ${t.h}.`}
                          aria-describedby={combineMode ? undefined : hintId}
                          aria-pressed={combineMode ? isPicked : undefined}
                          aria-current={isSel ? "true" : undefined}
                          aria-disabled={combineMode && !canPick ? true : undefined}
                          onPointerDown={(e) => onPointerDown(e, t, "move")}
                          onPointerMove={onPointerMove}
                          onPointerUp={onPointerUp}
                          onPointerCancel={onPointerUp}
                          onClick={() => onTileClick(t)}
                          onKeyDown={(e) => onTileKey(e, t)}
                          style={{ touchAction: "none" }}
                          className={cn(
                            "absolute inset-0 z-10 flex flex-col items-center justify-center gap-0 overflow-hidden border text-center",
                            "outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
                            t.shape === "round" ? "rounded-full" : "rounded-[8px]",
                            t.active ? "border-separator-strong bg-bg-elevated text-text-primary shadow-elev-1" : "border-dashed border-separator-strong bg-fill text-text-secondary",
                            !combineMode && "cursor-grab active:cursor-grabbing",
                            isSel && "outline-[3px] outline-solid outline-accent",
                            isPicked && "bg-accent-tint outline-[3px] outline-solid outline-accent",
                            highlighted.has(t.id) && "outline-2 outline-dashed outline-accent",
                            overlap && !isSel && "border-2 border-warning",
                            combineMode && !canPick && "opacity-40",
                          )}
                        >
                          <span className="tabular truncate px-0.5 text-footnote font-bold leading-tight @3xl:text-subhead">{t.name}</span>
                          <span className="tabular truncate px-0.5 text-[11px] leading-tight text-text-secondary">{seatsText(t)}</span>
                        </button>
                        {isSel && (
                          <span
                            aria-hidden="true"
                            title="Drag to resize"
                            onPointerDown={(e) => onPointerDown(e, t, "resize")}
                            onPointerMove={onPointerMove}
                            onPointerUp={onPointerUp}
                            onPointerCancel={onPointerUp}
                            style={{ touchAction: "none" }}
                            className="absolute -bottom-2 -right-2 z-20 size-4 cursor-nwse-resize rounded-full border-2 border-bg-elevated bg-accent shadow-elev-1 after:absolute after:-inset-2 after:content-['']"
                          />
                        )}
                      </>
                    );
                  }}
                >
                  {areaBoxes(draft).map(({ area, rect }) => (
                    <div key={area.id} aria-hidden="true" className="pointer-events-none absolute rounded-[12px] border border-dashed border-separator-strong" style={rectToPercent(rect)}>
                      <span className="absolute left-2 top-0.5 truncate text-caption font-semibold text-text-secondary">{area.name}</span>
                    </div>
                  ))}
                </FloorCanvas>
              </div>
              <p className="tabular flex flex-wrap gap-x-3 px-1 text-subhead text-text-secondary" data-testid="floor-totals">
                <span className="font-semibold text-text-primary">Seats: {totals.seats}</span>
                <span>{totals.tables} tables</span>
                <span>{totals.combinations} combinations</span>
              </p>
              <p className="px-1 text-footnote text-text-secondary">
                Drag a table to move it; drag the blue dot to resize. With a keyboard, Tab to a table and use the arrow keys (Shift moves 5).
                Hosts see this exact layout.
              </p>
              {overlaps.length > 0 && (
                <Banner tone="warning" title="Tables overlap">
                  {overlaps.map(([a, b]) => `${a.name} and ${b.name}`).join("; ")}. Move them apart so hosts can tell them apart.
                </Banner>
              )}
            </div>

            {/* ---------------- inspector ---------------- */}
            <aside ref={selectedRef} aria-label="Selected table" className="flex flex-col gap-3 @3xl:sticky @3xl:top-4 @3xl:self-start">
              {selected ? (
                <TableInspector
                  key={selected.id}
                  table={selected}
                  index={tableIndex.get(selected.id) ?? 0}
                  areaOptions={areaOptions}
                  errors={errors}
                  upcoming={upcoming.get(selected.id) ?? []}
                  tz={tz}
                  onChange={(patch) => updateTable(selected.id, patch)}
                  onDelete={() => deleteTable(selected)}
                  onClose={() => setSelectedId(null)}
                />
              ) : (
                <div className="rounded-md bg-[var(--group-bg)] p-5 text-center shadow-[var(--group-shadow)]">
                  <Icon name="table" size={28} className="mx-auto text-text-tertiary" />
                  <p className="mt-2 text-headline text-text-primary">Select a table</p>
                  <p className="mt-1 text-subhead text-text-secondary">Click a table on the floor or in the list to edit its seats, area and position.</p>
                </div>
              )}
            </aside>
          </div>

          {/* ---------------- lists ----------------
              Same reading width as the other settings sections (760px), so
              the grouped lists sit inset instead of running edge to edge. */}
          <div className="flex w-full max-w-[760px] flex-col gap-6">
            <div className="flex min-w-0 flex-col gap-6">
              <Group
                header={`Tables (${draft.tables.length})`}
                footer="Inactive tables stay on the plan but can't be booked."
              >
                {draft.tables.map((t, i) => {
                  const err = Object.keys(errors).some((k) => k.startsWith(`tables[${i}]`));
                  const area = draft.areas.find((a) => a.id === t.areaId)?.name ?? "No area";
                  return (
                    <li key={t.id} className="relative before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator first:before:hidden">
                      <button
                        type="button"
                        onClick={() => (combineMode ? onTileClick(t) : select(t.id))}
                        aria-pressed={combineMode ? picked.includes(t.id) : t.id === selectedId}
                        className={cn(
                          "flex min-h-[var(--row-min)] w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--group-hover)] focus-visible:-outline-offset-2",
                          (t.id === selectedId || picked.includes(t.id)) && "bg-accent-tint",
                        )}
                      >
                        <span className="tabular w-12 shrink-0 text-headline text-text-primary">{t.name}</span>
                        <span className="min-w-0 flex-1 text-subhead text-text-secondary">
                          <span className="tabular">{seatsText(t)} seats</span> · {area}
                          {!t.onlineBookable && " · Phone only"}
                          {!t.combinable && " · Not combinable"}
                        </span>
                        {!t.active && <Badge>Inactive</Badge>}
                        {err && <Badge tone="red">Fix</Badge>}
                        {overlapIds.has(t.id) && <Badge tone="orange">Overlaps</Badge>}
                      </button>
                    </li>
                  );
                })}
              </Group>

              <Group
                header="Areas"
                footer="Areas group tables on the host floor (for example Dining room, Bar, Patio). Delete an area once it has no tables."
                headerAction={
                  <Button
                    variant="plain"
                    size="sm"
                    leading={<Icon name="plus" size={16} />}
                    onClick={() =>
                      setDraft((d) => ({ ...d, areas: [...d.areas, { id: newTempId("area"), locationId, name: `Area ${d.areas.length + 1}`, sortOrder: d.areas.length + 1 }] }))
                    }
                  >
                    Add area
                  </Button>
                }
              >
                {draft.areas.map((a, i) => {
                  const count = draft.tables.filter((t) => t.areaId === a.id).length;
                  const key = `areas[${i}].name`;
                  return (
                    <li key={a.id} className="relative flex items-start gap-2 px-4 py-2 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator first:before:hidden">
                      <TextField
                        id={fieldId(key)}
                        label={`Area ${i + 1} name`}
                        hideLabel
                        value={a.name}
                        error={errors[key]}
                        onChange={(e) => setDraft((d) => ({ ...d, areas: d.areas.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)) }))}
                        fieldClassName="min-w-0 flex-1"
                      />
                      <span className="tabular flex min-h-11 w-16 shrink-0 items-center text-footnote text-text-secondary">
                        {count} {count === 1 ? "table" : "tables"}
                      </span>
                      <IconButton icon="chevron-up" aria-label={`Move ${a.name} up`} disabled={i === 0} onClick={() => setDraft((d) => ({ ...d, areas: moveItem(d.areas, i, i - 1) }))} />
                      <IconButton
                        icon="chevron-down"
                        aria-label={`Move ${a.name} down`}
                        disabled={i === draft.areas.length - 1}
                        onClick={() => setDraft((d) => ({ ...d, areas: moveItem(d.areas, i, i + 1) }))}
                      />
                      <IconButton
                        icon="trash"
                        aria-label={count ? `Can't delete ${a.name}: it has ${count} tables` : `Delete ${a.name}`}
                        disabled={count > 0}
                        className="text-danger-text"
                        onClick={() => setDraft((d) => ({ ...d, areas: d.areas.filter((x) => x.id !== a.id) }))}
                      />
                    </li>
                  );
                })}
              </Group>
              <GroupError message={errors["areas"]} errorKey="areas" />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <Group
                header={`Combinations (${draft.combinations.length})`}
                footer="Combinations are offered only when no single table fits. Use Combine tables above to add one."
              >
                {draft.combinations.length === 0 && (
                  <li className="px-4 py-3 text-subhead text-text-secondary">No combinations yet.</li>
                )}
                {draft.combinations.map((c, i) => {
                  const k = (f: string) => `combinations[${i}].${f}`;
                  const sum = c.tableIds.reduce((n, id) => n + (tableById.get(id)?.maxSeats ?? 0), 0);
                  const cErrors = [errors[k("tableIds")], errors[k("minSeats")], errors[k("maxSeats")], errors[k("name")]].filter(Boolean);
                  return (
                    <li
                      key={c.id}
                      onMouseEnter={() => setHighlightCombo(c.id)}
                      onMouseLeave={() => setHighlightCombo(null)}
                      onFocus={() => setHighlightCombo(c.id)}
                      onBlur={() => setHighlightCombo(null)}
                      className="relative flex flex-col gap-2 px-4 py-3 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator first:before:hidden"
                    >
                      <div className="flex items-center gap-2">
                        <p className="tabular min-w-0 flex-1 text-headline text-text-primary">
                          {c.name}
                          {!c.active && <Badge className="ml-2 align-middle">Off</Badge>}
                        </p>
                        <Switch aria-label={`${c.name} active`} checked={c.active} onChange={(v) => updateCombo(c.id, { active: v })} />
                        <IconButton
                          icon="trash"
                          aria-label={`Delete combination ${c.name}`}
                          className="text-danger-text"
                          onClick={() => setDraft((d) => ({ ...d, combinations: d.combinations.filter((x) => x.id !== c.id) }))}
                        />
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <Field label="Min seats" htmlFor={fieldId(k("minSeats"))} className="w-[92px]">
                          <NumberInput id={fieldId(k("minSeats"))} value={c.minSeats} onChange={(v) => updateCombo(c.id, { minSeats: v })} aria-invalid={errors[k("minSeats")] ? true : undefined} />
                        </Field>
                        <Field label="Max seats" htmlFor={fieldId(k("maxSeats"))} className="w-[92px]">
                          <NumberInput id={fieldId(k("maxSeats"))} value={c.maxSeats} onChange={(v) => updateCombo(c.id, { maxSeats: v })} aria-invalid={errors[k("maxSeats")] ? true : undefined} />
                        </Field>
                        <Field label="Order" htmlFor={fieldId(k("priority"))} className="w-[80px]">
                          <NumberInput id={fieldId(k("priority"))} value={c.priority} onChange={(v) => updateCombo(c.id, { priority: v })} />
                        </Field>
                        <Switch label="Online" checked={c.onlineBookable} onChange={(v) => updateCombo(c.id, { onlineBookable: v })} className="min-w-[120px] gap-3" />
                      </div>
                      <p className="tabular text-footnote text-text-secondary">Tables together seat up to {sum}. Lower order numbers are offered first.</p>
                      {cErrors.length > 0 && (
                        <p
                          data-error-key={["tableIds", "minSeats", "maxSeats", "name"].map(k).filter((key) => errors[key]).join(" ")}
                          className="flex items-start gap-1 text-footnote font-medium text-danger-text">
                          <Icon name="alert" size={14} className="mt-0.5" />
                          {cErrors.join(" ")}
                        </p>
                      )}
                    </li>
                  );
                })}
              </Group>
            </div>
          </div>
        </div>
      )}
    </SectionFrame>
  );
}

function TableInspector({
  table: t,
  index,
  areaOptions,
  errors,
  upcoming,
  tz,
  onChange,
  onDelete,
  onClose,
}: {
  table: Table;
  index: number;
  areaOptions: { value: string; label: string }[];
  errors: Record<string, string>;
  upcoming: { code: string; startsAt: string }[];
  tz: string;
  onChange: (patch: Partial<Table>) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const k = (f: keyof Table) => `tables[${index}].${f}`;
  const setRect = (patch: Partial<FloorRect>) => {
    const next = { x: t.x, y: t.y, w: t.w, h: t.h, ...patch };
    if (Object.values(next).some((v) => !Number.isFinite(v))) {
      onChange(patch);
      return;
    }
    onChange(clampRect(next));
  };
  return (
    <div className="flex flex-col gap-4 rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="tabular text-title-3 text-text-primary">{t.name || "Table"}</h2>
        <IconButton icon="x" variant="gray" size="sm" aria-label="Close table settings" onClick={onClose} />
      </div>
      <TextField id={fieldId(k("name"))} label="Name" value={t.name} onChange={(e) => onChange({ name: e.target.value })} error={errors[k("name")]} />
      <Select id={fieldId(k("areaId"))} label="Area" value={t.areaId} options={areaOptions} onChange={(e) => onChange({ areaId: e.target.value })} error={errors[k("areaId")]} />
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-subhead font-medium text-text-primary">Min seats</span>
          <Stepper label={`${t.name} minimum seats`} value={Number.isFinite(t.minSeats) ? t.minSeats : 1} min={1} max={40} onChange={(v) => onChange({ minSeats: v })} className="gap-2" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-subhead font-medium text-text-primary">Max seats</span>
          <Stepper label={`${t.name} maximum seats`} value={Number.isFinite(t.maxSeats) ? t.maxSeats : 1} min={1} max={40} onChange={(v) => onChange({ maxSeats: v })} className="gap-2" />
        </div>
      </div>
      {(errors[k("minSeats")] || errors[k("maxSeats")]) && (
        <p
          id={fieldId(k("minSeats"))}
          data-error-key={errors[k("minSeats")] ? k("minSeats") : k("maxSeats")}
          tabIndex={-1}
          className="-mt-2 text-footnote font-medium text-danger-text">
          {errors[k("minSeats")] ?? errors[k("maxSeats")]}
        </p>
      )}
      <Field label="Shape" htmlFor={`shape-${t.id}`}>
        <SegmentedControl id={`shape-${t.id}`} aria-label={`${t.name} shape`} options={SHAPES} value={t.shape} onChange={(v) => onChange({ shape: v })} fullWidth size="sm" />
      </Field>
      <div className="flex flex-col">
        <Switch label="Online bookable" description="Guests can book this table online." checked={t.onlineBookable} onChange={(v) => onChange({ onlineBookable: v })} />
        <Switch label="Can combine" description="Can join other tables for big parties." checked={t.combinable} onChange={(v) => onChange({ combinable: v })} />
        <Switch label="Active" description="Off = kept on the plan, never booked." checked={t.active} onChange={(v) => onChange({ active: v })} />
      </div>
      <Field label="Booking order" htmlFor={fieldId(k("priority"))} error={errors[k("priority")]} hint="When two tables fit a party equally well, the lower number is offered first.">
        <span className="block w-24">
          <NumberInput id={fieldId(k("priority"))} value={t.priority} onChange={(v) => onChange({ priority: v })} />
        </span>
      </Field>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-subhead font-medium text-text-primary">Position and size (grid units)</legend>
        <div className="grid grid-cols-4 gap-2">
          {(["x", "y", "w", "h"] as const).map((f) => (
            <TextField
              key={f}
              label={f.toUpperCase()}
              aria-label={{ x: "X position", y: "Y position", w: "Width", h: "Height" }[f]}
              inputMode="numeric"
              value={Number.isFinite(t[f]) ? String(t[f]) : ""}
              onChange={(e) => {
                const v = e.target.value.trim() === "" ? Number.NaN : Number(e.target.value);
                setRect({ [f]: v });
              }}
              className="tabular px-2 text-center"
            />
          ))}
        </div>
        <p className="text-footnote text-text-secondary">The floor is 100 wide and 60 deep.</p>
      </fieldset>
      {upcoming.length > 0 && (
        <p className="tabular rounded-sm bg-warning-bg px-3 py-2 text-footnote text-text-primary">
          <b>{t.name}</b> has {upcoming.length} upcoming {upcoming.length === 1 ? "reservation" : "reservations"} (
          {upcoming
            .slice(0, 3)
            .map((r) => `${r.code} at ${formatTime(r.startsAt, tz)}`)
            .join(", ")}
          {upcoming.length > 3 ? ", …" : ""}). It can&apos;t be deleted or switched off until they move.
        </p>
      )}
      <Button variant="plainDestructive" leading={<Icon name="trash" size={16} />} onClick={onDelete}>
        Delete table
      </Button>
    </div>
  );
}
