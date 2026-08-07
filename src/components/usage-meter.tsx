import { useEffect, useRef, useState } from "react";
import { Gauge, Timer, Flame } from "lucide-react";

/** Real-time call-time usage meter: segmented ring + tick bar + live burn rate.
 *  Purely presentational — parent owns the seconds accounting. */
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

  // Live burn rate (seconds consumed per minute over the last 60s window)
  const [rate, setRate] = useState(0);
  const windowRef = useRef<Array<{ t: number; used: number }>>([]);
  useEffect(() => {
    const now = Date.now();
    const w = [...windowRef.current, { t: now, used: usedSeconds }].filter((s) => now - s.t < 60_000);
    windowRef.current = w;
    if (w.length > 1) {
      const dt = (w[w.length - 1].t - w[0].t) / 1000;
      const du = w[w.length - 1].used - w[0].used;
      setRate(dt > 0 ? Math.min(60, Math.round((du / dt) * 60)) : 0);
    }
  }, [usedSeconds]);

  const R = 44;
  const C = 2 * Math.PI * R;
  const SEGMENTS = 48;
  const filled = Math.round(SEGMENTS * pctLeft);

  return (
    <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><Gauge className="h-3 w-3" /> Usage · {planLabel}</span>
        <span className="inline-flex items-center gap-2 font-mono normal-case">
          {live && <span className="inline-flex items-center gap-1 text-cyan-glow"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-glow" /> live</span>}
          <span className={low ? "text-amber-300" : "text-foreground"}>{(pctLeft * 100).toFixed(1)}% left</span>
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        {/* Segmented ring */}
        <div className="relative h-[112px] w-[112px] shrink-0">
          <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
            <circle cx="56" cy="56" r={R} fill="none" stroke="oklch(1 0 0 / 0.07)" strokeWidth="8" />
            <circle
              cx="56" cy="56" r={R} fill="none" strokeWidth="8" strokeLinecap="butt"
              stroke={low ? "oklch(0.78 0.16 70)" : "oklch(0.82 0.16 210)"}
              strokeDasharray={`${(C / SEGMENTS) * 0.62} ${(C / SEGMENTS) * 0.38}`}
              style={{
                strokeDashoffset: 0,
                clipPath: "none",
                opacity: 1,
                transition: "stroke 300ms linear",
                strokeDasharray: `${(C / SEGMENTS) * 0.62} ${(C / SEGMENTS) * 0.38}`,
              }}
              pathLength={SEGMENTS}
              strokeDashoffset={0}
              // draw only the filled arc using a second mask circle below
              opacity={0.18}
            />
            <circle
              cx="56" cy="56" r={R} fill="none" strokeWidth="8" strokeLinecap="butt"
              stroke={low ? "oklch(0.72 0.19 40)" : "oklch(0.82 0.16 210)"}
              pathLength={SEGMENTS}
              strokeDasharray={`${0.62} ${0.38}`}
              strokeDashoffset={0}
              style={{
                clipPath: undefined,
                transition: "stroke-dasharray 400ms linear",
                filter: live ? "drop-shadow(0 0 6px oklch(0.82 0.16 210 / 0.55))" : undefined,
              }}
              // reveal only `filled` segments via a dash pattern trick
              strokeOpacity={1}
              d={undefined}
              transform={undefined}
              {...{ "stroke-dasharray": `${0.62} ${0.38}`, }}
              clipPath={undefined}
              mask={undefined}
              pointerEvents="none"
              // hide the unfilled tail
              strokeMiterlimit={1}
              // trick: shorten with a wedge overlay drawn after
            />
            <circle
              cx="56" cy="56" r={R} fill="none" strokeWidth="9"
              stroke="var(--color-background, #060b18)"
              pathLength={SEGMENTS}
              strokeDasharray={`${SEGMENTS - filled} ${filled}`}
              strokeDashoffset={-filled}
              style={{ transition: "stroke-dasharray 400ms linear, stroke-dashoffset 400ms linear" }}
            />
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
