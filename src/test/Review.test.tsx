import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Account from "@/pages/Account";

const details = { title: "Test garage", city: "Pune", site: "Home", connector: "Type 2", price: 10, power: 7 };
const fetchMock = vi.fn();
function respond(data: unknown) {
  fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => data });
}
function show() {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Account /></MemoryRouter>);
}
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("AbortSignal", { timeout: () => undefined });
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

it("shows feedback and locks edits when the host resubmits", async () => {
  respond({ name: "Host", can_host: true });
  respond([{ ...details, id: "one", status: "rejected", reason: "Check power" }]);
  respond({ ...details, id: "one", status: "pending", reason: null });
  show();
  expect(await screen.findByText(/Check power/)).toBeVisible();
  fireEvent.click(screen.getByText("Resubmit"));
  expect(await screen.findByText("pending")).toBeVisible();
  expect(fetchMock).toHaveBeenLastCalledWith("/api/market/listings/one/submit", expect.objectContaining({ method: "POST" }));
  expect(screen.queryByText("Edit")).toBeNull();
  expect(screen.queryByText("Approve")).toBeNull();
});

it("requires a reason and sends the correct submission ID for a decision", async () => {
  respond({ name: "Reviewer", can_review: true });
  respond([{ ...details, submission_id: "attempt", host_name: "Example", submitted_at: "2026-12-01" }]);
  respond({ ok: true });
  show();
  const approve = await screen.findByText("Approve");
  expect(approve).toBeDisabled();
  expect(screen.getByText("Reject")).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Decision reason/), { target: { value: " Complete " } });
  fireEvent.click(approve);
  expect(await screen.findByText(/No chargers awaiting/)).toBeVisible();
  expect(fetchMock).toHaveBeenLastCalledWith("/api/market/reviews/attempt", expect.objectContaining({
    method: "POST", body: JSON.stringify({ decision: "approved", reason: "Complete" }),
  }));
});

it("does not request inventory or reviews for a driver", async () => {
  respond({ id: "driver", name: "Driver", can_host: false, can_review: false });
  show();
  expect(await screen.findByText("Driver profile")).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
