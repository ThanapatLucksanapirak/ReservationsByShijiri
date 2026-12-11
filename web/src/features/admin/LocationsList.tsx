"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  ListRow,
  MockBadge,
  Select,
  Sheet,
  Skeleton,
  TextField,
  useToast,
} from "@/components/ui";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { actions, isApiError, useCurrentLocation, useStaffSnapshot } from "@/lib/client";
import { formatWeekdays } from "@/lib/domain/time";
import type { FieldErrors, Location } from "@/lib/domain/types";
import { Group } from "./parts";
import { supportedTimeZones, timeZoneLabel, timeZoneOptions } from "./model";

function LocationRow({ location }: { location: Location }) {
  const snap = useStaffSnapshot(location.id);
  const cfg = snap.data?.config;
  const summary = useMemo(() => {
    if (!cfg) return null;
    const active = cfg.tables.filter((t) => t.active);
    const seats = active.reduce((s, t) => s + t.maxSeats, 0);
    const hours = cfg.servicePeriods
      .filter((p) => p.active)
      .map((p) => `${p.name} ${formatWeekdays(p.weekdays) === "Every day" ? "daily" : formatWeekdays(p.weekdays)}`)
      .join(" · ");
    return { hours, tables: active.length, seats };
  }, [cfg]);
  return (
    <ListRow
      href={`/admin/locations/${location.id}`}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{location.name}</span>
          {location.isMock && <MockBadge />}
        </span>
      }
      subtitle={
        <span className="flex flex-col">
          <span>{location.address}</span>
          {summary ? (
            <span className="tabular" data-testid="location-summary">
              {summary.hours ? `${summary.hours} · ` : ""}
              {summary.tables} tables · {summary.seats} seats
            </span>
          ) : (
            <Skeleton width={180} height={16} />
          )}
        </span>
      }
      trailing={location.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
    />
  );
}

function AddLocationSheet({ open, onClose, defaultZone }: { open: boolean; onClose: () => void; defaultZone: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [timeZone, setTimeZone] = useState(defaultZone);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const zones = useMemo(() => timeZoneOptions(supportedTimeZones(), "", timeZone), [timeZone]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: "Enter a location name." });
      return;
    }
    setBusy(true);
    try {
      const loc = await actions.admin.createLocation({ name: name.trim(), address, phone, timeZone });
      toast.success(`${loc.name} added`, "It is in the location switcher and on the guest booking page.");
      onClose();
      router.push(`/admin/locations/${loc.id}/details?welcome=1`);
    } catch (err) {
      if (isApiError(err, "VALIDATION")) setErrors(err.fields);
      else toast.error("Couldn't add the location", isApiError(err) ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add location"
      description="It starts with a sensible default layout, hours and rules, marked as mock."
      size="sm"
      footer={
        <>
          <Button variant="gray" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="add-location" loading={busy}>
            Create
          </Button>
        </>
      }
    >
      <form id="add-location" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField
          label="Name"
          required
          data-autofocus
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors({});
          }}
          error={errors.name}
          placeholder="Shijiri Midtown"
          autoComplete="off"
        />
        <TextField label="Address" optional value={address} onChange={(e) => setAddress(e.target.value)} error={errors.address} autoComplete="street-address" />
        <TextField label="Phone" optional type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} autoComplete="tel" />
        <Select label="Time zone" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} error={errors.timeZone} hint="You can search all zones later in Details.">
          <optgroup label="United States">
            {zones.common.map((z) => (
              <option key={z} value={z}>
                {timeZoneLabel(z)}
              </option>
            ))}
          </optgroup>
          <optgroup label="All time zones">
            {zones.other.map((z) => (
              <option key={z} value={z}>
                {timeZoneLabel(z)}
              </option>
            ))}
          </optgroup>
        </Select>
      </form>
    </Sheet>
  );
}

export function LocationsList() {
  const { locations, locationId, isLoading } = useCurrentLocation();
  const [adding, setAdding] = useState(false);
  const defaultZone = locations[0]?.timeZone ?? "America/New_York";

  return (
    <>
      <PageHeader
        title="Locations"
        subtitle="Each location has its own floor, hours and rules."
        actions={
          <Button leading={<Icon name="plus" size={18} />} onClick={() => setAdding(true)}>
            Add location
          </Button>
        }
      />
      <PageBody width="narrow">
        {isLoading && locations.length === 0 ? (
          <Skeleton height={140} shape="block" />
        ) : locations.length === 0 ? (
          <EmptyState icon="map-pin" title="No locations yet." action={<Button onClick={() => setAdding(true)}>Add location</Button>} />
        ) : (
          <Group header="Your locations" footer="Inactive locations stay here but don't show to guests.">
            {locations.map((l) => (
              <LocationRow key={l.id} location={l} />
            ))}
          </Group>
        )}
        <Group header="Team">
          <ListRow
            href={`/admin/locations/${locationId}/staff`}
            leading={<Icon name="users" size={20} className="text-accent" />}
            title="Staff"
            subtitle="Roles and sign-in (placeholder until Phase 2)"
          />
        </Group>
      </PageBody>
      {adding && <AddLocationSheet open={adding} onClose={() => setAdding(false)} defaultZone={defaultZone} />}
    </>
  );
}
