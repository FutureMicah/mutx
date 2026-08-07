import { useEffect, useRef, useState } from "react";
import { Gauge, Timer, Flame } from "lucide-react";

/** Real-time call-time usage meter: segmented ring + tick bar + live burn rate.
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

  const SEGMENTS = 48;
  const filled = Math.round(SEGMENTS * pctLeft);

  return (
    <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><Gauge className="h-3 w-3" /> Usage · {planLabel}</span>
        <span className="inline-flex items-center gap-2 font-mono normal-case">
          {live && <span className="inline-flex items-center gap-1 text-cyan-glow"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-glow" /> live</span>}
          <span className={low ? "text-amber-300" : "text-foreground"}>{(pctLeft * 100).toFixed(1)}% left</span>
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        {/* Segmented ring — one tick per segment, lit up to the remaining share */}
        <div className="relative h-[112px] w-[112px] shrink-0">
          <svg viewBox="0 0 112 112" className="h-full w-full">
            {Array.from({ length: SEGMENTS }).map((_, i) => {
              const on = i < filled;
              const angle = (i / SEGMENTS) * 360 - 90;
              return (
                <line
                  key={i}
                  x1="56" y1="12" x2="56" y2="22"
                  transform={`rotate(${angle + 90} 56 56)`}
                  strokeWidth="4"
                  strokeLinecap="round"
                  stroke={on ? (low ? "oklch(0.75 0.18 55)" : "oklch(0.82 0.16 210)") : "oklch(1 0 0 / 0.08)"}
                  style={{
                    transition: "stroke 250ms linear",
                    filter: on && live ? "drop-shadow(0 0 4px oklch(0.82 0.16 210 / 0.6))" : undefined,
                  }}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <div className="font-mono text-lg leading-none">{fmt(remaining)}</div>
            <div className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground">left</div>
          </div>
        </div>

        <div className="min-w-[180px] flex-1">
          {/* Tick bar */}
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className={`h-full rounded-full ${low ? "bg-gradient-to-r from-amber-400 to-destructive" : "bg-gradient-to-r from-primary to-accent"}`}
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
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{fmt(usedSeconds)}</dd>
            </div>
            <div>
              <dt>capacity</dt>
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{capacitySeconds >= 99999 * 60 ? "∞" : fmt(capacitySeconds)}</dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1"><Flame className="h-3 w-3" /> burn</dt>
              <dd className="mt-0.5 font-mono text-xs normal-case text-foreground">{rate}s/min</dd>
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

function fmt(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
