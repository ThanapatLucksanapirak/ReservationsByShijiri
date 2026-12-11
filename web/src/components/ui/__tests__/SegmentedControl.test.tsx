import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "../SegmentedControl";

type View = "floor" | "list" | "timeline";
const options = [
  { value: "floor", label: "Floor" },
  { value: "list", label: "List" },
  { value: "timeline", label: "Timeline" },
] as const;

function Harness({ onChange, disabledMiddle = false }: { onChange?: (v: View) => void; disabledMiddle?: boolean }) {
  const [value, setValue] = useState<View>("floor");
  return (
    <>
      <button>before</button>
      <SegmentedControl<View>
        aria-label="Host view"
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange?.(v);
        }}
        options={options.map((o) => ({ ...o, disabled: disabledMiddle && o.value === "list" }))}
      />
      <button>after</button>
    </>
  );
}

describe("SegmentedControl", () => {
  it("exposes radiogroup semantics with one checked radio", () => {
    render(<Harness />);
    expect(screen.getByRole("radiogroup", { name: "Host view" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("aria-checked", "false");
  });

  it("uses a roving tabindex: Tab enters on the selected segment and leaves the group", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab(); // before
    await user.tab();
    expect(screen.getByRole("radio", { name: "Floor" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("keeps one Tab stop per group that follows the selection", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    radios[0].focus();
    await user.keyboard("{End}");
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, -1, 0]);
    // Shift+Tab leaves the group straight to the previous control.
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "before" })).toHaveFocus();
    // Tab comes back in on the selected segment, not the first.
    await user.tab();
    expect(screen.getByRole("radio", { name: "Timeline" })).toHaveFocus();
  });

  it("arrow keys move focus and select, wrapping at the ends", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    screen.getByRole("radio", { name: "Floor" }).focus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "List" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "List" })).toHaveAttribute("aria-checked", "true");
    expect(onChange).toHaveBeenLastCalledWith("list");

    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith("timeline");

    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("floor");
    expect(screen.getByRole("radio", { name: "Floor" })).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("timeline");

    await user.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith("floor");
    await user.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith("timeline");
  });

  it("skips disabled options with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} disabledMiddle />);
    screen.getByRole("radio", { name: "Floor" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("timeline");
    expect(screen.getByRole("radio", { name: "List" })).toBeDisabled();
  });

  it("selects on click and does not fire for the already selected segment", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Floor" }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "Timeline" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("timeline");
  });
});
