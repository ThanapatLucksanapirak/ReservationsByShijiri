"use client";

import { useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { ModalBase, useModalIds } from "./ModalBase";

export interface ConfirmDialogProps {
  open: boolean;
  /** Called for Cancel, Esc and backdrop click. */
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for irreversible actions. */
  destructive?: boolean;
  /** Spinner on the confirm button; blocks dismissal while true. */
  loading?: boolean;
  children?: ReactNode;
}

/** Small centred alert (role="alertdialog"). Cancel is focused first. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  children,
}: ConfirmDialogProps) {
  const { titleId, descriptionId } = useModalIds();
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <ModalBase
      open={open}
      onClose={onClose}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      dismissible={!loading}
      initialFocusRef={cancelRef}
      placement="center"
      panelClassName="max-w-[340px]"
    >
      <div className="px-5 pb-2 pt-6 text-center">
        <h2 id={titleId} className="text-headline text-label">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="mt-1.5 text-subhead text-label-2">
            {description}
          </p>
        )}
        {children && <div className="mt-3 text-left">{children}</div>}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <Button
          variant={destructive ? "destructive" : "filled"}
          fullWidth
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          ref={cancelRef}
          variant="gray"
          fullWidth
          disabled={loading}
          onClick={onClose}
        >
          {cancelLabel}
        </Button>
      </div>
    </ModalBase>
  );
}
