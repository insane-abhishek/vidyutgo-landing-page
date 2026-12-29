import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, BatteryCharging, CalendarDays, CarFront, ChevronRight, Compass,
  Heart, House, LogOut, PlugZap, Plus, UserRound, Zap,
} from "lucide-react";
import { request, type Profile } from "@/lib/market";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const Discovery = lazy(() => import("./Discovery"));

type Vehicle = { id: string; model: string; battery: number; connector: string };
type Props = {
  profile: Profile;
  rename: (name: string) => void;
  host: () => void;
  logout: () => void;
  busy: boolean;
  error: string;
};
const navigation = [
  { label: "Home", Icon: House },
  { label: "Explore", Icon: Compass },
  { label: "Vehicles", Icon: CarFront },
  { label: "Bookings", Icon: CalendarDays },
  { label: "Saved", Icon: Heart },
  { label: "Profile", Icon: UserRound },
] as const;
type Page = typeof navigation[number]["label"];
const upcoming = {
  Bookings: "Booking requests aren’t available yet. Your future charging reservations will appear here.",
  Saved: "Saving favourite chargers is planned for a future release.",
};
const card = "rounded-2xl border border-border bg-card p-5 sm:p-6";
const label = "grid gap-2 text-sm font-medium";

function VehicleForm({ item, disabled, cancel, save }: {
  item: Vehicle | null;
  disabled: boolean;
  cancel: () => void;
  save: (details: Omit<Vehicle, "id">) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      model: String(data.get("model")).trim(),
      battery: Number(data.get("battery")),
      connector: String(data.get("connector")),
    });
  }
  return <form onSubmit={submit} className={card}>
    <h2 className="text-xl font-bold">{item ? "Edit vehicle" : "Add a vehicle"}</h2>
    <p className="mt-2 text-sm text-muted-foreground">Only you can see these details. Leave out your registration number.</p>
    <fieldset disabled={disabled} className="mt-6 grid gap-5 sm:grid-cols-2">
      <label className={`${label} sm:col-span-2`}>Make and model
        <Input name="model" defaultValue={item?.model} required minLength={2} maxLength={64} placeholder="e.g. Tata Nexon EV" />
      </label>
      <label className={label}>Battery capacity (kWh)
        <Input name="battery" defaultValue={item?.battery} type="number" min="0.1" max="999" step="0.01" required placeholder="e.g. 40.5" />
      </label>
      <label className={label}>Preferred connector
        <select name="connector" required defaultValue={item?.connector ?? ""} className="h-10 rounded-md border bg-background px-3">
          <option value="" disabled>Select a connector</option>
          <option>Type 2</option><option>CCS2</option><option>CHAdeMO</option><option>Bharat AC-001</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button className="rounded-full" type="submit">Save vehicle</Button>
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
      </div>
    </fieldset>
  </form>;
}

