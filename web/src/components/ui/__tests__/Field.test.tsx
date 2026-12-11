import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Checkbox } from "../Checkbox";
import { Field, FormRow } from "../Field";
import { Select } from "../Select";
import { Switch } from "../Switch";
import { TextArea } from "../TextArea";
import { TextField } from "../TextField";

describe("Field aria wiring", () => {
  it("links label, hint and error to the control", () => {
    render(<TextField label="Phone" hint="Mobile preferred" error="Enter a phone number" required />);
    const input = screen.getByRole("textbox", { name: /Phone/ });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a phone number Mobile preferred");
    const ids = input.getAttribute("aria-describedby")!.split(" ");
    expect(ids).toHaveLength(2);
    ids.forEach((id) => expect(document.getElementById(id)).not.toBeNull());
  });

  it("has no aria-invalid and only the hint when there is no error", () => {
    render(<TextField label="Email" hint="For your confirmation" />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveAccessibleDescription("For your confirmation");
  });

  it("has no aria-describedby without hint or error", () => {
    render(<TextField label="Name" />);
    expect(screen.getByRole("textbox", { name: "Name" })).not.toHaveAttribute("aria-describedby");
  });

  it("clicking the label focuses the control", async () => {
    const user = userEvent.setup();
    render(<TextField label="Name" />);
    await user.click(screen.getByText("Name"));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it("wires controls placed inside <Field> and merges their own describedby", () => {
    render(
      <>
        <span id="extra">Extra help</span>
        <Field label="Notes" error="Too long">
          <TextArea aria-describedby="extra" />
        </Field>
        <FormRow label="Occasion" hint="Optional">
          <Select options={[{ value: "b", label: "Birthday" }]} />
        </FormRow>
      </>,
    );
    const notes = screen.getByRole("textbox", { name: "Notes" });
    expect(notes).toHaveAttribute("aria-invalid", "true");
    expect(notes).toHaveAccessibleDescription("Extra help Too long");
    const select = screen.getByRole("combobox", { name: "Occasion" });
    expect(select).toHaveAccessibleDescription("Optional");
    expect(select).not.toHaveAttribute("aria-invalid");
  });

  it("respects an explicit id", () => {
    render(<TextField id="guest-email" label="Email" error="Required" />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAttribute("id", "guest-email");
    expect(input).toHaveAccessibleDescription("Required");
  });

  it("Checkbox: label toggles, error is described and invalid", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="I agree to the policy" error="Please agree to continue" />);
    const box = screen.getByRole("checkbox", { name: "I agree to the policy" });
    expect(box).not.toBeChecked();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAccessibleDescription("Please agree to continue");
    await user.click(screen.getByText("I agree to the policy"));
    expect(box).toBeChecked();
  });

  it("Switch: role switch, named by its label, toggles with click and keyboard", async () => {
    const user = userEvent.setup();
    let checked = false;
    const { rerender } = render(
      <Switch label="Text reminders" description="Mock only" checked={checked} onChange={(v) => (checked = v)} />,
    );
    const sw = screen.getByRole("switch", { name: "Text reminders" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(sw).toHaveAccessibleDescription("Mock only");
    await user.click(sw);
    expect(checked).toBe(true);
    rerender(<Switch label="Text reminders" description="Mock only" checked={checked} onChange={(v) => (checked = v)} />);
    expect(sw).toHaveAttribute("aria-checked", "true");
    sw.focus();
    await user.keyboard(" ");
    expect(checked).toBe(false);
  });
});
