import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Activity, AlertTriangle } from "lucide-react";
import { pingLatency } from "@/lib/api/ping.functions";

const TARGET_MS = 200;

/** Live end-to-end latency monitor — pings the server every 1s, tracks
 *  round-trip delay, and flags when it goes above the 200 ms target. */
export function LatencyMonitor({ intervalMs = 1000, target = TARGET_MS }: { intervalMs?: number; target?: number }) {
  const ping = useServerFn(pingLatency);
  const [current, setCurrent] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [breaches, setBreaches] = useState(0);
  const [running, setRunning] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => () => { mountedRef.current = false; if (timerRef.current) clearTimeout(timerRef.current); }, []);

  useEffect(() => {
    if (!running) { if (timerRef.current) clearTimeout(timerRef.current); return; }
    let cancelled = false;
    const loop = async () => {
      const t0 = performance.now();
      try {
        await ping({ data: { clientSentAt: Date.now() } });
        const rtt = Math.round(performance.now() - t0);
        if (cancelled || !mountedRef.current) return;
        setErr(null);
        setCurrent(rtt);
        setHistory((h) => [...h.slice(-59), rtt]);
        if (rtt > target) setBreaches((b) => b + 1);
      } catch (e) {
        if (cancelled || !mountedRef.current) return;
        setErr(e instanceof Error ? e.message : "ping failed");
      } finally {
        if (!cancelled && mountedRef.current) timerRef.current = window.setTimeout(loop, intervalMs);
      }
    };
    loop();
    return () => { cancelled = true; if (timerRef.current) clearTimeout(timerRef.current); };
  }, [running, intervalMs, target, ping]);

  const max = Math.max(target * 1.5, ...history, 250);
  const pts = history.length
    ? history.map((v, i) => `${(i / Math.max(history.length - 1, 1)) * 100},${100 - (Math.min(v, max) / max) * 100}`).join(" ")
    : "";
  const avg = history.length ? Math.round(history.reduce((a, b) => a + b, 0) / history.length) : null;
  const worst = history.length ? Math.max(...history) : null;
  const over = current !== null && current > target;

  return (
    <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Activity className="h-3 w-3" /> Live E2E · {current ?? "—"}ms
          {over && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-destructive/20 px-1.5 py-[1px] font-mono normal-case text-destructive"><AlertTriangle className="h-2.5 w-2.5" /> over {target}ms</span>}
        </span>
        <span className="flex items-center gap-2 font-mono normal-case">
          <span className="text-muted-foreground">avg {avg ?? "—"} · max {worst ?? "—"}</span>
          <span className={`rounded-full px-1.5 py-[1px] ${breaches === 0 ? "bg-cyan-glow/10 text-cyan-glow" : "bg-amber-400/15 text-amber-300"}`}>{breaches} breach{breaches === 1 ? "" : "es"}</span>
          <button onClick={() => setRunning((r) => !r)} className="rounded-full bg-white/10 px-2 py-[1px] text-foreground hover:bg-white/20">{running ? "pause" : "resume"}</button>
        </span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-24 w-full">
        <defs>
          <linearGradient id="lat-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.82 0.16 210)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="oklch(0.82 0.16 210)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2="100" y1={100 - (target / max) * 100} y2={100 - (target / max) * 100}
              stroke="oklch(0.7 0.2 15 / 0.55)" strokeWidth="0.6" strokeDasharray="2 2" />
        {pts && <polyline points={`0,100 ${pts} 100,100`} fill="url(#lat-fill)" stroke="none" />}
        {pts && <polyline points={pts} fill="none" stroke="oklch(0.82 0.16 210)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />}
      </svg>
      {err && <p className="mt-1 text-[10px] text-destructive break-words">Ping error: {err}</p>}
    </div>
  );
}
