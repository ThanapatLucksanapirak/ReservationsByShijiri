"use client";

import type { ReactNode, RefObject } from "react";
import { cn } from "@/lib/ui/cn";
import { IconButton } from "./IconButton";
import { ModalBase, useModalIds } from "./ModalBase";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Sticky action area at the bottom (buttons). */
  footer?: ReactNode;
  /** Max width at >= 768px: sm 420, md 560, lg 760. Default md. */
  size?: "sm" | "md" | "lg";
  /** Esc / backdrop / close button dismiss the sheet. Default true. */
  dismissible?: boolean;
  /** Focus this element on open instead of the sheet itself. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  closeLabel?: string;
  children?: ReactNode;
  className?: string;
}

const sizes = { sm: "md:max-w-[420px]", md: "md:max-w-[560px]", lg: "md:max-w-[760px]" } as const;

/**
 * Modal surface: bottom sheet under 768px, centred dialog from 768px.
 * Focus is trapped, Esc and backdrop close it, page scroll is locked and focus
 * returns to the element that opened it. Unmounts its children when closed.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  footer,
  size = "md",
  dismissible = true,
  initialFocusRef,
  closeLabel = "Close",
  children,
  className,
}: SheetProps) {
  const { titleId, descriptionId } = useModalIds();
  return (
    <ModalBase
      open={open}
      onClose={onClose}
      role="dialog"
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      dismissible={dismissible}
      initialFocusRef={initialFocusRef}
      placement="sheet"
      panelClassName={sizes[size]}
    >
      <div aria-hidden="true" className="flex justify-center pt-2 md:hidden">
        <span className="h-[5px] w-9 rounded-full bg-fill" />
      </div>
      <header className="flex items-start gap-3 px-5 pb-3 pt-3 md:pt-5">
        <div className="min-w-0 flex-1 pt-1.5">
          <h2 id={titleId} className="text-title-3 text-label [overflow-wrap:anywhere]">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-subhead text-label-2">
              {description}
            </p>
          )}
        </div>
        {dismissible && (
          <IconButton
            icon="x"
            variant="gray"
            size="sm"
            aria-label={closeLabel}
            onClick={onClose}
            className="mt-1"
          />
        )}
      </header>
      <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5", className)}>
        {children}
      </div>
      {footer && (
        <footer className="hairline-t flex flex-col-reverse gap-2 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 md:flex-row md:justify-end md:pb-4">
          {footer}
        </footer>
      )}
      {!footer && <div aria-hidden="true" className="pb-[env(safe-area-inset-bottom)]" />}
    </ModalBase>
  );
}
