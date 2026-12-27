import { useEffect, useState } from "react";
import { Reveal } from "@/components/Reveal";
import { PhoneMockup } from "@/components/PhoneMockup";
import { Enquiry } from "@/components/Enquiry";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  WalletCards,
  Smartphone,
  Zap,
  IndianRupee,
  ScanLine,
  Search,
  CalendarCheck,
  BatteryCharging,
} from "lucide-react";

const Logo = ({ className = "" }: { className?: string }) => (
  <span className={`font-display font-bold text-xl tracking-tight ${className}`}>
    Vidyut<span className="text-primary">Go</span>
  </span>
);

const Navbar = () => {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        scrolled
          ? "backdrop-blur-xl bg-background/70 border-b border-border"
          : "bg-transparent"
      }`}
    >
      <nav className="max-w-7xl mx-auto flex items-center justify-between px-6 h-16">
        <Logo />
        <Button asChild variant="outline" className="border-primary/60 text-primary hover:bg-primary hover:text-primary-foreground rounded-full px-5">
          <a href="#enquiry">Enquire now</a>
        </Button>
      </nav>
    </header>
  );
};

const Hero = () => (
  <section className="relative pt-36 pb-24 overflow-hidden">
    {/* glow orbs */}
    <div className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute left-1/2 top-40 -translate-x-1/2 h-[520px] w-[520px] rounded-full bg-primary/25 blur-[140px] animate-pulse-glow" />
      <div className="absolute inset-0 hairline-grid opacity-[0.07]" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-background to-transparent" />
    </div>

    <div className="max-w-6xl mx-auto px-6 text-center">
      <Reveal>
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-1.5 text-xs text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />
          Prototype · Simulated stations, sessions and prices
        </span>
      </Reveal>

      <Reveal delay={80}>
        <h1 className="mt-6 font-display font-bold text-5xl sm:text-6xl md:text-7xl leading-[1.05] text-glow">
          Charge Smarter.
          <br />
          Drive Further.
        </h1>
      </Reveal>

      <Reveal delay={160}>
        <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto">
          A marketplace for public and private EV chargers.
          <br className="hidden sm:block" />
          Create an account or manage your private charger listings.
        </p>
      </Reveal>

      <Reveal delay={240}>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button
            size="lg"
            asChild className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-7 h-12 font-semibold shadow-[0_0_40px_-5px_hsl(var(--primary)/0.6)]"
          >
            <a href="/account">My account</a>
          </Button>
          <Button
            size="lg"
            variant="outline"
            asChild className="rounded-full px-7 h-12 border-border bg-card/60 hover:bg-card text-foreground"
          >
            <a href="#how">See How It Works</a>
          </Button>
        </div>
      </Reveal>

      <Reveal delay={320}>
        <p className="mt-8 text-sm text-muted-foreground flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span><span className="text-foreground font-medium">94%</span> uptime</span>
          <span className="text-border">·</span>
          <span><span className="text-foreground font-medium">₹0.82/km</span></span>
          <span className="text-border">·</span>
          <span><span className="text-foreground font-medium">500+</span> stations</span>
          <span className="text-border">·</span>
          <span>Bangalore</span>
        </p>
      </Reveal>

      <Reveal delay={420}>
        <div className="mt-16">
          <PhoneMockup />
        </div>
      </Reveal>
    </div>
  </section>
);

const ProblemCard = ({
  icon, title, desc, accent,
}: { icon: ReactNode; title: string; desc: string; accent: "red" | "yellow" | "blue" }) => {
  const borderColor =
    accent === "red" ? "before:bg-destructive"
    : accent === "yellow" ? "before:bg-warning"
    : "before:bg-primary";
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-card p-7 card-shadow before:absolute before:left-0 before:top-0 before:h-full before:w-[3px] ${borderColor}`}>
      <div className="h-11 w-11 rounded-xl bg-background border border-border flex items-center justify-center text-foreground/90">
        {icon}
      </div>
      <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
      <p className="mt-2 text-muted-foreground leading-relaxed">{desc}</p>
    </div>
  );
};

