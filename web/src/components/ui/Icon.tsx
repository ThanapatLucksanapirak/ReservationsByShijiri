import type { ReactNode, SVGProps } from "react";
import { cn } from "@/lib/ui/cn";

/* Inline SVG icon set: 24x24 grid, 1.75 stroke, currentColor. No dependency. */
const paths = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2M5.45 5.45l1.4 1.4M17.15 17.15l1.4 1.4M5.45 18.55l1.4-1.4M17.15 6.85l1.4-1.4" />
    </>
  ),
  moon: <path d="M19.5 14.25A7.75 7.75 0 0 1 9.75 4.5a7.75 7.75 0 1 0 9.75 9.75Z" />,
  /* Status glyphs (DESIGN.md status table) */
  circle: <circle cx="12" cy="12" r="7.5" />,
  "circle-filled": <circle cx="12" cy="12" r="7.5" fill="currentColor" />,
  hourglass: <path d="M7 3.75h10M7 20.25h10M8 3.75c0 4.5 4 5.25 4 8.25s-4 3.75-4 8.25M16 3.75c0 4.5-4 5.25-4 8.25s4 3.75 4 8.25" />,
  star: <path d="m12 3.75 2.5 5.2 5.7.75-4.15 3.95 1.05 5.65L12 16.55 6.9 19.3l1.05-5.65L3.8 9.7l5.7-.75L12 3.75Z" fill="currentColor" />,
  leaf: (
    <>
      <path d="M5 19c0-8 5-13.25 14.25-14.25C19.25 14 14 19 6 19H5Z" />
      <path d="M5 19c3-4 6-6.5 9.5-8.5" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3.75h12v16.5l-2.4-1.5-2.4 1.5-1.2-.75-1.2.75-2.4-1.5L6 20.25V3.75Z" />
      <path d="M9 8.5h6M9 12h6" />
    </>
  ),
  "chevron-right": <path d="m9 5 7 7-7 7" />,
  "chevron-left": <path d="m15 5-7 7 7 7" />,
  "chevron-down": <path d="m5 9 7 7 7-7" />,
  "chevron-up": <path d="m5 15 7-7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.25" />
      <path d="M2.75 19.25c.4-3.3 3-5.5 6.25-5.5s5.85 2.2 6.25 5.5" />
      <path d="M15.5 5.6a3.25 3.25 0 0 1 0 5.8M18 14.3c1.8.8 3 2.5 3.25 4.95" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c.5-3.5 3.4-5.75 7-5.75s6.500 2.25 7 5.75" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.75" y="5.25" width="16.5" height="15" rx="3" />
      <path d="M3.75 10h16.5M8 3.25v3.5M16 3.25v3.5" />
    </>
  ),
  phone: (
    <path d="M8.6 4.25H6.5A2.25 2.25 0 0 0 4.25 6.6c.3 7 6.150 12.850 13.150 13.150a2.250 2.250 0 0 0 2.350-2.250v-2.100a1.500 1.500 0 0 0-1.050-1.430l-3.050-.970a1.500 1.500 0 0 0-1.520.380l-1.130 1.150a10.500 10.500 0 0 1-4.500-4.500l1.150-1.130a1.500 1.500 0 0 0 .380-1.520L10.030 5.300A1.500 1.500 0 0 0 8.600 4.250Z" />
  ),
  table: (
    <>
      <rect x="3.5" y="7" width="17" height="4.5" rx="1.5" />
      <path d="M6.5 11.5v7M17.5 11.5v7M10 11.5V15h4v-3.5" />
    </>
  ),
  bell: (
    <>
      <path d="M6.25 10a5.750 5.750 0 0 1 11.500 0c0 4.250 1.750 5.500 1.750 6.750H4.500c0-1.250 1.750-2.500 1.750-6.750Z" />
      <path d="M10 19.5a2.150 2.150 0 0 0 4 0" />
    </>
  ),
  /* D8: a toothed cog, so Admin no longer looks like the theme toggle's sun. */
  gear: (
    <>
      <path
        strokeLinejoin="round"
        d="M10.37 5.19L10.77 2.83L13.23 2.83L13.63 5.19L15.66 6.03L17.61 4.65L19.35 6.39L17.97 8.34L18.81 10.37L21.17 10.77L21.17 13.23L18.81 13.63L17.97 15.66L19.35 17.61L17.61 19.35L15.66 17.970L13.63 18.81L13.23 21.17L10.77 21.17L10.37 18.81L8.34 17.97L6.39 19.35L4.65 17.61L6.03 15.66L5.19 13.63L2.83 13.23L2.83 10.77L5.19 10.37L6.03 8.34L4.65 6.39L6.39 4.65L8.34 6.03Z"
      />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  "map-pin": (
    <>
      <path d="M12 21s6.750-5.600 6.750-11.250a6.750 6.750 0 0 0-13.500 0C5.250 15.400 12 21 12 21Z" />
      <circle cx="12" cy="9.750" r="2.500" />
    </>
  ),
  card: (
    <>
      <rect x="2.750" y="5.250" width="18.500" height="13.500" rx="3" />
      <path d="M2.750 9.750h18.500M6.500 15h3.500" />
    </>
  ),
  message: (
    <path d="M12 4.250c-4.830 0-8.750 3.250-8.750 7.250 0 2.100 1.080 4 2.800 5.300-.150 1.150-.650 2.200-1.550 3.100 1.900-.100 3.500-.700 4.750-1.600.870.200 1.800.300 2.750.300 4.830 0 8.750-3.250 8.750-7.250S16.830 4.250 12 4.250Z" />
  ),
  alert: (
    <>
      <path d="M10.450 4.400 2.900 17.500a1.800 1.800 0 0 0 1.550 2.700h15.100a1.800 1.800 0 0 0 1.550-2.700L13.550 4.400a1.800 1.800 0 0 0-3.100 0Z" />
      <path d="M12 9.500v4.250" />
      <circle cx="12" cy="16.750" r=".6" fill="currentColor" />
    </>
  ),
  sparkle: (
    <>
      <path d="M11 3.500c.500 3.900 2.100 5.500 6 6-3.900.500-5.500 2.100-6 6-.500-3.900-2.100-5.500-6-6 3.900-.500 5.500-2.100 6-6Z" />
      <path d="M18 15c.250 1.850 1.150 2.750 3 3-1.850.250-2.750 1.150-3 3-.250-1.850-1.150-2.750-3-3 1.850-.250 2.750-1.150 3-3Z" />
    </>
  ),
  refresh: (
    <>
      <path d="M19.500 12a7.500 7.500 0 0 1-13.200 4.900M4.500 12a7.500 7.500 0 0 1 13.200-4.900" />
      <path d="M18.250 3.500v4h-4M5.750 20.500v-4h4" />
    </>
  ),
  more: (
    <>
      <circle cx="5.500" cy="12" r="1.400" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.400" fill="currentColor" stroke="none" />
      <circle cx="18.500" cy="12" r="1.400" fill="currentColor" stroke="none" />
    </>
  ),
  search: (
    <>
      <circle cx="10.750" cy="10.750" r="6.500" />
      <path d="m15.500 15.500 4.750 4.750" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.750" />
      <path d="M12 11v5.250" />
      <circle cx="12" cy="7.900" r=".6" fill="currentColor" />
    </>
  ),
  "check-circle": (
    <>
      <circle cx="12" cy="12" r="8.750" />
      <path d="m8.250 12.250 2.750 2.750 4.750-5.250" />
    </>
  ),
  "x-circle": (
    <>
      <circle cx="12" cy="12" r="8.750" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </>
  ),
  home: (
    <path d="M4.250 10.500 12 4l7.750 6.500v8.250a1.500 1.500 0 0 1-1.500 1.500H14.500v-5.500h-5v5.500H5.750a1.500 1.500 0 0 1-1.500-1.500V10.500Z" />
  ),
  list: (
    <>
      <path d="M8.500 6.500h11.500M8.500 12h11.500M8.500 17.500h11.500" />
      <circle cx="4.500" cy="6.500" r=".9" fill="currentColor" stroke="none" />
      <circle cx="4.500" cy="12" r=".9" fill="currentColor" stroke="none" />
      <circle cx="4.500" cy="17.500" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.500" width="14" height="10" rx="2.500" />
      <path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" />
    </>
  ),
  external: (
    <>
      <path d="M13.500 4.500h6v6M19.500 4.500l-8.500 8.500" />
      <path d="M17.500 14v3.750a1.750 1.750 0 0 1-1.750 1.750h-9.500a1.750 1.750 0 0 1-1.750-1.750v-9.500A1.750 1.750 0 0 1 6.250 6.500H10" />
    </>
  ),
  trash: (
    <>
      <path d="M4.500 6.750h15M9.500 6.750V4.500h5v2.250M6.500 6.750l.800 11.600a1.750 1.750 0 0 0 1.750 1.650h5.900a1.750 1.750 0 0 0 1.750-1.650l.800-11.600" />
      <path d="M10 10.750v5.500M14 10.750v5.500" />
    </>
  ),
  edit: (
    <>
      <path d="m14.500 5.750 3.750 3.750M4.500 19.500l.900-4.150L15.900 4.850a1.770 1.770 0 0 1 2.500 0l.750.750a1.770 1.770 0 0 1 0 2.500L8.650 18.600 4.500 19.500Z" />
    </>
  ),
  flask: (
    <>
      <path d="M9.500 3.750h5M10.250 3.750v5.500L4.900 17.900a1.600 1.600 0 0 0 1.350 2.450h11.500a1.600 1.600 0 0 0 1.350-2.450l-5.350-8.650v-5.500" />
      <path d="M7.500 14.500h9" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;
export const iconNames = Object.keys(paths) as IconName[];

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  /** Pixel size (width and height). Default 20. */
  size?: number;
  /** Accessible name. Omit for decorative icons (they are hidden from AT). */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("shrink-0", className)}
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
