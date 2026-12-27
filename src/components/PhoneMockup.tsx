export const PhoneMockup = () => {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const pct = 0.67;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative mx-auto w-[280px] sm:w-[320px]">
      {/* glow */}
      <div className="absolute inset-0 -z-10 blur-3xl opacity-60 bg-primary/30 rounded-[3rem]" />
      <div className="rounded-[2.5rem] border border-border bg-card p-3 card-shadow">
        <div className="rounded-[2rem] bg-background border border-border overflow-hidden aspect-[9/19] flex flex-col">
          {/* notch */}
          <div className="flex justify-center pt-3">
            <div className="h-1.5 w-20 rounded-full bg-border" />
          </div>

          {/* status */}
          <div className="px-6 pt-5 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">9:41</span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />
              Simulated session
            </span>
          </div>

          <div className="px-6 pt-4">
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Charging</p>
            <p className="font-display text-lg font-bold">Ather Grid · Indiranagar</p>
          </div>

          {/* ring */}
          <div className="flex-1 flex items-center justify-center">
            <div className="relative">
              <svg width="200" height="200" viewBox="0 0 200 200">
                <circle cx="100" cy="100" r={radius} fill="none" stroke="hsl(var(--border))" strokeWidth="10" />
                <circle
                  cx="100" cy="100" r={radius} fill="none"
                  stroke="hsl(var(--primary))" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={circumference} strokeDashoffset={offset}
                  transform="rotate(-90 100 100)"
                  style={{ filter: "drop-shadow(0 0 12px hsl(var(--primary) / 0.7))" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-5xl font-bold text-glow">67%</span>
                <span className="text-xs text-muted-foreground mt-1">22 min left</span>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Rate</span>
              <span className="font-medium">₹14.20 / kWh</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Session cost</span>
              <span className="font-medium text-primary">₹186</span>
            </div>
            <div className="mt-3 rounded-xl bg-primary text-primary-foreground py-3 text-center text-sm font-semibold">
              Stop charging · Demo
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
