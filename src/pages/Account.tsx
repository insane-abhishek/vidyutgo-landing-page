import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LockKeyhole, PlugZap, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import { request, type Profile } from "@/lib/market";
import DriverDashboard from "@/components/DriverDashboard";
type Details = {
  title: string; city: string; site: string;
  connector: string; power: number; price: number;
};
type Listing = Details & {
  id: string; status: "draft" | "pending" | "approved" | "rejected"; reason: string | null; discoverable: boolean;
};
type Submission = Details & { submission_id: string; submitted_at: string; host_name: string };

const panel = "rounded-3xl border border-border bg-card p-6 sm:p-8 card-shadow";
const field = "grid gap-2 text-sm font-medium";
const select = "h-10 w-full rounded-md border border-input bg-background px-3";

const sessionChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("market-session");

function ChargerDetails({ item }: { item: Details }) {
  return <>
    <h3 className="text-xl font-bold">{item.title}</h3>
    <p className="mt-2 text-muted-foreground">{item.city} · {item.site}</p>
    <p className="mt-4">{item.connector} · {item.power} kW · ₹{item.price.toFixed(2)}/kWh</p>
  </>;
}

function ReviewCard({ item, busy, decide }: {
  item: Submission;
  busy: boolean;
  decide: (decision: "approved" | "rejected", reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return <article className={`${panel} min-w-0 break-words`}>
    <p className="mb-4 text-sm text-primary">Host: {item.host_name} · {new Date(item.submitted_at).toLocaleString()}</p>
    <ChargerDetails item={item} />
    <label className={`${field} mt-5`}>Decision reason (visible to the host)
      <textarea className="rounded-lg border bg-background p-3" rows={3} maxLength={500}
        value={reason} disabled={busy} onChange={event => setReason(event.target.value)}
        placeholder="Explain your decision without personal details." />
    </label>
    <div className="mt-4 flex flex-wrap gap-2">
      <Button disabled={busy || !reason.trim()} onClick={() => decide("approved", reason.trim())}>Approve</Button>
      <Button disabled={busy || !reason.trim()} variant="outline" onClick={() => decide("rejected", reason.trim())}>Reject</Button>
    </div>
  </article>;
}

function ListingForm({ item, save, cancel, busy }: {
  item: Listing | null;
  save: (data: Details) => void;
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
    {item?.status === "approved" && <p className="mt-3 text-warning">Changing any detail returns this charger to draft for a new review.</p>}
    {item?.status === "rejected" && <p className="mt-3 break-words text-warning">Reviewer feedback: {item.reason}</p>}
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
  const [driving, setDriving] = useState(false);
  const [list, setList] = useState<Listing[]>([]);
  const [queue, setQueue] = useState<Submission[]>([]);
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
    setQueue(user?.can_review ? await request<Submission[]>("reviews") : []);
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
  function submit(item: Listing) {
    void run(async () => {
      const updated = await request<Listing>(`listings/${item.id}/submit`, "POST", {});
      setList(list.map(row => row.id === item.id ? updated : row));
    });
  }
  function visibility(item: Listing) {
    void run(async () => {
      const updated = await request<Listing>(`listings/${item.id}/visibility`, "PUT", { discoverable: !item.discoverable });
      setList(list.map(row => row.id === item.id ? updated : row));
    });
  }
  function decide(id: string, decision: "approved" | "rejected", reason: string) {
    void run(async () => {
      await request(`reviews/${id}`, "POST", { decision, reason });
      setQueue(queue.filter(row => row.submission_id !== id));
    });
  }
  function save(data: Details) {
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

  function logout() {
    void run(async () => {
      await request("logout", "POST", {});
      sessionChannel?.postMessage("changed");
      setProfile(null);
      setDriving(false);
      setSignup(false);
      setList([]);
      setQueue([]);
      setEditing(undefined);
    });
  }

  if (profile && !profile.can_review && (!profile.can_host || driving)) {
    return <DriverDashboard profile={profile} logout={logout} busy={busy} error={error}
      rename={name => setProfile({ ...profile, name })}
      host={() => { setDriving(false); void run(load); }} />;
  }

  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,hsl(145_70%_11%),transparent_60%)] px-5 pb-16">
    <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 py-6">
      <Link to="/" className="font-display text-xl font-bold">Vidyut<span className="text-primary">Go</span></Link>
      {profile && <div className="flex gap-2">
        {profile.can_host && profile.can_drive && <Button disabled={busy || editing !== undefined} variant="ghost"
          onClick={() => { setError(""); setDriving(true); }}>Driver view</Button>}
        <Button disabled={busy} variant="outline" className="rounded-full" onClick={logout}>Log out</Button>
      </div>}
    </nav>
    <div className={`mx-auto mt-10 space-y-6 ${profile ? "max-w-5xl" : "max-w-md"}`}>
      {error && <p role="alert" className="text-warning">{error}</p>}
      {profile === undefined ? (error
        ? <Button disabled={busy} onClick={() => run(load)}>Retry</Button>
        : <p role="status">Loading account…</p>)
        : !profile ? <form className={panel} onSubmit={authenticate}>
          <PlugZap className="mb-5 size-9 text-primary" />
          <h1 className="text-3xl font-bold">{signup ? "Create account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Development preview · Use a test email and a unique test password.</p>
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
          <p className="text-sm font-medium text-primary">{profile.can_review ? "Admin · Local review" : profile.can_host ? "Driver + host" : "Driver"}</p>
          <h1 className="break-words text-4xl font-bold sm:text-5xl">Welcome, {profile.name}</h1>
          {(profile.can_host || profile.can_review) && <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" />Development review only. Approval does not verify host identity or charger safety. Hosts choose whether to share approved chargers.
          </p>}
          {profile.can_review ? <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-bold">Pending submissions · {queue.length}</h2>
              <Button disabled={busy} variant="outline" onClick={() => run(load)}>Refresh queue</Button>
            </div>
            {!queue.length ? <p className={panel}>No chargers awaiting review.</p> :
              <div className="grid gap-5 md:grid-cols-2">
                {queue.map(item => <ReviewCard key={item.submission_id} item={item} busy={busy}
                  decide={(decision, reason) => decide(item.submission_id, decision, reason)} />)}
              </div>}
          </> : <>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6">
              <h2 className="text-2xl font-bold">My chargers · {list.length}</h2>
              {editing === undefined && <div className="flex flex-wrap gap-2">
                <Button disabled={busy} variant="outline" onClick={() => run(load)}>Refresh status</Button>
                <Button disabled={busy} className="rounded-full" onClick={() => setEditing(null)}><Plus />Add charger</Button>
              </div>}
            </div>
            <p className="text-sm text-muted-foreground">Submitting shares your display name and charger details with local reviewers. Keep addresses and identity documents out of submissions.</p>
            {editing !== undefined
              ? <ListingForm item={editing} busy={busy} save={save} cancel={() => { setEditing(undefined); setError(""); }} />
              : !list.length ? <div className={panel}>Add your first home or workplace charger to get started.</div>
              : <div className="grid gap-5 md:grid-cols-2">
                {list.map(item => <article key={item.id} className={`${panel} min-w-0 break-words`}>
                  <div className="mb-4 flex items-center justify-between">
                    <PlugZap className="text-primary" />
                    <span role="status" className={`rounded-full border px-3 py-1 text-sm capitalize ${item.status === "approved" ? "text-primary" : item.status === "rejected" ? "text-warning" : ""}`}>{item.status}</span>
                  </div>
                  <ChargerDetails item={item} />
                  {item.reason && <p className="mt-4 text-sm">Reviewer feedback: {item.reason}</p>}
                  {item.status === "approved" && <div className="mt-4 rounded-xl border bg-background/50 p-4 text-sm">
                    <p className="font-semibold">{item.discoverable ? "Visible to drivers" : "Hidden from discovery"}</p>
                    <p className="my-2 text-muted-foreground">Share the city, site type, connector, power and price only. Your name and charger nickname stay private. Editing details hides the listing.</p>
                    <Button disabled={busy} size="sm" variant={item.discoverable ? "outline" : "default"} onClick={() => visibility(item)}>
                      {item.discoverable ? "Hide from drivers" : "Show in discovery"}
                    </Button>
                  </div>}
                  {item.status === "pending" && <p className="mt-4 text-sm text-muted-foreground">Editing is locked during review.</p>}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {(item.status === "draft" || item.status === "rejected") &&
                      <Button disabled={busy} onClick={() => submit(item)}>{item.status === "draft" ? "Submit for review" : "Resubmit"}</Button>}
                    {item.status !== "pending" && <Button disabled={busy} variant="outline" onClick={() => setEditing(item)}>Edit</Button>}
                    <Button disabled={busy} variant="ghost" onClick={() => remove(item)}>Remove</Button>
                  </div>
                </article>)}
              </div>}
          </>}
        </>}
    </div>
  </main>;
}
