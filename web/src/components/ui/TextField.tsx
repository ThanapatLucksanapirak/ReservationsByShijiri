"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { controlClasses } from "./controlClasses";
import { Field, useFieldControl, type FieldProps } from "./Field";

export interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Convenience: wraps the input in a <Field> with this label. */
  label?: ReactNode;
  hint?: FieldProps["hint"];
  error?: FieldProps["error"];
  optional?: boolean;
  hideLabel?: boolean;
  /** Icon inside the input, at the start. */
  leading?: ReactNode;
  /** Class for the outer Field wrapper (only with `label`). */
  fieldClassName?: string;
}

const Input = forwardRef<HTMLInputElement, Omit<TextFieldProps, "label" | "hint" | "error">>(
  function Input({ leading, className, type = "text", ...rest }, ref) {
    const { invalid: _invalid, ...control } = useFieldControl(rest);
    void _invalid;
    const input = (
      <input
        ref={ref}
        type={type}
        className={cn(controlClasses, leading ? "pl-10" : undefined, className)}
        {...control}
      />
    );
    if (!leading) return input;
    return (
      <span className="relative block w-full">
        <span className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-label-2">
          {leading}
        </span>
        {input}
      </span>
    );
  },
);

/** Single-line input. Give it `label` (or put it inside <Field>). */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, optional, hideLabel, fieldClassName, ...rest },
  ref,
) {
  if (label === undefined) return <Input ref={ref} {...rest} />;
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={rest.required}
      optional={optional}
      hideLabel={hideLabel}
      htmlFor={rest.id}
      className={fieldClassName}
    >
      <Input ref={ref} {...rest} />
    </Field>
  );
});
