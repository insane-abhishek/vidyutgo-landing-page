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
  vi.stubGlobal("scrollTo", vi.fn());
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
  respond({ id: "driver", name: "Driver", can_drive: true, can_host: false, can_review: false });
  respond([]);
  show();
  expect(await screen.findByText("Add your first EV")).toBeVisible();
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/market/me", "/api/market/vehicles"]);
  expect(screen.queryByText("Host view")).toBeNull();
  fireEvent.click(screen.getByText("Profile"));
  expect(screen.getByText("Driver profile")).toBeVisible();
  respond({ name: "New name" });
  fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "New name" } });
  fireEvent.click(screen.getByText("Save changes"));
  await screen.findByText("Display name saved.");
  fireEvent.click(screen.getByText("Home"));
  expect(screen.getByText("New name")).toBeVisible();
});

it("adds a vehicle and displays the saved preference on Home", async () => {
  respond({ id: "driver", name: "Driver", can_drive: true });
  respond([]);
  const car = { model: "Example EV", battery: 30.25, connector: "CCS2" };
  respond([{ id: "vehicle", ...car }]);
  show();
  fireEvent.click(await screen.findByText("Add vehicle"));
  fireEvent.change(screen.getByLabelText("Make and model"), { target: { value: car.model } });
  fireEvent.change(screen.getByLabelText("Battery capacity (kWh)"), { target: { value: "30.25" } });
  fireEvent.change(screen.getByLabelText("Preferred connector"), { target: { value: car.connector } });
  fireEvent.click(screen.getByText("Save vehicle"));
  await screen.findByText("Vehicle saved.");
  expect(fetchMock).toHaveBeenLastCalledWith("/api/market/vehicles", expect.objectContaining({
    method: "POST", body: JSON.stringify(car),
  }));
  fireEvent.click(screen.getByText("Home"));
  expect(screen.getByText("Example EV")).toBeVisible();
  expect(screen.getByText("30.25 kWh")).toBeVisible();
  expect(screen.getByText("CCS2")).toBeVisible();
  expect(screen.queryByText("Charge estimate")).toBeNull();
});

it("lets a host switch to the driver dashboard and return to inventory", async () => {
  const host = { id: "host", name: "Host", can_drive: true, can_host: true };
  respond(host);
  respond([]);
  respond([]);
  respond(host);
  respond([]);
  show();
  fireEvent.click(await screen.findByText("Driver view"));
  await screen.findByText("Add your first EV");
  fireEvent.click(screen.getByText("Host view"));
  expect(await screen.findByText("Add charger")).toBeVisible();
});
