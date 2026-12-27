import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LockKeyhole, PlugZap, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Profile = { name: string; can_host: boolean; can_drive: boolean };
type Listing = {
  id: string; title: string; city: string; site: string;
  connector: string; power: number; price: number;
};

async function request<T>(path: string, method = "GET", data?: object): Promise<T> {
  const res = await fetch(`/api/market/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401 && path !== "login") {
    if (path === "me") return null;
    window.location.reload();
    throw new Error("Session expired.");
  }
  if (res.status >= 500) throw new Error("Service unavailable. Check the local API and try again.");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Please try again.");
  return body;
}

const panel = "rounded-3xl border border-border bg-card p-6 sm:p-8 card-shadow";
const field = "grid gap-2 text-sm font-medium";
const select = "h-10 w-full rounded-md border border-input bg-background px-3";

const sessionChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("market-session");

function ListingForm({ item, save, cancel, busy }: {
  item: Listing | null;
  save: (data: Omit<Listing, "id">) => void;
  cancel: () => void;
  busy: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key)).trim();
    save({
      title: get("title"), city: get("city"), site: get("site"), connector: get("connector"),
      price: Number(get("price")), power: Number(get("power")),
    });
  }
  return <form onSubmit={submit} className={panel}>
    <h2 className="text-2xl font-bold">{item ? "Edit charger" : "Add a charger"}</h2>
    <p className="mt-2 text-sm text-muted-foreground">Use a nickname and city only. Leave out street addresses and contact details.</p>
    <fieldset disabled={busy} className="mt-6 grid gap-5 sm:grid-cols-2">
      <label className={field}>Charger nickname
        <Input name="title" required minLength={2} maxLength={64} defaultValue={item?.title} placeholder="Garage AC" />
      </label>
      <label className={field}>City
        <Input name="city" required minLength={2} maxLength={50} defaultValue={item?.city} placeholder="Bengaluru" />
      </label>
      <label className={field}>Site
        <select className={select} name="site" defaultValue={item?.site}>
          <option>Home</option><option>Workplace</option>
        </select>
      </label>
      <label className={field}>Connector
        <select className={select} name="connector" defaultValue={item?.connector}>
          <option>Type 2</option><option>CCS2</option><option>CHAdeMO</option><option>Bharat AC-001</option>
        </select>
      </label>
      <label className={field}>Power (kW)
        <Input type="number" required name="power" step="0.01" min="0.1" max="500" defaultValue={item?.power} placeholder="7.4" />
      </label>
      <label className={field}>Price (₹/kWh)
        <Input type="number" required name="price" step="0.01" min="0" max="999" defaultValue={item?.price} placeholder="14" />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button className="rounded-full" type="submit">{busy ? "Saving…" : "Save charger"}</Button>
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
      </div>
    </fieldset>
  </form>;
}

export default function Account() {
  const [profile, setProfile] = useState<Profile | null>();
  const [signup, setSignup] = useState(false);
  const [list, setList] = useState<Listing[]>([]);
  const [editing, setEditing] = useState<Listing | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  async function load() {
    const user = await request<Profile | null>("me");
    setList(user?.can_host ? await request<Listing[]>("listings") : []);
    setProfile(user);
    setEditing(undefined);
  }
  useEffect(() => {
    void run(load);
    // A new session in another tab changes the cookie for this tab too.
    const reload = () => window.location.reload();
    sessionChannel?.addEventListener("message", reload);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      sessionChannel?.removeEventListener("message", reload);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      await request(signup ? "signup" : "login", "POST", {
        email: data.get("email"), password: data.get("password"),
        ...(signup ? { name: data.get("name"), host: data.has("host") } : {}),
      });
      await load();
      // Notify other tabs only; the current document has already loaded the account.
      sessionChannel?.postMessage("changed");
    });
  }
  function save(data: Omit<Listing, "id">) {
    void run(async () => {
      const result = await request<Listing>(editing ? `listings/${editing.id}` : "listings", editing ? "PUT" : "POST", data);
      setList(editing ? list.map(row => row.id === result.id ? result : row) : [result, ...list]);
      setEditing(undefined);
    });
  }
  function remove(item: Listing) {
    if (!window.confirm(`Remove “${item.title}”? This cannot be undone.`)) return;
    void run(async () => {
      await request(`listings/${item.id}`, "DELETE", {});
      setList(list.filter(row => row.id !== item.id));
    });
  }

  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,hsl(145_70%_11%),transparent_60%)] px-5 pb-16">
    <nav className="mx-auto flex max-w-5xl items-center justify-between py-6">
      <Link to="/" className="font-display text-xl font-bold">Vidyut<span className="text-primary">Go</span></Link>
      {profile && <Button disabled={busy} variant="outline" className="rounded-full" onClick={() => run(async () => {
        await request("logout", "POST", {});
        sessionChannel?.postMessage("changed");
        setProfile(null);
        setSignup(false);
        setList([]);
        setEditing(undefined);
      })}>Log out</Button>}
    </nav>
    <div className={`mx-auto mt-10 space-y-6 ${profile ? "max-w-5xl" : "max-w-md"}`}>
      {error && <p role="alert" className="text-warning">{error}</p>}
      {profile === undefined ? (error
        ? <Button disabled={busy} onClick={() => run(load)}>Retry</Button>
        : <p role="status">Loading account…</p>)
        : !profile ? <form className={panel} onSubmit={authenticate}>
          <PlugZap className="mb-5 size-9 text-primary" />
          <h1 className="text-3xl font-bold">{signup ? "Create account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Local development · Use a test email and a unique test password.</p>
          <fieldset className="mt-6 grid gap-5" disabled={busy}>
            {signup && <label className={field}>Display name<Input name="name" required maxLength={60} autoComplete="nickname" /></label>}
            <label className={field}>Email<Input type="email" name="email" required maxLength={254} autoComplete="email" /></label>
            <label className={field}>Password (12–128 characters)
              <Input type="password" name="password" required minLength={12} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} />
            </label>
            {signup && <label className="flex gap-3 text-sm">
              <input type="checkbox" name="host" className="accent-primary" />Enable hosting alongside my driver profile
            </label>}
            <Button type="submit" className="rounded-full">{busy ? "Please wait…" : signup ? "Create account" : "Log in"}</Button>
            <button type="button" className="text-sm text-primary" onClick={() => { setSignup(!signup); setError(""); }}>
              {signup ? "Already registered? Log in" : "New to VidyutGo? Create account"}
            </button>
          </fieldset>
        </form> : <>
          <p className="text-sm font-medium text-primary">{profile.can_host ? "Driver + host" : "Driver"}</p>
          <h1 className="break-words text-4xl font-bold sm:text-5xl">Welcome, {profile.name}</h1>
          {!profile.can_host ? <div className={panel}>
            <h2 className="text-2xl font-bold">Driver profile</h2>
            <p className="mt-3 text-muted-foreground">Your account is ready. Charger discovery and booking are planned for a future release.</p>
          </div> : <>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6">
              <h2 className="text-2xl font-bold">My chargers · {list.length}</h2>
              {editing === undefined && <Button disabled={busy} className="rounded-full" onClick={() => setEditing(null)}><Plus />Add charger</Button>}
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4 shrink-0" />Private drafts · Only you can see these. Hosting is unverified.</p>
            {editing !== undefined
              ? <ListingForm item={editing} busy={busy} save={save} cancel={() => { setEditing(undefined); setError(""); }} />
              : !list.length ? <div className={panel}>Add your first home or workplace charger to get started.</div>
              : <div className="grid gap-5 md:grid-cols-2">
                {list.map(item => <article key={item.id} className={`${panel} min-w-0 break-words`}>
                  <PlugZap className="mb-4 text-primary" />
                  <h3 className="text-xl font-bold">{item.title}</h3>
                  <p className="mt-2 text-muted-foreground">{item.city} · {item.site}</p>
                  <p className="mt-4">{item.connector} · {item.power} kW · ₹{item.price.toFixed(2)}/kWh</p>
                  <div className="mt-5 flex gap-2">
                    <Button disabled={busy} variant="outline" onClick={() => setEditing(item)}>Edit</Button>
                    <Button disabled={busy} variant="ghost" onClick={() => remove(item)}>Remove</Button>
                  </div>
                </article>)}
              </div>}
          </>}
        </>}
    </div>
  </main>;
}
