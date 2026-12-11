import type { Metadata } from "next";
import Link from "next/link";
import { Icon, MockBadge, SkipLink, type IconName } from "@/components/ui";
import { MockRibbon } from "@/components/shell/MockRibbon";

export const metadata: Metadata = { title: { absolute: "Home · Shijiri Reservations (Demo)" } };

const entries: {
  href: string;
  title: string;
  body: string;
  icon: IconName;
  who: string;
}[] = [
  {
    href: "/book",
    title: "Book a table",
    body: "The guest flow: pick a time, add details, hold the table with a mock card.",
    icon: "calendar",
    who: "Guests",
  },
  {
    href: "/host",
    title: "Host stand",
    body: "Live floor, today’s reservations, walk-ins and the waitlist.",
    icon: "table",
    who: "Hosts",
  },
  {
    href: "/admin",
    title: "Settings",
    body: "Locations, tables, hours, turn times and deposit rules.",
    icon: "gear",
    who: "Owners & managers",
  },
];

const more: { href: string; title: string; body: string; icon: IconName }[] = [
  {
    href: "/ops",
    title: "Demo tools",
    body: "Move the demo clock, see mock texts and emails, reset the data.",
    icon: "flask",
  },
  {
    href: "/design",
    title: "Design gallery",
    body: "Every building block of the interface in one place.",
    icon: "sparkle",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-grouped">
      <SkipLink />
      <MockRibbon />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col px-4 pb-16 pt-10 outline-none md:px-8 md:pt-16"
      >
        <header className="flex flex-col gap-2">
          <p className="flex items-center gap-2 text-subhead font-semibold text-label-2">
            Shijiri Demo <MockBadge />
          </p>
          <h1 className="text-large-title text-label md:text-[44px] md:leading-[50px]">
            Reservations
          </h1>
          <p className="max-w-[52ch] text-body text-label-2">
            A calm place to take bookings, seat guests and run the waitlist. Choose where to
            start.
          </p>
        </header>

        <ul role="list" className="mt-8 grid gap-4 md:mt-10 md:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.href} className="flex">
              <Link
                href={entry.href}
                className="group flex min-h-[148px] w-full flex-col gap-3 rounded-lg bg-surface p-5 shadow-1 transition-[transform,box-shadow] duration-200 ease-ios hover:shadow-2 active:scale-[0.99] md:min-h-[220px] md:p-6"
              >
                <span className="flex size-12 items-center justify-center rounded-md bg-accent-bg text-accent-text">
                  <Icon name={entry.icon} size={26} />
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <span className="text-footnote font-semibold uppercase tracking-wide text-label-2">
                    {entry.who}
                  </span>
                  <span className="text-title-2 text-label">{entry.title}</span>
                  <span className="text-callout text-label-2">{entry.body}</span>
                </span>
                <span className="flex items-center gap-1 text-callout font-semibold text-accent-text">
                  Open
                  <Icon
                    name="chevron-right"
                    size={16}
                    strokeWidth={2.5}
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <section aria-labelledby="more-heading" className="mt-10">
          <h2
            id="more-heading"
            className="px-4 pb-1.5 text-footnote font-medium uppercase tracking-wide text-label-2"
          >
            For the demo
          </h2>
          <ul role="list" className="overflow-hidden rounded-lg bg-surface shadow-1">
            {more.map((item, index) => (
              <li key={item.href} className="relative">
                {index > 0 && (
                  <span aria-hidden="true" className="absolute left-[60px] right-0 top-0 h-px bg-separator" />
                )}
                <Link
                  href={item.href}
                  className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 transition-colors duration-200 hover:bg-surface-2 focus-visible:-outline-offset-2"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-fill text-label-2">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body text-label">{item.title}</span>
                    <span className="text-subhead text-label-2">{item.body}</span>
                  </span>
                  <Icon name="chevron-right" size={16} strokeWidth={2.25} className="text-label-3" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="px-4 pt-2 text-footnote text-label-2">
            Everything here is mock data for one demo location. Nothing is saved, no texts or
            emails are sent and no cards are charged.
          </p>
        </section>
      </main>
    </div>
  );
}
