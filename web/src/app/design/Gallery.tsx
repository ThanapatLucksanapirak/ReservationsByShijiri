"use client";

import { useState, type ReactNode } from "react";
import {
  Badge,
  Banner,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  Field,
  FormRow,
  GroupedList,
  Icon,
  IconButton,
  ListRow,
  LocationSwitcher,
  MockBadge,
  NavBar,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  SkipLink,
  Spinner,
  STATUS_META,
  StatusPill,
  Stepper,
  Switch,
  TextArea,
  TextField,
  VisuallyHidden,
  iconNames,
  useToast,
  type StatusKind,
  type StatusRole,
  type IconName,
  roleClasses,
} from "@/components/ui";
import { MockRibbon } from "@/components/shell/MockRibbon";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Wordmark } from "@/components/shell/Wordmark";

function Section({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28">
      <h2 id={`${id}-h`} className="text-title-2 text-label">
        {title}
      </h2>
      {note && <p className="mt-1 max-w-[70ch] text-subhead text-label-2">{note}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Row({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="flex flex-col gap-2">
      {label && <p className="text-footnote font-semibold text-text-secondary">{label}</p>}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const sections = [
  ["tokens", "Tokens"],
  ["type", "Type"],
  ["buttons", "Buttons"],
  ["segmented", "Segmented"],
  ["lists", "Lists"],
  ["forms", "Forms"],
  ["status", "Status"],
  ["feedback", "Feedback"],
  ["overlays", "Overlays"],
  ["navigation", "Navigation"],
  ["icons", "Icons"],
] as const;

const swatches: { name: string; className: string; text: string }[] = [
  { name: "bg", className: "bg-bg", text: "text-text-primary" },
  { name: "bg-grouped", className: "bg-bg-grouped", text: "text-text-primary" },
  { name: "bg-elevated", className: "bg-bg-elevated", text: "text-text-primary" },
  { name: "bg-elevated-2", className: "bg-bg-elevated-2", text: "text-text-primary" },
  { name: "bg-inset", className: "bg-bg-inset", text: "text-text-secondary" },
  { name: "fill", className: "bg-fill", text: "text-text-primary" },
  { name: "accent", className: "bg-accent", text: "text-text-on-accent" },
  { name: "accent-pressed", className: "bg-accent-pressed", text: "text-text-on-accent" },
  { name: "accent-tint", className: "bg-accent-tint", text: "text-accent" },
  { name: "brand-accent", className: "bg-brand-accent", text: "text-bg-elevated" },
  { name: "danger-solid", className: "bg-danger-solid", text: "text-text-on-accent" },
  { name: "status-available", className: "bg-status-available-bg", text: "text-status-available-text" },
  { name: "status-reserved-soon", className: "bg-status-reserved-soon-bg", text: "text-status-reserved-soon-text" },
  { name: "status-seated", className: "bg-status-seated-bg", text: "text-status-seated-text" },
  { name: "status-over-turn", className: "bg-status-over-turn-bg", text: "text-status-over-turn-text" },
  { name: "status-check-dropped", className: "bg-status-check-dropped-bg", text: "text-status-check-dropped-text" },
  { name: "status-blocked", className: "bg-status-blocked-bg", text: "text-status-blocked-text" },
  { name: "waitlist-waiting", className: "bg-waitlist-waiting-bg", text: "text-waitlist-waiting-text" },
  { name: "waitlist-notified", className: "bg-waitlist-notified-bg", text: "text-waitlist-notified-text" },
  { name: "alert-late", className: "bg-alert-late-bg", text: "text-alert-late-text" },
  { name: "alert-vip", className: "bg-alert-vip-bg", text: "text-alert-vip-text" },
  { name: "alert-allergy", className: "bg-alert-allergy-bg", text: "text-alert-allergy-text" },
];

const rolePills: { role: StatusRole; icon: IconName; label: string }[] = [
  { role: "status-available", icon: "circle", label: "Open" },
  { role: "status-reserved-soon", icon: "clock", label: "19:30" },
  { role: "status-seated", icon: "user", label: "Seated · 1h 12m" },
  { role: "status-over-turn", icon: "alert", label: "Over by 12 min" },
  { role: "status-check-dropped", icon: "receipt", label: "Check dropped" },
  { role: "status-blocked", icon: "lock", label: "Held" },
  { role: "waitlist-waiting", icon: "hourglass", label: "Waiting 18 min" },
  { role: "waitlist-notified", icon: "bell", label: "Notified · 4:12" },
  { role: "alert-allergy", icon: "leaf", label: "Shellfish" },
  { role: "alert-vip", icon: "star", label: "VIP" },
  { role: "alert-late", icon: "clock", label: "Late 10 min" },
];


const typeScale = [
  ["text-large-title", "Large Title 34"],
  ["text-title-1", "Title 1 · 28"],
  ["text-title-2", "Title 2 · 22"],
  ["text-title-3", "Title 3 · 20"],
  ["text-headline", "Headline · 17 semibold"],
  ["text-body", "Body · 17"],
  ["text-callout", "Callout · 16"],
  ["text-subhead", "Subhead · 15"],
  ["text-footnote", "Footnote · 13"],
  ["text-caption", "Caption · 12"],
] as const;

const reservationKinds: StatusKind[] = [
  "booked",
  "confirmed",
  "arrived",
  "seated",
  "finished",
  "cancelled",
  "no_show",
  "late",
];
const waitlistKinds: StatusKind[] = ["waiting", "notified", "seated", "left"];
const tableKinds: StatusKind[] = ["open", "reserved_soon", "seated", "over_time", "held", "inactive"];

const demoLocations = [
  { id: "loc_demo", name: "Shijiri Demo", isMock: true },
  { id: "loc_two", name: "Shijiri Riverside", isMock: true },
];

export function Gallery() {
  const toast = useToast();
  const [view, setView] = useState<"floor" | "list" | "timeline">("floor");
  const [period, setPeriod] = useState("dinner");
  const [party, setParty] = useState(2);
  const [smsOn, setSmsOn] = useState(true);
  const [patio, setPatio] = useState(false);
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("loc_demo");
  const [sheet, setSheet] = useState<null | "sm" | "md" | "lg">(null);
  const [confirm, setConfirm] = useState<null | "plain" | "destructive">(null);
  const [nested, setNested] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");

  return (
    <div data-mode="operate" data-theme={theme === "system" ? undefined : theme} className="flex min-h-dvh flex-col bg-bg-grouped text-text-primary">
      <SkipLink />
      <MockRibbon />
      <NavBar
        large={false}
        title="Design gallery"
        titleAs="h2"
        leading={<Wordmark size="sm" product="" />}
        trailing={
          <Button href="/" variant="plain" size="sm">
            Home
          </Button>
        }
      >
        <nav aria-label="Gallery sections" className="-mx-4 overflow-x-auto px-4">
          <ul role="list" className="flex w-max gap-1">
            {sections.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-subhead font-medium text-accent-text hover:bg-accent-bg"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </NavBar>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1040px] outline-none">
        <PageHeader
          eyebrow="Reservations by Shijiri"
          title="Design gallery"
          subtitle="Every primitive in every state, on the DESIGN.md tokens. Appearance follows your system unless you pick one."
          actions={
            <SegmentedControl
              aria-label="Appearance"
              size="sm"
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
              value={theme}
              onChange={setTheme}
            />
          }
        />
        <PageBody className="gap-12 pb-24">
          <Section
            id="tokens"
            title="Colour tokens"
            note="Each swatch shows its token name in the text colour designed to sit on it. All pairs pass WCAG AA."
          >
            <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {swatches.map((s) => (
                <li
                  key={s.name}
                  className={`flex h-20 items-end rounded-md p-2.5 text-footnote font-semibold shadow-elev-1 ring-1 ring-separator ${s.className} ${s.text}`}
                >
                  {s.name}
                </li>
              ))}
            </ul>
            <Card>
              <p className="text-body text-label">Label: primary text</p>
              <p className="text-body text-label-2">Label 2: secondary text</p>
              <p className="text-body text-accent">Accent: links, plain buttons, selection (never status)</p>
              <p className="text-headline text-brand-accent">Brand accent: wordmark only (swappable)</p>
              <p className="tabular text-title-2">7:30 · 12:45 · $120.00 · 18 guests</p>
              <p className="mt-2 flex items-center gap-2 text-subhead text-label-2">
                Radii
                <span className="inline-block size-10 rounded-xs bg-fill" aria-label="6 pixel radius" role="img" />
                <span className="inline-block size-10 rounded-sm bg-fill" aria-label="10 pixel radius" role="img" />
                <span className="inline-block size-10 rounded-md bg-fill" aria-label="12 pixel radius" role="img" />
                <span className="inline-block size-10 rounded-lg bg-fill" aria-label="16 pixel radius" role="img" />
                <span className="inline-block size-10 rounded-xl bg-fill" aria-label="22 pixel radius" role="img" />
                <span className="inline-block size-10 rounded-full bg-fill" aria-label="Full radius" role="img" />
              </p>
            </Card>
          </Section>

          <Section
            id="aliases"
            title="DESIGN.md role aliases"
            note="Role names from /DESIGN.md resolve to the same tokens, so either vocabulary works."
          >
            <Row>
              <span data-alias="elevated" className="rounded-xs bg-bg-elevated px-3 py-2 text-footnote text-text-secondary shadow-elev-1">
                bg-elevated / text-secondary
              </span>
              <span data-alias="seated" className="rounded-xl bg-status-seated-bg px-3 py-2 text-footnote font-semibold text-status-seated-text">
                status-seated
              </span>
              <span className="rounded-sm bg-status-over-turn-bg px-3 py-2 text-footnote font-semibold text-status-over-turn-text">
                status-over-turn
              </span>
              <span className="rounded-sm bg-alert-allergy-bg px-3 py-2 text-footnote font-semibold text-alert-allergy-text">
                alert-allergy
              </span>
              <span data-alias="bar" className="bar-material rounded-sm px-3 py-2 text-footnote text-text-primary">
                bar-material
              </span>
            </Row>
          </Section>

          <Section id="type" title="Type scale" note="System font stack. Times and countdowns use tabular numbers.">
            <Card className="flex flex-col gap-2">
              {typeScale.map(([cls, label]) => (
                <p key={cls} className={`${cls} text-label`}>
                  {label}
                </p>
              ))}
              <p className="tabular text-title-2 text-label">7:30 PM &middot; 01:24:09</p>
            </Card>
          </Section>

          <Section id="buttons" title="Buttons" note="All buttons have a 44px touch target; small ones extend their hit area invisibly.">
            <Row label="Variants">
              <Button>Filled</Button>
              <Button variant="tinted">Tinted</Button>
              <Button variant="gray">Gray</Button>
              <Button variant="plain">Plain</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="plainDestructive">Plain destructive</Button>
            </Row>
            <Row label="Sizes">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </Row>
            <Row label="States">
              <Button disabled>Disabled</Button>
              <Button variant="tinted" disabled>
                Disabled
              </Button>
              <Button loading>Saving</Button>
              <Button
                variant="tinted"
                loading={loading}
                onClick={() => {
                  setLoading(true);
                  window.setTimeout(() => setLoading(false), 1500);
                }}
              >
                Tap to load
              </Button>
              <Button leading={<Icon name="plus" size={18} />}>Walk-in</Button>
              <Button variant="gray" trailing={<Icon name="chevron-right" size={16} />}>
                Next
              </Button>
              <Button href="/book" variant="tinted">
                Link button
              </Button>
            </Row>
            <Row label="Full width">
              <div className="w-full max-w-[360px]">
                <Button fullWidth size="lg">
                  Hold my table
                </Button>
              </div>
            </Row>
            <Row label="Icon buttons">
              <IconButton icon="plus" aria-label="Add" />
              <IconButton icon="more" aria-label="More actions" variant="gray" />
              <IconButton icon="bell" aria-label="Alerts" variant="tinted" />
              <IconButton icon="check" aria-label="Confirm" variant="filled" />
              <IconButton icon="x" aria-label="Close" variant="gray" size="sm" />
              <IconButton icon="refresh" aria-label="Refresh (disabled)" disabled />
            </Row>
          </Section>

          <Section id="segmented" title="Segmented control" note="Radio group: Tab reaches the selected segment, arrow keys move and select.">
            <Row label="Default">
              <SegmentedControl
                aria-label="Host view"
                value={view}
                onChange={setView}
                options={[
                  { value: "floor", label: "Floor" },
                  { value: "list", label: "List" },
                  { value: "timeline", label: "Timeline" },
                ]}
              />
              <span className="text-subhead text-label-2">Selected: {view}</span>
            </Row>
            <Row label="Full width, with a disabled option">
              <div className="w-full max-w-[420px]">
                <SegmentedControl
                  fullWidth
                  aria-label="Service period"
                  value={period}
                  onChange={setPeriod}
                  options={[
                    { value: "lunch", label: "Lunch", disabled: true },
                    { value: "dinner", label: "Dinner" },
                    { value: "late", label: "Late" },
                  ]}
                />
              </div>
            </Row>
            <Row label="Small / disabled">
              <SegmentedControl
                size="sm"
                aria-label="Day"
                value="today"
                onChange={() => {}}
                options={[
                  { value: "today", label: "Today" },
                  { value: "tomorrow", label: "Tomorrow" },
                ]}
              />
              <SegmentedControl
                disabled
                aria-label="Disabled example"
                value="a"
                onChange={() => {}}
                options={[
                  { value: "a", label: "One" },
                  { value: "b", label: "Two" },
                ]}
              />
            </Row>
          </Section>

          <Section id="lists" title="Grouped lists and cards">
            <div className="grid gap-6 md:grid-cols-2">
              <GroupedList
                header="Today"
                footer="Rows can be links, buttons or plain rows."
                headerAction={
                  <Button variant="plain" size="sm">
                    Add
                  </Button>
                }
              >
                <ListRow
                  leading={<Icon name="users" />}
                  title="Okafor, party of 4"
                  subtitle="7:30 PM · T7"
                  trailing={<StatusPill kind="confirmed" size="sm" />}
                  href="#lists"
                />
                <ListRow
                  leading={<Icon name="users" />}
                  title="Lindqvist, party of 2"
                  subtitle="8:00 PM · T2"
                  trailing={<Badge tone="purple" size="sm">VIP</Badge>}
                  onClick={() => toast({ title: "Row tapped" })}
                  chevron
                />
                <ListRow title="Selected row" selected onClick={() => {}} />
                <ListRow title="Disabled row" subtitle="Not available" disabled onClick={() => {}} />
                <ListRow title="Static row" trailing="30 seats" />
                <ListRow title="Cancel reservation" destructive onClick={() => toast.warning("Destructive row tapped")} />
              </GroupedList>

              <div className="flex flex-col gap-4">
                <Card>
                  <h3 className="text-headline text-label">Card</h3>
                  <p className="mt-1 text-subhead text-label-2">
                    A plain surface with a 16px radius and a soft shadow.
                  </p>
                </Card>
                <Card href="#lists" padding="lg">
                  <h3 className="text-headline text-label">Link card</h3>
                  <p className="mt-1 text-subhead text-label-2">The whole card is one link.</p>
                </Card>
                <GroupedList aria-label="Settings example">
                  <li className="px-4">
                    <Switch label="Text reminders" description="Mock: nothing is sent" checked={smsOn} onChange={setSmsOn} />
                  </li>
                  <li className="relative px-4 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator">
                    <FormRow label="Party size">
                      <Stepper label="Party size" value={party} onChange={setParty} min={1} max={8} />
                    </FormRow>
                  </li>
                </GroupedList>
              </div>
            </div>
          </Section>

          <Section id="forms" title="Form controls" note="Labels are always visible, hints and errors are linked to the control for screen readers.">
            <Card className="grid gap-5 md:grid-cols-2">
              <TextField
                label="First name"
                placeholder="Alex"
                autoComplete="given-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <TextField label="Email" type="email" optional hint="For your confirmation." placeholder="alex@example.com" />
              <TextField label="Mobile number" type="tel" defaultValue="555" error="Enter a 10-digit phone number." />
              <TextField label="Search guests" leading={<Icon name="search" size={18} />} placeholder="Name or phone" />
              <TextField label="Disabled" defaultValue="Read only for hosts" disabled />
              <Select
                label="Occasion"
                defaultValue=""
                placeholder="Choose one"
                options={[
                  { value: "birthday", label: "Birthday" },
                  { value: "anniversary", label: "Anniversary" },
                  { value: "business", label: "Business" },
                ]}
              />
              <TextArea label="Notes for the restaurant" optional hint="Allergies, high chair, accessibility needs." />
              <Field label="Custom control in a Field" hint="Field wires id, hint and error to any control.">
                <TextField placeholder="Uses the Field's label" />
              </Field>
            </Card>
            <Card className="flex flex-col gap-1">
              <Checkbox
                label="I agree to the cancellation and no-show policy."
                description="Unchecked by default."
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
              />
              <Checkbox label="Text me updates about this booking" defaultChecked />
              <Checkbox label="With an error" error="Please agree to continue." />
              <Checkbox label="Disabled" disabled />
              <div className="my-2 h-px bg-separator" />
              <Switch label="Patio seating online" checked={patio} onChange={setPatio} />
              <Switch label="Disabled switch" checked onChange={() => {}} disabled />
              <div className="my-2 h-px bg-separator" />
              <Row label="Stepper">
                <Stepper label="Party size" value={party} onChange={setParty} min={1} max={8} />
                <Stepper
                  size="lg"
                  label="Guests"
                  value={party}
                  onChange={setParty}
                  min={1}
                  max={8}
                  formatValue={(n) => `${n} ${n === 1 ? "guest" : "guests"}`}
                />
                <Stepper label="Disabled" value={3} onChange={() => {}} disabled />
              </Row>
            </Card>
          </Section>

          <Section id="status" title="Status" note="Status is never colour alone: every pill has an icon and a text label.">
            <Row label="Reservation">
              {reservationKinds.map((k) => (
                <StatusPill key={k} kind={k} />
              ))}
            </Row>
            <Row label="Waitlist">
              {waitlistKinds.map((k) => (
                <StatusPill key={k} kind={k} />
              ))}
            </Row>
            <Row label="Table">
              {tableKinds.map((k) => (
                <StatusPill key={k} kind={k} />
              ))}
            </Row>
            <Row label="DESIGN.md roles (alerts stack: allergy, VIP, late)">
              {rolePills.map((p) => (
                <span
                  key={p.role}
                  className={`tabular inline-flex h-6 items-center gap-1 rounded-full pl-1.5 pr-2 text-caption font-semibold ${roleClasses[p.role]}`}
                >
                  <Icon name={p.icon} size={14} strokeWidth={2} />
                  {p.label}
                </span>
              ))}
            </Row>
            <Row label="Small, custom label">
              <StatusPill kind="seated" size="sm" label="Seated 42 min" />
              <StatusPill kind="over_time" size="sm" label="+12 min" />
              <StatusPill kind="waiting" size="sm" label={`${STATUS_META.waiting.label} 18 min`} />
            </Row>
            <Row label="Badges">
              <Badge>Regular</Badge>
              <Badge tone="purple">VIP</Badge>
              <Badge tone="red" leading={<Icon name="alert" size={12} />}>
                Allergy: shellfish
              </Badge>
              <Badge tone="blue">Online</Badge>
              <Badge tone="green">Deposit paid</Badge>
              <Badge tone="orange">2 no-shows</Badge>
              <Badge tone="yellow" size="sm">
                Birthday
              </Badge>
              <MockBadge />
              <MockBadge>Mock payment</MockBadge>
            </Row>
          </Section>

          <Section id="feedback" title="Feedback">
            <Banner tone="info" title="Heads up">
              Online booking closes 60 minutes before each seating.
            </Banner>
            <Banner tone="success" title="Table held">
              We sent a mock confirmation to the outbox.
            </Banner>
            <Banner tone="warning" title="Running late" action={<Button size="sm" variant="gray">View</Button>}>
              Party of 2 at 5:30 PM has not arrived.
            </Banner>
            <Banner tone="error" title="That time was just taken">
              Pick another time below.
            </Banner>
            {bannerOpen ? (
              <Banner tone="mock" title="Mock Square card hold" onDismiss={() => setBannerOpen(false)}>
                No real card is saved or charged in this demo.
              </Banner>
            ) : (
              <Button variant="plain" size="sm" onClick={() => setBannerOpen(true)}>
                Show the dismissed banner again
              </Button>
            )}
            <Row label="Toasts">
              <Button variant="gray" onClick={() => toast({ title: "Reservation confirmed", description: "Okafor, party of 4, 7:30 PM", tone: "success" })}>
                Success toast
              </Button>
              <Button variant="gray" onClick={() => toast.info("Demo clock moved to 6:00 PM")}>
                Info toast
              </Button>
              <Button variant="gray" onClick={() => toast.warning("Table T5 is over time")}>
                Warning toast
              </Button>
              <Button variant="gray" onClick={() => toast.error("Could not seat the party", "T7 was just taken. Pick another table.")}>
                Error toast
              </Button>
              <Button
                variant="gray"
                onClick={() =>
                  toast({
                    title: "Marked as no-show",
                    action: { label: "Undo", kind: "undo", onClick: () => toast.success("Undone") },
                  })
                }
              >
                Toast with action
              </Button>
            </Row>
            <Row label="Loading">
              <Spinner />
              <Spinner size={28} className="text-accent" />
              <div className="flex w-full max-w-[320px] flex-col gap-2" role="status">
                <VisuallyHidden>Loading reservations</VisuallyHidden>
                <Skeleton width="60%" />
                <Skeleton width="90%" />
                <Skeleton shape="block" height={56} />
              </div>
              <Skeleton shape="circle" width={44} height={44} />
            </Row>
            <Card padding="none">
              <EmptyState
                icon="calendar"
                title="No reservations yet"
                body="Bookings for tonight will show up here as they come in."
                action={<Button variant="tinted">Add a reservation</Button>}
              />
            </Card>
            <Card padding="none" className="max-w-[360px]">
              <EmptyState compact icon="list" titleAs="h3" title="Waitlist is empty" body="Add a walk-in to start the list." />
            </Card>
          </Section>

          <Section id="overlays" title="Sheets and dialogs" note="Bottom sheet on phones, centred from 768px. Focus is trapped, Esc and the backdrop close them, and focus returns to the button you used.">
            <Row label="Sheet sizes">
              <Button variant="tinted" onClick={() => setSheet("sm")}>
                Small sheet
              </Button>
              <Button variant="tinted" onClick={() => setSheet("md")}>
                Medium sheet
              </Button>
              <Button variant="tinted" onClick={() => setSheet("lg")}>
                Large sheet (long)
              </Button>
            </Row>
            <Row label="Confirm dialogs">
              <Button variant="gray" onClick={() => setConfirm("plain")}>
                Confirm
              </Button>
              <Button variant="plainDestructive" onClick={() => setConfirm("destructive")}>
                Destructive confirm
              </Button>
            </Row>
          </Section>

          <Section id="navigation" title="Navigation">
            <div className="overflow-hidden rounded-lg shadow-1">
              <NavBar
                sticky={false}
                titleAs="h2"
                title="Tonight"
                subtitle="Friday · 18 reservations · 46 covers"
                leading={<LocationSwitcher locations={demoLocations} value={location} onChange={setLocation} />}
                trailing={<IconButton icon="plus" aria-label="New reservation" />}
              />
            </div>
            <div className="overflow-hidden rounded-lg shadow-1">
              <NavBar
                sticky={false}
                large={false}
                titleAs="h2"
                title="Reservation details"
                leading={
                  <Button variant="plain" size="sm" leading={<Icon name="chevron-left" size={18} />}>
                    Back
                  </Button>
                }
                trailing={
                  <Button variant="plain" size="sm">
                    Edit
                  </Button>
                }
              />
            </div>
            <Row label="Location switcher">
              <LocationSwitcher locations={demoLocations} value={location} onChange={setLocation} />
              <div className="w-full max-w-[260px]">
                <LocationSwitcher showLabel fullWidth locations={demoLocations} value={location} onChange={setLocation} />
              </div>
              <LocationSwitcher locations={demoLocations} value={location} onChange={setLocation} disabled label="Location (disabled)" />
            </Row>
          </Section>

          <Section id="icons" title="Icons" note="Inline SVG, drawn in the current text colour.">
            <ul role="list" className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {iconNames.map((n) => (
                <li
                  key={n}
                  className="flex flex-col items-center gap-1.5 rounded-md bg-surface px-1 py-3 text-caption text-label-2 shadow-1"
                >
                  <Icon name={n} size={24} className="text-label" />
                  <span className="max-w-full truncate">{n}</span>
                </li>
              ))}
            </ul>
          </Section>
        </PageBody>
      </main>

      <Sheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        size={sheet ?? "md"}
        title={sheet === "lg" ? "Reservation details" : "Seat a walk-in"}
        description="Example sheet. Nothing here is saved."
        footer={
          <>
            <Button variant="gray" onClick={() => setSheet(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setSheet(null);
                toast.success("Saved (mock)");
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FormRow label="Party size">
            <Stepper label="Party size" value={party} onChange={setParty} min={1} max={8} />
          </FormRow>
          <TextField label="Name" placeholder="Walk-in" />
          <Button variant="tinted" onClick={() => setNested(true)}>
            Open a confirm on top
          </Button>
          {sheet === "lg" &&
            Array.from({ length: 14 }, (_, i) => (
              <p key={i} className="text-body text-label-2">
                Long content scrolls inside the sheet while the title and the actions stay in place.
                Line {i + 1}.
              </p>
            ))}
        </div>
      </Sheet>

      <ConfirmDialog
        open={nested}
        onClose={() => setNested(false)}
        onConfirm={() => setNested(false)}
        title="Stacked dialog"
        description="Esc closes only this dialog; the sheet stays open."
        confirmLabel="OK"
      />

      <ConfirmDialog
        open={confirm === "plain"}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          toast.success("Confirmed");
        }}
        title="Seat this party at T5?"
        description="T5 is free until 8:00 PM."
        confirmLabel="Seat at T5"
      />
      <ConfirmDialog
        open={confirm === "destructive"}
        destructive
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          toast({ title: "Reservation cancelled", tone: "warning" });
        }}
        title="Cancel this reservation?"
        description="The table is released and a mock cancellation text is queued."
        confirmLabel="Cancel reservation"
        cancelLabel="Keep it"
      />
    </div>
  );
}
