import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent } from "@testing-library/react";
import { ToastProvider, useToast } from "../Toast";

function Trigger({ onUndo, onOpen }: { onUndo?: () => void; onOpen?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast({ title: "Saved", description: "Table T5" })}>info</button>
      <button onClick={() => toast.error("Could not save", "Try again")}>error</button>
      <button
        onClick={() =>
          toast({ title: "Marked no-show", action: { label: "Undo", kind: "undo", onClick: () => onUndo?.() } })
        }
      >
        action
      </button>
      <button
        onClick={() =>
          toast({ title: "Clark is late", action: { label: "Open", onClick: () => onOpen?.() } })
        }
      >
        open
      </button>
      <button onClick={() => toast.toast({ title: "Sticky", duration: 0 })}>sticky</button>
      <input aria-label="Notes" />
    </>
  );
}

function setup(onUndo?: () => void, onOpen?: () => void) {
  render(
    <ToastProvider>
      <Trigger onUndo={onUndo} onOpen={onOpen} />
    </ToastProvider>,
  );
}

describe("Toast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("always renders a polite and an assertive live region", () => {
    setup();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("alert")).toHaveAttribute("aria-live", "assertive");
  });

  it("announces normal toasts politely with title and description", () => {
    setup();
    fireEvent.click(screen.getByText("info"));
    const status = screen.getByRole("status");
    expect(within(status).getByText("Saved")).toBeInTheDocument();
    expect(within(status).getByText("Table T5")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("announces errors assertively", () => {
    setup();
    fireEvent.click(screen.getByText("error"));
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Could not save")).toBeInTheDocument();
    expect(within(alert).getByText("Try again")).toBeInTheDocument();
  });

  it("auto-dismisses after its duration", () => {
    setup();
    fireEvent.click(screen.getByText("info"));
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("pauses while hovered or focused and resumes after", () => {
    setup();
    fireEvent.click(screen.getByText("info"));
    const card = screen.getByText("Saved").closest("[data-tone]")!;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    fireEvent.mouseEnter(card);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();
    fireEvent.mouseLeave(card);
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("can be dismissed with its button, and duration 0 never auto-dismisses", () => {
    setup();
    fireEvent.click(screen.getByText("sticky"));
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(screen.getByText("Sticky")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText("Sticky")).not.toBeInTheDocument();
  });

  it("runs the action and closes the toast", () => {
    const onUndo = vi.fn();
    setup(onUndo);
    fireEvent.click(screen.getByText("action"));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Marked no-show")).not.toBeInTheDocument();
  });

  it("renders the region as the first child of <body> so its action is the first Tab stop", () => {
    setup();
    const first = document.body.firstElementChild!;
    expect(first).toHaveAttribute("data-toast-region");
    expect(first).toContainElement(screen.getByRole("status"));
    fireEvent.click(screen.getByText("action"));
    const undo = screen.getByRole("button", { name: "Undo" });
    const focusables = Array.from(document.body.querySelectorAll<HTMLElement>("button, input, a[href]"));
    expect(focusables[0]).toBe(undo);
  });

  it("Ctrl/Cmd+Z runs the newest toast action and the hint is in its description", () => {
    const onUndo = vi.fn();
    setup(onUndo);
    fireEvent.click(screen.getByText("action"));
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toHaveAccessibleDescription(/press (control|command) z to undo/i);
    expect(undo).toHaveAttribute("aria-keyshortcuts");
    // Still announced politely, hint included.
    expect(within(screen.getByRole("status")).getByText(/z to undo/i)).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Marked no-show")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("action"));
    fireEvent.keyDown(document.body, { key: "Z", metaKey: true });
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  it("leaves Ctrl+Z alone inside text fields and when there is no action", () => {
    const onUndo = vi.fn();
    setup(onUndo);
    fireEvent.click(screen.getByText("info"));
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(screen.getByText("Saved")).toBeInTheDocument();

    fireEvent.click(screen.getByText("action"));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Notes" }), { key: "z", ctrlKey: true });
    expect(onUndo).not.toHaveBeenCalled();
    expect(screen.getByText("Marked no-show")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true, shiftKey: true });
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("Ctrl/Cmd+Z only undoes: an 'Open' action never answers it or carries the hint", () => {
    const onUndo = vi.fn();
    const onOpen = vi.fn();
    setup(onUndo, onOpen);
    fireEvent.click(screen.getByText("action"));
    fireEvent.click(screen.getByText("open")); // newest toast is not an Undo
    const open = screen.getByRole("button", { name: "Open" });
    expect(open).not.toHaveAttribute("aria-keyshortcuts");
    expect(screen.queryByText(/z to open/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toHaveAttribute("aria-keyshortcuts");

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(onOpen).not.toHaveBeenCalled();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Clark is late")).toBeInTheDocument();

    // With only an Open toast left, Ctrl+Z does nothing.
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("shows at most two toasts at a time", () => {
    setup();
    fireEvent.click(screen.getByText("info"));
    fireEvent.click(screen.getByText("sticky"));
    fireEvent.click(screen.getByText("action"));
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    expect(screen.getByText("Sticky")).toBeInTheDocument();
    expect(screen.getByText("Marked no-show")).toBeInTheDocument();
  });

  it("does not crash without a provider", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Trigger />);
    fireEvent.click(screen.getByText("info"));
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