import type { ReactNode } from "react";

const Problem = () => (
  <section className="py-20 px-6">
    <div className="max-w-6xl mx-auto">
      <Reveal>
        <h2 className="font-display font-bold text-3xl sm:text-5xl text-center max-w-3xl mx-auto">
          Why EV charging is broken today
        </h2>
      </Reveal>
      <div className="mt-14 grid md:grid-cols-3 gap-5">
        <Reveal delay={0}>
          <ProblemCard
            accent="red"
            icon={<AlertCircle className="h-5 w-5 text-destructive" />}
            title="Broken Chargers"
            desc="19% of sessions fail. You arrive, it doesn't work."
          />
        </Reveal>
        <Reveal delay={120}>
          <ProblemCard
            accent="yellow"
            icon={<WalletCards className="h-5 w-5 text-warning" />}
            title="Hidden Costs"
            desc="Nobody knows what they'll pay until it's over."
          />
        </Reveal>
        <Reveal delay={240}>
          <ProblemCard
            accent="blue"
            icon={<Smartphone className="h-5 w-5 text-foreground" />}
            title="5 Different Apps"
            desc="72% of EV owners juggle multiple charging networks."
          />
        </Reveal>
      </div>
    </div>
  </section>
);

const Feature = ({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) => (
  <div className="rounded-2xl border border-border bg-card p-7 card-shadow group hover:border-primary/50 transition-colors">
    <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
      {icon}
    </div>
    <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
    <p className="mt-2 text-muted-foreground leading-relaxed">{desc}</p>
  </div>
);

const Solution = () => (
  <section className="py-20 px-6">
    <div className="max-w-6xl mx-auto">
      <Reveal>
        <h2 className="font-display font-bold text-3xl sm:text-5xl text-center max-w-3xl mx-auto">
          One app that fixes <span className="text-primary">all three</span>
        </h2>
      </Reveal>
      <div className="mt-14 grid md:grid-cols-3 gap-5">
        <Reveal delay={0}>
          <Feature
            icon={<Zap className="h-6 w-6" />}
            title="Live Reliability Score"
            desc="Every station rated by uptime history. Green means go. Always."
          />
        </Reveal>
        <Reveal delay={120}>
          <Feature
            icon={<IndianRupee className="h-6 w-6" />}
            title="Price Before You Plug"
            desc="See exact cost before charging starts. No surprises, ever."
          />
        </Reveal>
        <Reveal delay={240}>
          <Feature
            icon={<ScanLine className="h-6 w-6" />}
            title="ChargePASS — One ID"
            desc="A proposed single QR pass across participating networks."
          />
        </Reveal>
      </div>
    </div>
  </section>
);

const PetrolCompare = () => (
  <section className="py-24 px-6">
    <div className="max-w-6xl mx-auto rounded-3xl bg-emerald-grad border border-primary/30 relative overflow-hidden card-shadow">
      <div className="absolute -top-32 -right-32 h-[400px] w-[400px] rounded-full bg-primary/30 blur-[120px]" />
      <div className="absolute -bottom-32 -left-32 h-[400px] w-[400px] rounded-full bg-primary/20 blur-[120px]" />
      <div className="relative px-6 sm:px-12 py-20 text-center">
        <Reveal>
          <p className="font-display text-2xl sm:text-3xl text-foreground/90">
            Driving on electricity costs
          </p>
        </Reveal>
        <Reveal delay={120}>
          <p className="mt-6 font-display font-bold text-7xl sm:text-9xl text-glow leading-none">
            ₹0.82<span className="text-3xl sm:text-5xl text-primary/80 font-semibold">/km</span>
          </p>
        </Reveal>
        <Reveal delay={220}>
          <p className="mt-6 text-lg text-muted-foreground">
            Petrol costs <span className="line-through">₹5.40/km</span> in Bangalore
          </p>
        </Reveal>
        <Reveal delay={300}>
          <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3 font-semibold shadow-[0_0_60px_-10px_hsl(var(--primary))]">
            <BatteryCharging className="h-5 w-5" />
            You save 85% per kilometre
          </div>
        </Reveal>
        <Reveal delay={380}>
          <p className="mt-6 text-xs text-muted-foreground">Based on April 2026 Bangalore fuel prices</p>
        </Reveal>
      </div>
    </div>
  </section>
);

const Step = ({ n, icon, title, desc }: { n: string; icon: ReactNode; title: string; desc: string }) => (
  <div className="relative rounded-2xl border border-border bg-card p-7 card-shadow">
    <div className="flex items-start justify-between">
      <span className="font-display font-bold text-6xl text-primary text-glow leading-none">{n}</span>
      <span className="text-muted-foreground">{icon}</span>
    </div>
    <h3 className="mt-6 font-display text-xl font-bold">{title}</h3>
    <p className="mt-2 text-muted-foreground leading-relaxed">{desc}</p>
  </div>
);

const HowItWorks = () => (
  <section id="how" className="py-20 px-6">
    <div className="max-w-6xl mx-auto">
      <Reveal>
        <h2 className="font-display font-bold text-3xl sm:text-5xl text-center">
          Planned charging experience
        </h2>
      </Reveal>
      <div className="mt-14 grid md:grid-cols-3 gap-5">
        <Reveal delay={0}>
          <Step n="01" icon={<Search className="h-5 w-5" />} title="Find"
            desc="Open VidyutGo. See live charger availability and reliability scores near you." />
        </Reveal>
        <Reveal delay={120}>
          <Step n="02" icon={<CalendarCheck className="h-5 w-5" />} title="Book"
            desc="Pick your slot. See exact price upfront. Off-peak slots save you more." />
        </Reveal>
        <Reveal delay={240}>
          <Step n="03" icon={<BatteryCharging className="h-5 w-5" />} title="Charge"
            desc="Scan your ChargePASS QR. Get notified when done. Pay automatically." />
        </Reveal>
      </div>
    </div>
  </section>
);

const Stats = () => {
  const items = [
    { v: "500+", l: "Stations in Bangalore" },
    { v: "94%", l: "Average Uptime" },
    { v: "85%", l: "Savings vs Petrol" },
    { v: "5", l: "Networks on One Pass" },
  ];
  return (
    <section className="py-20 px-6" id="cta">
      <p className="mb-4 text-center text-sm text-muted-foreground">Illustrative network figures · Simulated data</p>
      <div className="max-w-6xl mx-auto rounded-3xl border border-border bg-card card-shadow grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border overflow-hidden">
        {items.map((it, i) => (
          <Reveal key={it.l} delay={i * 100}>
            <div className="px-6 py-10 text-center">
              <p className="font-display font-bold text-4xl sm:text-5xl text-primary text-glow">{it.v}</p>
              <p className="mt-2 text-sm text-muted-foreground">{it.l}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
};

const Footer = () => (
  <footer className="border-t border-border py-12 px-6 mt-10">
    <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between gap-6">
      <div>
        <Logo />
        <p className="mt-2 text-sm text-muted-foreground">
          Built for Bharat. Powered by electricity.
        </p>
      </div>
      <p className="text-sm text-muted-foreground self-end">Made with ⚡ in Bangalore</p>
    </div>
    <p className="max-w-6xl mx-auto mt-8 text-xs text-muted-foreground">
      © 2026 VidyutGo · CELESTAI'26 Design Challenge
    </p>
  </footer>
);

const Index = () => (
  <main className="min-h-screen bg-background text-foreground overflow-x-hidden">
    <h1 className="sr-only">VidyutGo — India's transparent EV charging network</h1>
    <Navbar />
    <Hero />
    <Problem />
    <Solution />
    <PetrolCompare />
    <HowItWorks />
    <Stats />
    <Enquiry />
    <Footer />
  </main>
);

export default Index;