export default function DriverDashboard({ profile, rename, host, logout, busy, error }: Props) {
  const [page, setPage] = useState<Page>("Home");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [editing, setEditing] = useState<Vehicle | null>();
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const disabled = busy || pending;
  const primary = vehicles[0];

  const clearFeedback = useCallback(() => {
    setProblem("");
    setMessage("");
  }, []);
  const run = useCallback(async (action: () => Promise<void>) => {
    clearFeedback();
    setPending(true);
    try {
      await action();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setPending(false);
    }
  }, [clearFeedback]);
  const load = useCallback(() => {
    void run(async () => {
      setFailed(true);
      setVehicles(await request<Vehicle[]>("vehicles"));
      setFailed(false);
    });
  }, [run]);
  useEffect(() => { load(); }, [load]);

  function go(next: Page) {
    setPage(next);
    setEditing(undefined);
    clearFeedback();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function add() {
    go("Vehicles");
    setEditing(null);
  }
  function change(path: string, method: string, notice: string, body = {}) {
    void run(async () => {
      setVehicles(await request<Vehicle[]>(`vehicles${path}`, method, body));
      setEditing(undefined);
      setMessage(notice);
    });
  }
  function updateName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    void run(async () => {
      const updated = await request<{ name: string }>("me", "PUT", { name });
      rename(updated.name);
      setMessage("Display name saved.");
    });
  }
  const initials = profile.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const current = navigation.find(entry => entry.label === page);

  return <div className="driver-shell min-h-screen bg-background">
    <header className="border-b border-white/10 bg-background/70">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 sm:px-8">
        <Link to="/" className="mr-auto flex items-center font-display text-xl font-bold tracking-tight"><Zap className="mr-1 size-6 fill-primary text-primary drop-shadow-[0_0_8px_#00ff9980]" />Vidyut<span className="text-primary">Go</span></Link>
        {profile.can_host && <Button size="sm" variant="outline" className="rounded-full" disabled={disabled} onClick={host}>Host view</Button>}
        <button aria-label="Open profile" disabled={disabled} onClick={() => go("Profile")}
          className="grid size-10 place-items-center rounded-full border border-primary/30 bg-primary/10 text-sm font-bold text-primary">{initials}</button>
        <Button variant="ghost" size="sm" disabled={disabled} onClick={logout} aria-label="Log out">
          <LogOut /><span className="hidden sm:inline">Log out</span>
        </Button>
      </div>
    </header>
    <div className="mx-auto grid max-w-7xl gap-8 px-4 pb-28 pt-7 sm:px-8 lg:grid-cols-[190px_minmax(0,1fr)] lg:py-12">
      <nav aria-label="Driver navigation" className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t bg-background px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:sticky lg:top-8 lg:flex-col lg:justify-start lg:gap-2 lg:self-start lg:border-none lg:bg-transparent lg:p-0">
        <p className="mb-4 hidden px-4 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground lg:block">Driver menu</p>
        {navigation.map(({ label, Icon }) => <button key={label} disabled={disabled} onClick={() => go(label)}
          aria-current={page === label ? "page" : undefined}
          className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors sm:text-xs lg:flex-row lg:gap-3 lg:px-4 lg:py-3 lg:text-sm ${
            page === label ? "bg-gradient-to-r from-primary/20 to-primary/5 text-primary lg:shadow-[inset_3px_0_0_hsl(var(--primary))]" : "text-muted-foreground hover:bg-card hover:text-foreground"}`}>
          <Icon className="size-5" />{label}
        </button>)}
      </nav>
      <main className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 break-words text-3xl font-bold sm:text-4xl">
          {page === "Home" ? <>Welcome, <span className="text-primary">{profile.name}</span></> : page === "Vehicles" ? "My vehicles" : page === "Explore" ? "Find a charger" : page}
        </h1>
        {page === "Home" && <Button className="h-11 rounded-xl px-5 shadow-[0_0_24px_#00ff9526]" onClick={() => go("Explore")}><Compass />Explore chargers<ArrowRight /></Button>}
        </div>
        {(error || problem) && <p role="alert" className="text-warning">{error || problem}</p>}
        {message && <p role="status" className="text-primary">{message}</p>}
        {pending && <p role="status" className="text-sm text-muted-foreground">Updating dashboard…</p>}
        {failed && !pending && <Button onClick={load}>Retry loading vehicles</Button>}
        {page === "Explore" && <Suspense fallback={<p role="status">Loading map…</p>}><Discovery /></Suspense>}
        {!failed && page === "Home" && <>
          <section className="ev-stage relative isolate grid items-center overflow-hidden rounded-3xl border border-primary/30 md:grid-cols-[43%_57%]">
            <div className="min-w-0 px-6 pt-6 sm:px-8 md:py-9">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary"><CarFront className="size-5" />{primary ? "Default vehicle" : "Your garage"}</p>
              <h2 className="mt-5 break-words text-4xl font-bold tracking-tight xl:text-5xl">{primary?.model ?? "Add your first EV"}</h2>
              {primary ? <dl className="mt-6 flex flex-wrap gap-5">
                <div><dt className="flex items-center gap-2 text-xs text-slate-300"><BatteryCharging className="size-4 text-primary" />Capacity</dt>
                  <dd className="mt-1 font-display text-xl font-bold">{primary.battery} kWh</dd></div>
                <div><dt className="flex items-center gap-2 text-xs text-slate-300"><PlugZap className="size-4 text-cyan-300" />Preferred plug</dt>
                  <dd className="mt-1 font-display text-xl font-bold">{primary.connector}</dd></div>
              </dl> : <p className="mt-3 text-sm leading-relaxed text-slate-300">Save your battery capacity and preferred connector in your garage.</p>}
              <Button variant={primary ? "outline" : "default"} className="mt-6 rounded-xl border-primary/40 px-5" onClick={primary ? () => go("Vehicles") : add}>
                {primary ? "Manage vehicles" : "Add vehicle"}<ArrowRight />
              </Button>
            </div>
            <img src="/ev-drive.svg" alt="" width="620" height="320" className="w-full" />
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["Bookings", "Saved"] as const).map(section => {
              const Icon = section === "Bookings" ? CalendarDays : Heart;
              return <button key={section} onClick={() => go(section)} className="flex items-center gap-4 rounded-2xl border bg-card/80 p-4 text-left transition-colors hover:border-primary/50">
                <Icon className={`size-10 shrink-0 rounded-xl p-2.5 ${section === "Bookings" ? "bg-cyan-400/10 text-cyan-300" : "bg-primary/10 text-primary"}`} />
                <span className="font-display font-semibold">{section === "Bookings" ? "Upcoming bookings" : "Saved chargers"}
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">Coming soon</span></span>
                <ChevronRight className="ml-auto size-5 text-muted-foreground" />
              </button>;
            })}
          </div>
        </>}
        {!failed && page === "Vehicles" && (editing !== undefined
          ? <VehicleForm item={editing} disabled={disabled} cancel={() => go("Vehicles")} save={details =>
            change(editing ? `/${editing.id}` : "", editing ? "PUT" : "POST", "Vehicle saved.", details)} />
          : <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">{primary ? "Choose a default vehicle for your dashboard." : "Your garage is empty."}</p>
              <Button className="rounded-full" disabled={disabled} onClick={add}><Plus />Add vehicle</Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {vehicles.map(item => <article className={`${card} min-w-0`} key={item.id}>
                <div className="flex justify-between text-primary"><CarFront />{primary.id === item.id && <span className="text-sm">Default</span>}</div>
                <h2 className="my-4 break-words text-xl font-bold">{item.model}</h2>
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><BatteryCharging className="size-4" />{item.battery} kWh <PlugZap className="ml-3 size-4" />{item.connector}</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {primary.id !== item.id && <Button size="sm" disabled={disabled} onClick={() => change(`/${item.id}/default`, "POST", "Default vehicle updated.")}>Set default</Button>}
                  <Button size="sm" disabled={disabled} variant="outline" onClick={() => { clearFeedback(); setEditing(item); }}>Edit</Button>
                  <Button size="sm" disabled={disabled} variant="ghost" onClick={() => {
                    if (window.confirm(`Remove ${item.model} from your garage?`)) change(`/${item.id}`, "DELETE", "Vehicle removed.");
                  }}>Remove</Button>
                </div>
              </article>)}
            </div>
          </>)}
        {page === "Profile" && <form onSubmit={updateName} className={`${card} max-w-xl space-y-5`}>
          <h2 className="text-xl font-bold">Driver profile</h2>
          <label className={label}>Display name<Input key={profile.name} name="name" defaultValue={profile.name} required maxLength={60} /></label>
          {profile.can_host && <p className="text-sm text-muted-foreground">Reviewers see this name on charger submissions. You can change it when no review is pending.</p>}
          <Button type="submit" disabled={disabled} className="rounded-full">Save changes</Button>
          <p className="break-all text-xs text-muted-foreground">Account ID: {profile.id}</p>
        </form>}
        {page in upcoming && <section className={`${card} text-center`}>
          <current.Icon className="mx-auto mb-4 size-8 text-primary" />
          <p className="mx-auto max-w-md text-muted-foreground">{upcoming[page as keyof typeof upcoming]}</p>
          <Button variant="outline" className="mt-6 rounded-full" onClick={() => go("Home")}>Back home</Button>
        </section>}
      </main>
    </div>
  </div>;
}
