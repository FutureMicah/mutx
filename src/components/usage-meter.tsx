import { useEffect, useRef, useState } from "react";
import { Gauge, Timer, Flame, Settings2, Check } from "lucide-react";

const PREFS_KEY = "mutex_usage_meter_prefs_v1";

type RingStyle = "segments" | "arc" | "dots";
type Theme = "cyan" | "violet" | "amber" | "mono";
type Metric = "burn" | "eta" | "elapsed";
type Display = "time" | "percent";

type Prefs = { ring: RingStyle; theme: Theme; metric: Metric; display: Display };
const DEFAULTS: Prefs = { ring: "segments", theme: "cyan", metric: "burn", display: "time" };

const THEMES: Record<Theme, { on: string; low: string; bar: string; text: string }> = {
  cyan: { on: "oklch(0.82 0.16 210)", low: "oklch(0.75 0.18 55)", bar: "from-primary to-accent", text: "text-cyan-glow" },
  violet: { on: "oklch(0.72 0.19 295)", low: "oklch(0.75 0.18 55)", bar: "from-violet-400 to-fuchsia-400", text: "text-violet-300" },
  amber: { on: "oklch(0.82 0.16 75)", low: "oklch(0.7 0.2 25)", bar: "from-amber-300 to-orange-400", text: "text-amber-300" },
  mono: { on: "oklch(0.95 0 0)", low: "oklch(0.8 0 0)", bar: "from-white/70 to-white/40", text: "text-foreground" },
};

/** Real-time call-time usage meter: customizable ring + tick bar + live burn rate.
 *  Purely presentational — the parent owns the seconds accounting. */
