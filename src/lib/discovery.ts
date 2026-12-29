export type Point = [number, number];
export type Charger = {
  id: string;
  kind: "public" | "private";
  name: string;
  city: string | null;
  point: Point | null;
  connector: string | null;
  power: string | null;
  price: string | null;
  availability: string | null;
};
export type SharedCharger = {
  id: string; city: string | null; lat: number | null; lng: number | null;
  site: "Home" | "Workplace"; connector: string; power: number; price: number;
};

// Static extract © OpenStreetMap contributors, ODbL, 2026-12-29.
// Node IDs link each record to its source. Only access=yes was included.
function station(node: number, name: string, city: string, point: Point, noFee = false): Charger {
  return {
    id: String(node), kind: "public", name, city, point, connector: null, power: null,
    price: noFee ? "No fee (OSM)" : null, availability: null,
  };
}
const tesas = { connector: "CCS2 / GB/T DC", power: "25 / 15 kW" };
export const publicStations: Charger[] = [
  station(9202909866, "Ather Charging Grid", "Bengaluru", [12.975668, 77.6413089]),
  station(11286212936, "BESCOM", "Bengaluru", [12.916907, 77.6102709]),
  station(11927677057, "Ola Hyper Charger", "Bengaluru", [12.9337755, 77.6236693], true),
  station(12101733050, "Ola Hypercharger", "Bengaluru", [12.965406, 77.6002473]),
  { ...station(14515923019, "Tesas EV · Gati Sakthi Office", "Mysuru", [12.3253747, 76.6342004]), ...tesas },
  { ...station(14515938495, "Tesas EV · Divisional Office", "Mysuru", [12.315448, 76.647544]), ...tesas },
];

export function privateCharger(row: SharedCharger): Charger {
  return {
    id: row.id, kind: "private", name: `${row.site} charger · ${row.id.slice(0, 5)}`,
    city: row.city, point: row.lat === null || row.lng === null ? null : [row.lat, row.lng],
    connector: row.connector, power: `${row.power} kW`, price: `₹${row.price.toFixed(2)}/kWh`,
    availability: null,
  };
}

export function distanceKm(from: Point | null, to: Point | null) {
  if (!from || !to) return null;
  const radians = Math.PI / 180;
  const a = Math.sin((to[0] - from[0]) * radians / 2) ** 2 +
    Math.cos(from[0] * radians) * Math.cos(to[0] * radians) *
    Math.sin((to[1] - from[1]) * radians / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function distanceLabel(item: Charger, origin: Point | null) {
  const km = distanceKm(origin, item.point);
  if (km === null) return "Distance unknown";
  return `${km.toFixed(1)} km ${item.kind === "private" ? "to city centre" : "away"}`;
}
