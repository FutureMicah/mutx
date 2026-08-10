import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Activity, AlertTriangle, Download, Bell, BellOff, Volume2, VolumeX, X, Moon, Play } from "lucide-react";
import { pingLatency } from "@/lib/api/ping.functions";
import { downloadText } from "@/lib/transcript-export";

const TARGET_MS = 200;
const THRESHOLD_KEY = "mutex_latency_threshold_v1";
const ALERTS_KEY = "mutex_latency_alerts_v1";
const SOUND_KEY = "mutex_latency_alert_sound_v1";
const ESCALATION_KEY = "mutex_latency_escalation_v1";
const ALERT_COOLDOWN_MS = 8000;

type Sample = { at: number; rtt: number };
type Escalation = { repeats: number; mode: "toast" | "modal"; quietOn: boolean; quietStart: string; quietEnd: string };
const ESC_DEFAULTS: Escalation = { repeats: 1, mode: "toast", quietOn: false, quietStart: "22:00", quietEnd: "07:00" };

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
/** True when "now" falls inside the quiet-hours window (handles overnight ranges). */
const inQuietHours = (e: Escalation, d = new Date()) => {
  if (!e.quietOn) return false;
  const now = d.getHours() * 60 + d.getMinutes();
  const s = toMinutes(e.quietStart);
  const en = toMinutes(e.quietEnd);
  return s <= en ? now >= s && now < en : now >= s || now < en;
};

/** Live end-to-end latency monitor — pings the server every 1s, charts each
 *  round trip, and logs a timestamp whenever it breaches the threshold. */
