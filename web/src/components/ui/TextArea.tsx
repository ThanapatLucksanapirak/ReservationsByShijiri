"use client";

import { forwardRef, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";
import { Field, useFieldControl, type FieldProps } from "./Field";
import { controlClasses } from "./controlClasses";

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: FieldProps["hint"];
  error?: FieldProps["error"];
  optional?: boolean;
  hideLabel?: boolean;
  fieldClassName?: string;
}

const Area = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Area({ className, rows = 3, ...rest }, ref) {
    const { invalid: _invalid, ...control } = useFieldControl(rest);
    void _invalid;
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(controlClasses, "resize-y py-2.5", className)}
        {...control}
      />
    );
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, optional, hideLabel, fieldClassName, ...rest },
  ref,
) {
  if (label === undefined) return <Area ref={ref} {...rest} />;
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
      <Area ref={ref} {...rest} />
    </Field>
  );
});
