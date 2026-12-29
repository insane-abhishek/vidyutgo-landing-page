import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Discovery from "@/components/Discovery";
import { distanceKm, publicStations, type Charger } from "@/lib/discovery";

// Use the actual map/list input and selection contract without loading network
// tiles or depending on viewport geometry in jsdom.
vi.mock("@/components/ChargingMap", () => ({
  default: ({ items, select }: { items: Charger[]; select: (rows: Charger[]) => void }) =>
    <div data-testid="pins">{items.filter(item => item.point).map(item =>
      <button key={item.id} onClick={() => select([item])}>Pin {item.name}</button>)}</div>,
}));

const shared = {
  id: "b865f-123", site: "Home", city: "Mysuru", lat: 12.2958, lng: 76.6394,
  connector: "Type 2", power: 7.4, price: 13.5,
};
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("AbortSignal", { timeout: () => undefined });
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});
function show(rows: unknown[]) {
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => rows });
  render(<QueryClientProvider client={new QueryClient()}><Discovery /></QueryClientProvider>);
}
function counts(list: number, pins = list) {
  expect(within(screen.getByRole("list")).queryAllByRole("listitem")).toHaveLength(list);
  expect(within(screen.getByTestId("pins")).queryAllByRole("button")).toHaveLength(pins);
}

it("keeps all three filters and city selection aligned across map and list", async () => {
  show([shared]);
  await screen.findByText("Home charger · b865f");
  counts(publicStations.length + 1);
  fireEvent.click(screen.getByText("Public Stations"));
  counts(publicStations.length);
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "Mysuru" } });
  counts(2);
  fireEvent.click(screen.getByText("Private Chargers"));
  counts(1);
  fireEvent.click(screen.getByText("All"));
  counts(3);
  expect(fetchMock).toHaveBeenCalledWith("/api/market/discovery", expect.anything());
});

it("opens the same details via a pin or a list row without offering reservations", async () => {
  show([shared]);
  fireEvent.click(await screen.findByText("Pin Home charger · b865f"));
  let dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("₹13.50/kWh")).toBeVisible();
  expect(dialog.getByText("7.4 kW")).toBeVisible();
  expect(dialog.getByText("Unknown")).toBeVisible();
  expect(dialog.queryByRole("button", { name: /reserve|book|pay/i })).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByText("Tesas EV · Divisional Office"));
  dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("25 / 15 kW")).toBeVisible();
  expect(dialog.getByRole("link")).toHaveAttribute("href", "https://www.openstreetmap.org/node/14515938495");
});

it("uses opt-in straight-line distances and never invents missing coordinates", async () => {
  expect(distanceKm([0, 0], [0, 1])).toBeCloseTo(111.195, 2);
  expect(distanceKm(null, [0, 0])).toBeNull();
  const getCurrentPosition = vi.fn(success => success({ coords: { latitude: shared.lat, longitude: shared.lng } }));
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  show([shared, { ...shared, id: "other", city: null, lat: null, lng: null }]);
  await screen.findByText("Home charger · other");
  fireEvent.click(screen.getByText("Private Chargers"));
  counts(2, 1);
  expect(getCurrentPosition).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Use my location"));
  expect(screen.getByText(/0.0 km to city centre/)).toBeVisible();
  expect(screen.getByText(/City not mapped · Distance unknown/)).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