export function LatencyMonitor({ intervalMs = 1000, target = TARGET_MS }: { intervalMs?: number; target?: number }) {
  const ping = useServerFn(pingLatency);
  const [threshold, setThreshold] = useState(target);
  const [current, setCurrent] = useState<number | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [breaches, setBreaches] = useState<Sample[]>([]);
  const [running, setRunning] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const thresholdRef = useRef(target);

  // Breach notifications (popup + optional sound)
  const [alertsOn, setAlertsOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [alert, setAlert] = useState<Sample | null>(null);
  const [esc, setEsc] = useState<Escalation>(ESC_DEFAULTS);
  const [quietNow, setQuietNow] = useState(false);
  const alertsRef = useRef(true);
  const soundRef = useRef(true);
  const escRef = useRef<Escalation>(ESC_DEFAULTS);
  const lastAlertRef = useRef(0);
  const dismissRef = useRef<number | null>(null);
  const repeatTimersRef = useRef<number[]>([]);

  const beep = useCallback(() => {
    try {
      const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [880, 660].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = f;
        g.gain.setValueAtTime(0, now + i * 0.14);
        g.gain.linearRampToValueAtTime(0.18, now + i * 0.14 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.12);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + i * 0.14); osc.stop(now + i * 0.14 + 0.13);
      });
      window.setTimeout(() => ctx.close().catch(() => {}), 600);
    } catch { /* audio blocked */ }
  }, []);

  const clearRepeats = useCallback(() => {
    repeatTimersRef.current.forEach((id) => clearTimeout(id));
    repeatTimersRef.current = [];
  }, []);

  const notifyBreach = useCallback((s: Sample) => {
    if (!alertsRef.current) return;
    const e = escRef.current;
    if (inQuietHours(e)) return;
    const now = Date.now();
    if (now - lastAlertRef.current < ALERT_COOLDOWN_MS) return;
    lastAlertRef.current = now;
    setAlert(s);
    if (soundRef.current) beep();
    // Escalation: repeat the sound N-1 extra times, 2s apart
    clearRepeats();
    for (let i = 1; i < Math.max(1, e.repeats); i++) {
      repeatTimersRef.current.push(window.setTimeout(() => { if (soundRef.current) beep(); }, i * 2000));
    }
    if (dismissRef.current) clearTimeout(dismissRef.current);
    // Modal alerts stay until dismissed; toasts auto-hide.
    if (e.mode === "toast") dismissRef.current = window.setTimeout(() => setAlert(null), 6000);
  }, [beep, clearRepeats]);

  const testAlert = useCallback(() => {
    lastAlertRef.current = 0;
    notifyBreach({ at: Date.now(), rtt: thresholdRef.current + 42 });
  }, [notifyBreach]);

  // Persisted, configurable threshold (default 200 ms) + alert prefs
  useEffect(() => {
    const raw = Number(localStorage.getItem(THRESHOLD_KEY));
    if (raw >= 20 && raw <= 2000) { setThreshold(raw); thresholdRef.current = raw; }
    const a = localStorage.getItem(ALERTS_KEY);
    if (a !== null) { const v = a === "1"; setAlertsOn(v); alertsRef.current = v; }
    const s = localStorage.getItem(SOUND_KEY);
    if (s !== null) { const v = s === "1"; setSoundOn(v); soundRef.current = v; }
    try {
      const e = localStorage.getItem(ESCALATION_KEY);
      if (e) { const next = { ...ESC_DEFAULTS, ...(JSON.parse(e) as Partial<Escalation>) }; setEsc(next); escRef.current = next; }
    } catch { /* corrupt prefs */ }
  }, []);
  useEffect(() => {
    thresholdRef.current = threshold;
    try { localStorage.setItem(THRESHOLD_KEY, String(threshold)); } catch { /* quota */ }
  }, [threshold]);
  useEffect(() => {
    alertsRef.current = alertsOn;
    try { localStorage.setItem(ALERTS_KEY, alertsOn ? "1" : "0"); } catch { /* quota */ }
    if (!alertsOn) { setAlert(null); clearRepeats(); }
  }, [alertsOn, clearRepeats]);
  useEffect(() => {
    soundRef.current = soundOn;
    try { localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0"); } catch { /* quota */ }
  }, [soundOn]);
  useEffect(() => {
    escRef.current = esc;
    try { localStorage.setItem(ESCALATION_KEY, JSON.stringify(esc)); } catch { /* quota */ }
  }, [esc]);
  // Quiet-hours indicator, re-evaluated each minute
  useEffect(() => {
    const tick = () => setQuietNow(inQuietHours(escRef.current));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [esc]);
  useEffect(() => () => { if (dismissRef.current) clearTimeout(dismissRef.current); clearRepeats(); }, [clearRepeats]);

  const setEscPatch = (patch: Partial<Escalation>) => setEsc((e) => ({ ...e, ...patch }));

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
        const s: Sample = { at: Date.now(), rtt };
        setErr(null);
        setCurrent(rtt);
        setSamples((h) => [...h.slice(-59), s]);
        if (rtt > thresholdRef.current) { setBreaches((b) => [s, ...b].slice(0, 50)); notifyBreach(s); }
      } catch (e) {
        if (cancelled || !mountedRef.current) return;
        setErr(e instanceof Error ? e.message : "ping failed");
      } finally {
        if (!cancelled && mountedRef.current) timerRef.current = window.setTimeout(loop, intervalMs);
      }
    };
    loop();
    return () => { cancelled = true; if (timerRef.current) clearTimeout(timerRef.current); };
  }, [running, intervalMs, ping, notifyBreach]);

  const rtts = samples.map((s) => s.rtt);
  const max = Math.max(threshold * 1.5, ...rtts, 250);
  const avg = rtts.length ? Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length) : null;
  const worst = rtts.length ? Math.max(...rtts) : null;
  const p95 = rtts.length ? [...rtts].sort((a, b) => a - b)[Math.floor(rtts.length * 0.95)] : null;
  const over = current !== null && current > threshold;
  const barW = 100 / Math.max(samples.length, 30);

  const exportBreaches = () => {
    const csv = ["timestamp,rtt_ms,threshold_ms", ...breaches.map((b) => `${new Date(b.at).toISOString()},${b.rtt},${threshold}`)].join("\n");
    downloadText(`mutex-latency-breaches-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`, csv, "text/csv");
  };

  const dismissAlert = () => { setAlert(null); clearRepeats(); };

  const alertBody = alert && (
    <>
      <AlertTriangle className="mt-[2px] h-4 w-4 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1 text-[11px]">
        <div className="font-semibold text-destructive">Latency breach · {alert.rtt}ms</div>
        <div className="text-muted-foreground">
          {new Date(alert.at).toLocaleTimeString()} — {alert.rtt - threshold}ms over your {threshold}ms threshold.
        </div>
      </div>
      <button onClick={dismissAlert} aria-label="Dismiss alert" className="rounded-full bg-white/10 p-1 hover:bg-white/20"><X className="h-3 w-3" /></button>
    </>
  );

  return (
    <div className="relative rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
      {/* Breach notification — toast banner or blocking modal */}
      {alert && esc.mode === "toast" && (
        <div role="alert" className="absolute inset-x-3 top-3 z-20 flex items-start gap-2 rounded-xl bg-destructive/15 px-3 py-2 ring-1 ring-destructive/40 backdrop-blur">
          {alertBody}
        </div>
      )}
      {alert && esc.mode === "modal" && (
        <div className="absolute inset-0 z-30 grid place-items-center rounded-2xl bg-background/80 p-3 backdrop-blur">
          <div role="alertdialog" aria-modal="true" aria-label="Latency breach" className="flex w-full max-w-sm items-start gap-2 rounded-xl bg-destructive/15 p-3 ring-1 ring-destructive/40">
            {alertBody}
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Activity className="h-3 w-3" /> Live E2E · {current ?? "—"}ms
          {over && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-destructive/20 px-1.5 py-[1px] font-mono normal-case text-destructive"><AlertTriangle className="h-2.5 w-2.5" /> over {threshold}ms</span>}
        </span>
        <span className="flex items-center gap-2 font-mono normal-case">
          <span className="text-muted-foreground">avg {avg ?? "—"} · p95 {p95 ?? "—"} · max {worst ?? "—"}</span>
          <span className={`rounded-full px-1.5 py-[1px] ${breaches.length === 0 ? "bg-cyan-glow/10 text-cyan-glow" : "bg-amber-400/15 text-amber-300"}`}>{breaches.length} breach{breaches.length === 1 ? "" : "es"}</span>
          <button onClick={() => setRunning((r) => !r)} className="rounded-full bg-white/10 px-2 py-[1px] text-foreground hover:bg-white/20">{running ? "pause" : "resume"}</button>
        </span>
      </div>

      {/* Breach notification controls */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="uppercase tracking-widest text-muted-foreground">Alerts</span>
        <button onClick={() => setAlertsOn((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 ${alertsOn ? "bg-cyan-glow/15 text-cyan-glow ring-cyan-glow/30" : "bg-white/[0.05] text-muted-foreground ring-white/10"}`}>
          {alertsOn ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />} popup {alertsOn ? "on" : "off"}
        </button>
        <button onClick={() => { setSoundOn((v) => !v); if (!soundOn) beep(); }} disabled={!alertsOn}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 disabled:opacity-40 ${soundOn ? "bg-cyan-glow/15 text-cyan-glow ring-cyan-glow/30" : "bg-white/[0.05] text-muted-foreground ring-white/10"}`}>
          {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />} sound {soundOn ? "on" : "off"}
        </button>
        <button onClick={testAlert}
          className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 font-medium text-foreground ring-1 ring-white/10 hover:bg-white/[0.12]">
          <Play className="h-3 w-3" /> test alert
        </button>
        <span className="text-muted-foreground">re-alerts at most every {ALERT_COOLDOWN_MS / 1000}s</span>
      </div>

      {/* Escalation options */}
      <div className="mb-2 grid gap-2 rounded-xl bg-background/40 p-2.5 text-[10px] ring-1 ring-white/5 sm:grid-cols-2">
        <div>
          <div className="uppercase tracking-widest text-muted-foreground">Style</div>
          <div className="mt-1 flex gap-1">
            {(["toast", "modal"] as const).map((m) => (
              <button key={m} onClick={() => setEscPatch({ mode: m })}
                className={`rounded-full px-2 py-0.5 ring-1 ${esc.mode === m ? "bg-white/15 text-foreground ring-white/25" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.1]"}`}>
                {m === "toast" ? "Toast banner" : "Blocking modal"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="uppercase tracking-widest text-muted-foreground">Repeat sound</div>
          <div className="mt-1 flex items-center gap-2">
            <input type="range" min={1} max={5} step={1} value={esc.repeats} onChange={(e) => setEscPatch({ repeats: Number(e.target.value) })} className="h-1 w-24 accent-cyan-glow" />
            <span className="font-mono text-foreground">{esc.repeats}×</span>
            <span className="text-muted-foreground">2s apart</span>
          </div>
        </div>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
          <button onClick={() => setEscPatch({ quietOn: !esc.quietOn })}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1 ${esc.quietOn ? "bg-cyan-glow/15 text-cyan-glow ring-cyan-glow/30" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.1]"}`}>
            <Moon className="h-3 w-3" /> quiet hours {esc.quietOn ? "on" : "off"}
          </button>
          <input type="time" value={esc.quietStart} onChange={(e) => setEscPatch({ quietStart: e.target.value })} disabled={!esc.quietOn}
            className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground ring-1 ring-white/10 focus:ring-cyan-glow disabled:opacity-40" />
          <span className="text-muted-foreground">to</span>
          <input type="time" value={esc.quietEnd} onChange={(e) => setEscPatch({ quietEnd: e.target.value })} disabled={!esc.quietOn}
            className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground ring-1 ring-white/10 focus:ring-cyan-glow disabled:opacity-40" />
          {quietNow && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-300">silenced right now — breaches still logged</span>}
        </div>
      </div>

      {/* Configurable threshold */}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
        <span className="uppercase tracking-widest">Threshold</span>
        <input type="range" min={50} max={800} step={10} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="h-1 w-32 accent-cyan-glow" />
        <input type="number" min={20} max={2000} value={threshold} onChange={(e) => setThreshold(Math.min(2000, Math.max(20, Number(e.target.value) || TARGET_MS)))}
               className="w-16 rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        <span className="font-mono">ms</span>
        {threshold !== TARGET_MS && <button onClick={() => setThreshold(TARGET_MS)} className="rounded-full bg-white/10 px-2 py-[1px] text-foreground hover:bg-white/20">reset 200</button>}
      </div>

      {/* Per-ping round-trip bars */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-24 w-full">
        <line x1="0" x2="100" y1={100 - (threshold / max) * 100} y2={100 - (threshold / max) * 100}
              stroke="oklch(0.7 0.2 15 / 0.55)" strokeWidth="0.6" strokeDasharray="2 2" />
        {samples.map((s, i) => {
          const h = (Math.min(s.rtt, max) / max) * 100;
          return (
            <rect key={s.at} x={i * barW + barW * 0.12} y={100 - h} width={barW * 0.76} height={h}
                  fill={s.rtt > threshold ? "oklch(0.7 0.2 15 / 0.85)" : "oklch(0.82 0.16 210 / 0.7)"} />
          );
        })}
      </svg>

      {/* Breach timestamps */}
      <div className="mt-2">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
          <span>Breach timestamps</span>
          <span className="flex items-center gap-2 normal-case">
            {breaches.length > 0 && (
              <>
                <button onClick={exportBreaches} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-[1px] text-foreground hover:bg-white/[0.12]"><Download className="h-2.5 w-2.5" /> csv</button>
                <button onClick={() => setBreaches([])} className="rounded-full bg-white/[0.06] px-2 py-[1px] text-foreground hover:bg-white/[0.12]">clear</button>
              </>
            )}
          </span>
        </div>
        <ul className="mt-1 max-h-20 space-y-0.5 overflow-y-auto font-mono text-[10px]">
          {breaches.length === 0 && <li className="text-muted-foreground">None — all pings under {threshold}ms.</li>}
          {breaches.map((b) => (
            <li key={b.at} className="flex items-center gap-2">
              <span className="text-muted-foreground">{new Date(b.at).toLocaleTimeString()}</span>
              <span className="text-destructive">{b.rtt}ms</span>
              <span className="text-muted-foreground">(+{b.rtt - threshold})</span>
            </li>
          ))}
        </ul>
      </div>

      {err && <p className="mt-1 text-[10px] text-destructive break-words">Ping error: {err}</p>}
    </div>
  );
}
