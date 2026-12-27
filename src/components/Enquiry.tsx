import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const result = z.object({ category: z.enum(["Charging", "Pricing", "Support"]) });

export function Enquiry() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [category, setCategory] = useState("");
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !message.trim()) return;
    setPending(true);
    setCategory("");
    setFailed(false);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.trim() }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Enquiry failed");
      setCategory(result.parse(await response.json()).category);
    } catch {
      setFailed(true);
    } finally {
      clearTimeout(timeout);
      setPending(false);
    }
  }

  return (
    <section id="enquiry" className="scroll-mt-16 px-6 py-16" aria-labelledby="enquiry-title">
      <div className="mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2">
        <div>
          <h2 id="enquiry-title" className="text-3xl font-bold sm:text-5xl">
            Ask <span className="text-primary">VidyutGo</span>
          </h2>
          <p className="mt-4 max-w-md text-muted-foreground">
            Try a sample question and see how our local AI sorts it into Charging, Pricing or Support.
          </p>
        </div>
        <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-6 card-shadow">
          <label htmlFor="message" className="font-display text-xl font-bold">Your enquiry</label>
          <p id="demo-note" className="mt-1 text-sm text-muted-foreground">
            Demo only. Use dummy data. No ticket will be created.
          </p>
          <Textarea
            id="message" required maxLength={500} rows={4} disabled={pending}
            aria-describedby="demo-note"
            className="my-5 rounded-xl"
            placeholder="Where can I find a fast charger nearby?"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setCategory("");
              setFailed(false);
            }}
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={pending || !message.trim()} className="rounded-full px-6 font-semibold">
              <Send aria-hidden="true" />{pending ? "Classifying…" : "Send enquiry"}
            </Button>
            <span role="status">{category && <>Category: <strong className="text-primary">{category}</strong></>}</span>
          </div>
          {failed && <p role="alert" className="mt-4 text-sm text-warning">
            Couldn’t classify your enquiry. Check the local n8n workflow and try again.
          </p>}
        </form>
      </div>
    </section>
  );
}
