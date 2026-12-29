import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, House, LocateFixed, RefreshCw, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { request } from "@/lib/market";
import {
  distanceKm, distanceLabel, privateCharger, publicStations,
  type Charger, type Point, type SharedCharger,
} from "@/lib/discovery";
import ChargingMap from "./ChargingMap";

const filters = [
  ["all", "All"], ["public", "Public Stations"], ["private", "Private Chargers"],
] as const;
const empty: SharedCharger[] = [];

function Category({ item }: { item: Charger }) {
  return item.kind === "private"
    ? <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-300"><House size={15} /> Private charger</span>
    : <span className="inline-flex items-center gap-1 text-xs font-medium text-primary"><Zap size={15} /> Public station</span>;
}

function Details({ item, origin }: { item: Charger; origin: Point | null }) {
  return <>
    <Category item={item} />
    <SheetTitle className="mt-3 break-words text-2xl">{item.name}</SheetTitle>
    <SheetDescription className="mt-2">{item.city ?? "City not mapped"} · {distanceLabel(item, origin)}</SheetDescription>
    <dl className="my-6 divide-y rounded-2xl border bg-card px-4 text-sm">
      {[
        ["Connector", item.connector], ["Charging power", item.power], ["Price", item.price],
        ["Availability", item.availability],
      ].map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-4">
        <dt className="text-muted-foreground">{label}</dt><dd className="text-right">{value ?? "Unknown"}</dd>
      </div>)}
    </dl>
    {item.kind === "private"
      ? <p className="text-sm text-sky-200">Only a city centre is shown where known. The home or workplace location is private. Development review does not verify safety.</p>
      : <p className="text-sm text-muted-foreground">Directory snapshot · <a className="underline" href={`https://www.openstreetmap.org/node/${item.id}`} target="_blank" rel="noreferrer">View OpenStreetMap record</a>. Confirm access and pricing with the operator before travelling.</p>}
    <section className="mt-8 border-t pt-6">
      <h3 className="text-lg font-bold">Charging slots</h3>
      <p className="mt-2 text-sm text-muted-foreground">Schedules and reservation requests aren’t available yet.</p>
    </section>
  </>;
}

export default function Discovery() {
  const [filter, setFilter] = useState<typeof filters[number][0]>("all");
  const [city, setCity] = useState("");
  const [group, setGroup] = useState<Charger[]>([]);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["discovery"],
    queryFn: () => request<SharedCharger[]>("discovery"),
    gcTime: 0,
    retry: false,
  });
  const shared = isError ? empty : data ?? empty;
  const all = useMemo(() => [...publicStations, ...shared.map(privateCharger)], [shared]);
  const cities = [...new Set(all.map(item => item.city).filter(Boolean))].sort();
  const visible = useMemo(() => {
    const matching = all.filter(item => (filter === "all" || filter === item.kind) && (!city || item.city === city));
    if (origin) matching.sort((a, b) =>
      (distanceKm(origin, a.point) ?? Infinity) - (distanceKm(origin, b.point) ?? Infinity));
    return matching;
  }, [all, filter, origin, city]);
  const selected = visible.filter(item => group.some(row => row.id === item.id));
  const unmapped = visible.filter(item => !item.point).length;

  function locate() {
    if (origin) return setOrigin(null);
    if (!navigator.geolocation) return setLocationError(true);
    setLocating(true);
    setLocationError(false);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setOrigin([coords.latitude, coords.longitude]);
      setLocating(false);
    }, () => {
      setLocating(false);
      setLocationError(true);
    }, { timeout: 10000, maximumAge: 60000 });
  }

  return <section aria-label="Find a charger" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Charger type" className="flex flex-wrap gap-1 rounded-2xl border bg-card p-1">
        {filters.map(([key, text]) => <button key={key} aria-pressed={filter === key}
          className="rounded-xl px-2 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:px-4 sm:text-sm"
          onClick={() => setFilter(key)}>{text}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={city} onChange={event => setCity(event.target.value)} aria-label="City"
          className="h-9 rounded-xl border bg-card px-2 text-sm">
          <option value="">All cities</option>
          {cities.map(place => <option key={place}>{place}</option>)}
        </select>
        <Button variant="outline" size="sm" className="rounded-xl" disabled={locating} onClick={locate}>
          <LocateFixed />{origin ? "Clear location" : locating ? "Locating…" : "Use my location"}
        </Button>
        <Button size="icon" variant="ghost" disabled={isFetching} onClick={() => refetch()} aria-label="Refresh chargers">
          <RefreshCw className={isFetching ? "animate-spin" : ""} />
        </Button>
      </div>
    </div>
    {locationError && <p role="alert" className="text-sm text-warning">Location unavailable. You can still browse by city.</p>}
    {isError && <p role="alert" className="text-sm text-warning">Private listings couldn’t load. Refresh to retry.</p>}
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1 text-primary"><Zap size={15} />Public</span>
      <span className="inline-flex items-center gap-1 text-sky-300"><House size={15} />Private · city centre only</span>
      <span>{origin ? "Straight-line distances, calculated on this device." : "Use your location for straight-line distances."}</span>
    </div>
    <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(280px,39%)]">
      <ChargingMap items={visible} select={setGroup} />
      <div className="min-w-0 md:flex md:h-[510px] md:flex-col">
        <h2 aria-live="polite" className="mb-3 font-bold">{visible.length} {visible.length === 1 ? "result" : "results"}
          {isFetching ? " · Refreshing…" : unmapped > 0 ? ` · ${unmapped} list only` : ""}</h2>
        {!visible.length && !isFetching && !isError && <p className="rounded-xl border p-5 text-sm text-muted-foreground">
          {filter === "private" ? "No approved chargers shared by hosts match this selection." : "No stations match this selection."}
        </p>}
        <ul aria-label="Charging stations" className="space-y-3 md:overflow-y-auto md:pr-1">
          {visible.map(item => <li key={item.id}>
            <button onClick={() => setGroup([item])} className="w-full space-y-2 rounded-2xl border bg-card p-4 text-left text-sm transition-colors hover:border-primary/60">
              <span className="flex items-center justify-between"><Category item={item} /><ChevronRight size={16} /></span>
              <span className="block font-display font-bold">{item.name}</span>
              <span className="block text-xs text-muted-foreground">{item.city ?? "City not mapped"} · {distanceLabel(item, origin)}</span>
              <span className="block">{item.connector ?? "Connector unknown"} · {item.power ?? "Power unknown"}</span>
              <span className="block text-xs text-muted-foreground">{item.price ?? "Price unknown"} · Availability: {item.availability ?? "unknown"}</span>
            </button>
          </li>)}
        </ul>
      </div>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">
      Public locations: <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors (ODbL)</a>, 29 Dec 2026 snapshot. No live availability feed.
    </p>
    <Sheet open={selected.length > 0} onOpenChange={open => { if (!open) setGroup([]); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {selected.length === 1 && <Details item={selected[0]} origin={origin} />}
        {selected.length > 1 && <>
          <SheetTitle>Choose a charger</SheetTitle>
          <SheetDescription>These chargers share a map marker.</SheetDescription>
          {selected.map(item => <button key={item.id} className="mt-4 block w-full rounded-xl border bg-card p-4 text-left" onClick={() => setGroup([item])}>
            <Category item={item} /><span className="block">{item.name}</span>
            <span className="text-sm text-muted-foreground">{item.connector} · {item.power} · {item.price ?? "Price unknown"}</span>
          </button>)}
        </>}
      </SheetContent>
    </Sheet>
  </section>;
}
