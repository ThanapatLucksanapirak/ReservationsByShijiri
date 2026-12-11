"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon } from "./Icon";

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldProps {
  label: ReactNode;
  /** Helper text under the control. */
  hint?: ReactNode;
  /** Error text: sets aria-invalid on the control and is announced. */
  error?: ReactNode;
  required?: boolean;
  /** Shows "Optional" next to the label. */
  optional?: boolean;
  /** Use an existing control id instead of a generated one. */
  htmlFor?: string;
  /** "stack" = label above (default). "row" = label left, control right. */
  layout?: "stack" | "row";
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Label + hint + error for one control. TextField, TextArea, Select and any
 * control using `useFieldControl()` pick up id / aria-describedby /
 * aria-invalid / required automatically.
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  optional = false,
  htmlFor,
  layout = "stack",
  hideLabel = false,
  children,
  className,
}: FieldProps) {
  const autoId = useId();
  const id = htmlFor ?? `${autoId}-control`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  const labelNode = (
    <label
      htmlFor={id}
      className={cn(
        "text-subhead font-medium text-label",
        hideLabel && "sr-only",
        layout === "row" && "flex min-h-11 flex-1 items-center",
      )}
    >
      <span>
        {label}
        {required && (
          <span aria-hidden="true" className="text-red-text">
            {" "}
            *
          </span>
        )}
        {optional && <span className="font-normal text-label-2"> (optional)</span>}
      </span>
    </label>
  );

  const messages = (
    <>
      {hint && (
        <p id={hintId} className="text-footnote text-label-2">
          {hint}
        </p>
      )}
      {/* Always in the DOM so screen readers announce new errors. */}
      <p
        id={errorId}
        aria-live="polite"
        className={cn(
          "flex items-start gap-1 text-footnote font-medium text-red-text",
          !error && "hidden",
        )}
      >
        {error && (
          <>
            <Icon name="alert" size={14} className="mt-0.5" />
            <span>{error}</span>
          </>
        )}
      </p>
    </>
  );

  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: !!error, required }}>
      {layout === "row" ? (
        <div className={cn("flex flex-col gap-1", className)}>
          <div className="flex items-center justify-between gap-4">
            {labelNode}
            <div className="flex shrink-0 items-center">{children}</div>
          </div>
          {messages}
        </div>
      ) : (
        <div className={cn("flex flex-col gap-1.5", className)}>
          {labelNode}
          {children}
          {messages}
        </div>
      )}
    </FieldContext.Provider>
  );
}

/** Field with the label on the left and the control on the right. */
export function FormRow(props: Omit<FieldProps, "layout">) {
  return <Field layout="row" {...props} />;
}

export interface FieldControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
  required?: boolean;
}

/**
 * For custom controls placed inside <Field>: merges the field's id and aria
 * wiring with any props given directly to the control.
 */
export function useFieldControl<P extends FieldControlProps>(
  props: P,
): P & { invalid: boolean } {
  const ctx = useContext(FieldContext);
  const invalid = !!ctx?.invalid || props["aria-invalid"] === true || props["aria-invalid"] === "true";
  const describedBy =
    [props["aria-describedby"], ctx?.describedBy].filter(Boolean).join(" ") || undefined;
  return {
    ...props,
    id: props.id ?? ctx?.id,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
    required: props.required ?? (ctx?.required || undefined),
    invalid,
  };
}

/** True when rendered inside a <Field>. */
export function useInField(): boolean {
  return useContext(FieldContext) !== null;
}
