"use client";

import { forwardRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";
import { Field, useFieldControl, type FieldProps } from "./Field";
import { Icon } from "./Icon";
import { controlClasses } from "./controlClasses";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: ReactNode;
  hint?: FieldProps["hint"];
  error?: FieldProps["error"];
  optional?: boolean;
  hideLabel?: boolean;
  /** Options as data; or pass <option> children instead. */
  options?: readonly SelectOption[];
  /** Disabled first option shown when value is "". */
  placeholder?: string;
  fieldClassName?: string;
}

const NativeSelect = forwardRef<
  HTMLSelectElement,
  Omit<SelectProps, "label" | "hint" | "error">
>(function NativeSelect({ options, placeholder, className, children, ...rest }, ref) {
  const { invalid: _invalid, ...control } = useFieldControl(rest);
  void _invalid;
  return (
    <span className="relative block w-full">
      <select
        ref={ref}
        className={cn(controlClasses, "appearance-none pr-10", className)}
        {...control}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options?.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
        {children}
      </select>
      <Icon
        name="chevron-down"
        size={16}
        strokeWidth={2.25}
        className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-label-2"
      />
    </span>
  );
});

/** Native <select> (best on touch devices) with the design-system look. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, optional, hideLabel, fieldClassName, ...rest },
  ref,
) {
  if (label === undefined) return <NativeSelect ref={ref} {...rest} />;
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
      <NativeSelect ref={ref} {...rest} />
    </Field>
  );
});
