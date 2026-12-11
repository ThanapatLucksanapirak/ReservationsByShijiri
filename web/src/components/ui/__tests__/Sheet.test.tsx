import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../Button";
import { ConfirmDialog } from "../ConfirmDialog";
import { Sheet } from "../Sheet";

function Harness({ onClosed, dismissible = true }: { onClosed?: () => void; dismissible?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open sheet</button>
      <button>Outside</button>
      <Sheet
        open={open}
        dismissible={dismissible}
        onClose={() => {
          setOpen(false);
          onClosed?.();
        }}
        title="Seat a walk-in"
        description="Pick a table"
        footer={<Button onClick={() => setOpen(false)}>Save</Button>}
      >
        <input aria-label="Name" />
        <button onClick={() => setConfirm(true)}>Open confirm</button>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => setConfirm(false)}
        title="Are you sure?"
        description="This cannot be undone."
      />
    </>
  );
}

describe("Sheet", () => {
  it("renders nothing while closed", () => {
    render(<Harness />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("is a labelled, described modal dialog and takes focus on open", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = screen.getByRole("dialog", { name: "Seat a walk-in" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Pick a table");
    expect(dialog).toHaveFocus();
  });

  it("traps Tab and Shift+Tab inside the sheet", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = screen.getByRole("dialog");
    const close = screen.getByRole("button", { name: "Close" });
    const save = screen.getByRole("button", { name: "Save" });

    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(save).toHaveFocus();
    await user.tab(); // wraps to the first control
    expect(close).toHaveFocus();
    await user.tab({ shift: true }); // wraps back to the last
    expect(save).toHaveFocus();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("pulls focus back if it lands outside the sheet", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    screen.getByRole("button", { name: "Outside" }).focus();
    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it("closes on Escape and returns focus to the opener", async () => {
    const user = userEvent.setup();
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    const opener = screen.getByRole("button", { name: "Open sheet" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes on backdrop click and with the close button", async () => {
    const user = userEvent.setup();
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.click(document.querySelector("[data-modal-backdrop]")!);
    expect(onClosed).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClosed).toHaveBeenCalledTimes(2);
  });

  it("ignores Escape and backdrop when not dismissible", async () => {
    const user = userEvent.setup();
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} dismissible={false} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.keyboard("{Escape}");
    await user.click(document.querySelector("[data-modal-backdrop]")!);
    expect(onClosed).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });

  it("locks page scroll while open and restores it after", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(document.body.style.overflow).toBe("");
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    expect(document.body.style.overflow).toBe("hidden");
    await user.keyboard("{Escape}");
    expect(document.body.style.overflow).toBe("");
  });

  it("stacks: Escape closes only the top alertdialog, focus returns into the sheet", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const openConfirm = screen.getByRole("button", { name: "Open confirm" });
    await user.click(openConfirm);

    const alert = screen.getByRole("alertdialog", { name: "Are you sure?" });
    expect(alert).toHaveAccessibleDescription("This cannot be undone.");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(openConfirm).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });
});

describe("modal background", () => {
  it("makes the rest of the page inert while open and restores it on close", () => {
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    const { rerender } = render(<Sheet open title="T" onClose={() => {}} />);
    expect(outside.hasAttribute("inert")).toBe(true);
    rerender(<Sheet open={false} title="T" onClose={() => {}} />);
    expect(outside.hasAttribute("inert")).toBe(false);
    outside.remove();
  });
});