export function UsageMeter({
  capacitySeconds,
  usedSeconds,
  live,
  planLabel,
  onTopUp,
}: {
  capacitySeconds: number;
  usedSeconds: number;
  live: boolean;
  planLabel: string;
  onTopUp?: () => void;
}) {
  const remaining = Math.max(0, capacitySeconds - usedSeconds);
  const pctUsed = capacitySeconds > 0 ? Math.min(1, usedSeconds / capacitySeconds) : 0;
  const pctLeft = 1 - pctUsed;
  const low = pctLeft < 0.2;

  // Persisted appearance preferences
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [showPrefs, setShowPrefs] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) setPrefs({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) });
    } catch { /* corrupt prefs */ }
  }, []);
  const update = (patch: Partial<Prefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
  };
  const t = THEMES[prefs.theme];
  const strokeOn = low ? t.low : t.on;

  // Live burn rate — seconds consumed per minute over a rolling 60s window
  const [rate, setRate] = useState(0);
  const windowRef = useRef<Array<{ t: number; used: number }>>([]);
  useEffect(() => {
    const now = Date.now();
    const w = [...windowRef.current, { t: now, used: usedSeconds }].filter((s) => now - s.t < 60_000);
    windowRef.current = w;
    if (w.length > 1) {
      const dt = (w[w.length - 1].t - w[0].t) / 1000;
      const du = w[w.length - 1].used - w[0].used;
      setRate(dt > 0 ? Math.min(60, Math.max(0, Math.round((du / dt) * 60))) : 0);
    }
  }, [usedSeconds]);

  const SEGMENTS = prefs.ring === "dots" ? 24 : 48;
  const filled = Math.round(SEGMENTS * pctLeft);
  const R = 44;
  const CIRC = 2 * Math.PI * R;

  const etaMinutes = rate > 0 ? Math.floor(remaining / rate) : null;
  const metric =
    prefs.metric === "burn"
      ? { label: "burn", icon: <Flame className="h-3 w-3" />, value: `${rate}s/min` }
      : prefs.metric === "eta"
        ? { label: "runs out in", icon: <Timer className="h-3 w-3" />, value: etaMinutes === null ? "—" : `${etaMinutes}m` }
        : { label: "elapsed", icon: <Timer className="h-3 w-3" />, value: fmt(usedSeconds) };

  const centerValue = prefs.display === "time" ? fmt(remaining) : `${(pctLeft * 100).toFixed(0)}%`;
  const centerCaption = prefs.display === "time" ? "left" : "of capacity";

  return (
    <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><Gauge className="h-3 w-3" /> Usage · {planLabel}</span>
        <span className="inline-flex items-center gap-2 font-mono normal-case">
          {live && <span className={`inline-flex items-center gap-1 ${t.text}`}><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" /> live</span>}
          <span className={low ? "text-amber-300" : "text-foreground"}>
            {prefs.display === "time" ? `${fmt(remaining)} left` : `${(pctLeft * 100).toFixed(1)}% left`}
          </span>
          <button onClick={() => setShowPrefs((v) => !v)} aria-label="Customize meter"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-[1px] ring-1 ${showPrefs ? "bg-white/15 text-foreground ring-white/20" : "bg-white/[0.06] text-muted-foreground ring-white/10"} hover:bg-white/[0.14]`}>
            <Settings2 className="h-3 w-3" /> customize
          </button>
        </span>
      </div>

      {showPrefs && (
        <div className="mt-3 grid gap-2 rounded-xl bg-background/40 p-2.5 ring-1 ring-white/5 sm:grid-cols-2">
          <PrefRow label="Ring style" value={prefs.ring} options={[["segments", "Segments"], ["arc", "Arc"], ["dots", "Dots"]]} onPick={(v) => update({ ring: v as RingStyle })} />
          <PrefRow label="Theme" value={prefs.theme} options={[["cyan", "Cyan"], ["violet", "Violet"], ["amber", "Amber"], ["mono", "Mono"]]} onPick={(v) => update({ theme: v as Theme })} />
          <PrefRow label="Metric" value={prefs.metric} options={[["burn", "Burn rate"], ["eta", "Runs out in"], ["elapsed", "Elapsed"]]} onPick={(v) => update({ metric: v as Metric })} />
          <PrefRow label="Center readout" value={prefs.display} options={[["time", "Time"], ["percent", "% of capacity"]]} onPick={(v) => update({ display: v as Display })} />
          <div className="sm:col-span-2 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Saved on this device automatically.</span>
            <button onClick={() => { setPrefs(DEFAULTS); try { localStorage.setItem(PREFS_KEY, JSON.stringify(DEFAULTS)); } catch { /* quota */ } }}
              className="rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12]">reset</button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-4">
        {/* Ring visualizer */}
        <div className="relative h-[112px] w-[112px] shrink-0">
          <svg viewBox="0 0 112 112" className="h-full w-full">
            {prefs.ring === "arc" ? (
              <>
                <circle cx="56" cy="56" r={R} fill="none" stroke="oklch(1 0 0 / 0.08)" strokeWidth="7" />
                <circle
                  cx="56" cy="56" r={R} fill="none" stroke={strokeOn} strokeWidth="7" strokeLinecap="round"
                  strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pctLeft)}
                  transform="rotate(-90 56 56)"
                  style={{ transition: "stroke-dashoffset 400ms linear, stroke 250ms linear", filter: live ? `drop-shadow(0 0 5px ${strokeOn})` : undefined }}
                />
              </>
            ) : (
              Array.from({ length: SEGMENTS }).map((_, i) => {
                const on = i < filled;
                const angle = (i / SEGMENTS) * 360;
                const common = {
                  transform: `rotate(${angle} 56 56)`,
                  stroke: on ? strokeOn : "oklch(1 0 0 / 0.08)",
                  style: {
                    transition: "stroke 250ms linear",
                    filter: on && live ? `drop-shadow(0 0 4px ${strokeOn})` : undefined,
                  } as React.CSSProperties,
                };
                return prefs.ring === "dots" ? (
                  <circle key={i} cx="56" cy="14" r="2.6" fill={on ? strokeOn : "oklch(1 0 0 / 0.08)"} transform={common.transform} style={common.style} />
                ) : (
                  <line key={i} x1="56" y1="12" x2="56" y2="22" strokeWidth="4" strokeLinecap="round" {...common} />
                );
              })
            )}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <div className="font-mono text-lg leading-none">{centerValue}</div>
            <div className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground">{centerCaption}</div>
          </div>
        </div>

        <div className="min-w-[180px] flex-1">
          {/* Tick bar */}
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${low ? "from-amber-400 to-destructive" : t.bar}`}
              style={{ width: `${pctLeft * 100}%`, transition: "width 400ms linear" }}
            />
            <div className="pointer-events-none absolute inset-0 flex justify-between px-[2px]">
              {Array.from({ length: 20 }).map((_, i) => (
                <span key={i} className="h-full w-px bg-background/60" />
              ))}
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-3 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <div>
              <dt className="inline-flex items-center gap-1"><Timer className="h-3 w-3" /> used</dt>
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{prefs.display === "percent" ? `${(pctUsed * 100).toFixed(1)}%` : fmt(usedSeconds)}</dd>
            </div>
            <div>
              <dt>capacity</dt>
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{capacitySeconds >= 99999 * 60 ? "∞" : fmt(capacitySeconds)}</dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1">{metric.icon} {metric.label}</dt>
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{metric.value}</dd>
            </div>
          </dl>

          {low && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[10.5px] text-amber-300 ring-1 ring-amber-400/30">
              Under 20% remaining.
              {onTopUp && <button onClick={onTopUp} className="rounded-full bg-amber-400/20 px-2 py-0.5 font-semibold hover:bg-amber-400/30">Top up</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PrefRow({
  label, value, options, onPick,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onPick: (v: string) => void;
}) {
  return (
    <div>
      <div className="text-[9.5px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {options.map(([v, l]) => (
          <button key={v} onClick={() => onPick(v)}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ring-1 ${value === v ? "bg-white/15 text-foreground ring-white/25" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.1]"}`}>
            {value === v && <Check className="h-2.5 w-2.5" />} {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function fmt(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
