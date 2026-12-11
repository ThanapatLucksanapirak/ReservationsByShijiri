"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { IconButton } from "@/components/ui/IconButton";

/**
 * Theme resolution (DESIGN.md): the host stand defaults to dark (dim room) with a
 * one-tap toggle; every other surface follows the OS. An explicit [data-theme]
 * always beats prefers-color-scheme. The attribute is rendered on the shell wrapper
 * (no flash on first paint) and mirrored onto <html> so portals (sheets, toasts)
 * and the page canvas match.
 */
export type ThemeChoice = "light" | "dark";

const STORAGE_KEY = "shijiri:theme:host";

interface ThemeCtx {
  theme: ThemeChoice | undefined;
  toggleable: boolean;
  setTheme: (t: ThemeChoice) => void;
}
const Ctx = createContext<ThemeCtx>({ theme: undefined, toggleable: false, setTheme: () => {} });

export function useThemeScope() {
  return useContext(Ctx);
}

function isHost(pathname: string | null) {
  return !!pathname && (pathname === "/host" || pathname.startsWith("/host/"));
}

export interface ThemeScopeProps {
  children: ReactNode;
  mode: "guest" | "operate";
  className?: string;
}

export function ThemeScope({ children, mode, className }: ThemeScopeProps) {
  const pathname = usePathname();
  const host = mode === "operate" && isHost(pathname);
  const [hostChoice, setHostChoice] = useState<ThemeChoice>("dark");

  useEffect(() => {
    if (!host) return;
    // The host stand ignores the OS appearance (dark by default), so a light capture
    // needs the stored choice or an explicit ?theme=light (which is then remembered).
    const param = new URLSearchParams(window.location.search).get("theme");
    if (param === "light" || param === "dark") {
      try {
        window.localStorage.setItem(STORAGE_KEY, param);
      } catch {
        /* private mode */
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read persisted choice once after hydration
      setHostChoice(param);
      return;
    }
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") setHostChoice(saved);
  }, [host]);

  const theme: ThemeChoice | undefined = host ? hostChoice : undefined;

  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
    return () => root.removeAttribute("data-theme");
  }, [theme]);

  const setTheme = useCallback((t: ThemeChoice) => {
    setHostChoice(t);
    try {
      window.localStorage.setItem(STORAGE_KEY, t);
    } catch {
      /* private mode: choice lasts for the session */
    }
  }, []);

  return (
    <Ctx.Provider value={{ theme, toggleable: host, setTheme }}>
      <div data-mode={mode} data-theme={theme} className={className}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

/** One-tap light/dark toggle. Renders only where the surface owns its theme (host stand). */
export function ThemeToggle() {
  const { theme, toggleable, setTheme } = useThemeScope();
  if (!toggleable || !theme) return null;
  const next: ThemeChoice = theme === "dark" ? "light" : "dark";
  return (
    <IconButton
      icon={theme === "dark" ? "sun" : "moon"}
      variant="plain"
      aria-label={next === "light" ? "Switch to light appearance" : "Switch to dark appearance"}
      onClick={() => setTheme(next)}
    />
  );
}
