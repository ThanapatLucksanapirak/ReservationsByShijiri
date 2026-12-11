import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Stepper } from "../Stepper";

function Harness({ initial = 2, onChange }: { initial?: number; onChange?: (n: number) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <Stepper
      label="Party size"
      value={value}
      min={1}
      max={3}
      onChange={(n) => {
        setValue(n);
        onChange?.(n);
      }}
    />
  );
}

describe("Stepper", () => {
  it("has a named group, labelled buttons and a polite live value", () => {
    render(<Harness />);
    expect(screen.getByRole("group", { name: "Party size" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decrease party size" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Increase party size" })).toBeInTheDocument();
    const output = screen.getByRole("status");
    expect(output).toHaveTextContent("2");
    expect(output).toHaveAttribute("aria-live", "polite");
  });

  it("stops at max and keeps focus on the (aria-disabled) button", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const plus = screen.getByRole("button", { name: "Increase party size" });
    await user.click(plus);
    expect(screen.getByRole("status")).toHaveTextContent("3");
    expect(plus).toHaveAttribute("aria-disabled", "true");
    expect(plus).toHaveFocus();
    await user.click(plus);
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("3");
  });

  it("stops at min", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={1} onChange={onChange} />);
    const minus = screen.getByRole("button", { name: "Decrease party size" });
    expect(minus).toHaveAttribute("aria-disabled", "true");
    await user.click(minus);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("1");
  });

  it("clamps when step overshoots and formats the value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Stepper
        label="Minutes"
        value={10}
        min={0}
        max={15}
        step={10}
        onChange={onChange}
        formatValue={(n) => `${n} min`}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("10 min");
    await user.click(screen.getByRole("button", { name: "Increase minutes" }));
    expect(onChange).toHaveBeenLastCalledWith(15);
    await user.click(screen.getByRole("button", { name: "Decrease minutes" }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it("disables both buttons when disabled", () => {
    render(<Stepper label="Party size" value={2} onChange={() => {}} disabled />);
    expect(screen.getByRole("button", { name: "Decrease party size" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Increase party size" })).toBeDisabled();
  });
});
