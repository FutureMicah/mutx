import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity, Cable, CheckCircle2, Gauge, Headphones, Link2, Link2Off,
  Mic, Radio, RefreshCw, Tv, Volume2, XCircle, Zap,
} from "lucide-react";
import { providerHealth, synthesizeFish } from "@/lib/api/voice.functions";
import {
  attachStreamMeter, disableStreamOutput, enableStreamOutput, isStreamActive, playThroughStream, setStreamMonitor,
} from "@/lib/stream-bus";


const BRIDGE_URL_KEY = "mutex_bridge_url_v1";
const BRIDGE_TOKEN_KEY = "mutex_bridge_token_v1";
const CAL_KEY = "mutex_latency_cal_v1";
const PTT_KEY = "mutex_ptt_v1";
const DEFAULT_URL = "ws://127.0.0.1:8777";

type BridgeStatus = "idle" | "connecting" | "connected" | "reconnecting" | "error";
type Cal = { p50: number; p95: number; bufferFrames: number; packetMs: number; at: number; samples: number[] };
type PttPrefs = { key: string; latch: boolean; enabled: boolean };

const VIRTUAL_HINTS = ["blackhole", "vb-audio", "vb audio", "cable", "voicemeeter", "loopback", "soundflower", "mutex", "virtual"];
const isVirtual = (label: string) => VIRTUAL_HINTS.some((h) => label.toLowerCase().includes(h));

function pct(list: number[], p: number) {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
}

export function LiveBridge() {
  const health = useServerFn(providerHealth);
  const synth = useServerFn(synthesizeFish);

  // ── bridge state
  const [url, setUrl] = useState(DEFAULT_URL);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<BridgeStatus>("idle");
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [bridgeInfo, setBridgeInfo] = useState<{ version?: string; sampleRate?: number } | null>(null);
  const [bridgeRtt, setBridgeRtt] = useState<number | null>(null);
  const [lastBeat, setLastBeat] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wantRef = useRef(false);

  // ── provider watchdog
  const [cloud, setCloud] = useState<{ ok: boolean; ms: number; fishOk: boolean; note: string } | null>(null);

  // ── devices / routing
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [inputId, setInputId] = useState("");
  const [outputId, setOutputId] = useState("");
  const [level, setLevel] = useState(0);
  const [routeOn, setRouteOn] = useState(false);
  const [ioNote, setIoNote] = useState<string | null>(null);

  // ── push to talk
  const [ptt, setPtt] = useState<PttPrefs>({ key: "Space", latch: false, enabled: true });
  const [talking, setTalking] = useState(false);

  // ── calibration
  const [cal, setCal] = useState<Cal | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [calProgress, setCalProgress] = useState(0);

  // ── live stream output mode
  const [streamOn, setStreamOn] = useState(false);
  const [streamDevice, setStreamDevice] = useState("");
  const [monitor, setMonitor] = useState(false);
  const [streamNote, setStreamNote] = useState<string | null>(null);
  const [streamLevel, setStreamLevel] = useState(0);
  const [streamTest, setStreamTest] = useState<"idle" | "synth" | "play">("idle");


  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sinkElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef(0);

  const push = useCallback((line: string) => {
    setLog((l) => [`${new Date().toLocaleTimeString()} · ${line}`, ...l].slice(0, 8));
  }, []);

  useEffect(() => {
    setUrl(localStorage.getItem(BRIDGE_URL_KEY) || DEFAULT_URL);
    setToken(localStorage.getItem(BRIDGE_TOKEN_KEY) || "");
    try { const c = localStorage.getItem(CAL_KEY); if (c) setCal(JSON.parse(c)); } catch { /* ignore */ }
    try { const p = localStorage.getItem(PTT_KEY); if (p) setPtt(JSON.parse(p)); } catch { /* ignore */ }
  }, []);

  const savePtt = (next: PttPrefs) => { setPtt(next); localStorage.setItem(PTT_KEY, JSON.stringify(next)); };

  // ───────────────────────── bridge connection + health checks
  const send = useCallback((msg: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(msg)); return true; }
    return false;
  }, []);

  const probe = useCallback(() => {
    const sentAt = Date.now();
    if (!send({ t: "ping", sentAt })) return false;
    return true;
  }, [send]);

  const connect = useCallback((manual = false) => {
    if (typeof window === "undefined") return;
    wantRef.current = true;
    if (retryRef.current) { clearTimeout(retryRef.current); retryRef.current = null; }
    try { wsRef.current?.close(); } catch { /* ignore */ }
    setStatus(manual || attempts === 0 ? "connecting" : "reconnecting");
    localStorage.setItem(BRIDGE_URL_KEY, url);
    localStorage.setItem(BRIDGE_TOKEN_KEY, token);
    let ws: WebSocket;
    try { ws = new WebSocket(url); } catch { setStatus("error"); push("Invalid bridge URL"); return; }
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("connected");
      setAttempts(0);
      push("Bridge socket open — sending hello");
      ws.send(JSON.stringify({ t: "hello", token, protocol: 1, wants: ["mic", "telemetry"] }));
      probe(); // one-click-equivalent auto probe the moment JUCE connects
      if (beatRef.current) clearInterval(beatRef.current);
      beatRef.current = setInterval(() => {
        const ok = probe();
        if (!ok) return;
        // No pong within 6s → treat the bridge as dead and reconnect.
        setLastBeat((prev) => {
          if (prev && Date.now() - prev > 6000) { push("Heartbeat timeout — recycling socket"); try { ws.close(); } catch { /* ignore */ } }
          return prev;
        });
      }, 3000);
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      try {
        const m = JSON.parse(ev.data) as Record<string, unknown>;
        if (m.t === "pong" && typeof m.sentAt === "number") {
          setBridgeRtt(Date.now() - m.sentAt);
          setLastBeat(Date.now());
        } else if (m.t === "ready") {
          setBridgeInfo({ version: String(m.version ?? ""), sampleRate: Number(m.sampleRate ?? 48000) });
          setLastBeat(Date.now());
          push(`Engine ready v${m.version ?? "?"}`);
        } else if (m.t === "telemetry" && typeof m.roundTripMs === "number") {
          setBridgeRtt(Math.round(m.roundTripMs));
          setLastBeat(Date.now());
        } else if (m.t === "error") {
          push(`Engine error: ${String(m.code ?? "")} ${String(m.message ?? "")}`);
        }
      } catch { /* ignore malformed frame */ }
    };

    ws.onerror = () => { push("Bridge socket error"); };

    ws.onclose = () => {
      if (beatRef.current) { clearInterval(beatRef.current); beatRef.current = null; }
      wsRef.current = null;
      setBridgeInfo(null);
      setBridgeRtt(null);
      if (!wantRef.current) { setStatus("idle"); return; }
      if (!autoReconnect) { setStatus("error"); push("Disconnected — auto-reconnect off"); return; }
      setStatus("reconnecting");
      setAttempts((a) => {
        const n = a + 1;
        const delay = Math.min(15000, 800 * 2 ** Math.min(n, 4));
        push(`Reconnecting in ${Math.round(delay / 100) / 10}s (try ${n})`);
        retryRef.current = setTimeout(() => connect(false), delay);
        return n;
      });
    };
  }, [url, token, autoReconnect, attempts, probe, push]);

  const disconnect = () => {
    wantRef.current = false;
    if (retryRef.current) { clearTimeout(retryRef.current); retryRef.current = null; }
    if (beatRef.current) { clearInterval(beatRef.current); beatRef.current = null; }
    try { wsRef.current?.close(); } catch { /* ignore */ }
    setStatus("idle");
    setAttempts(0);
    push("Bridge disconnected");
  };

  useEffect(() => () => {
    wantRef.current = false;
    if (retryRef.current) clearTimeout(retryRef.current);
    if (beatRef.current) clearInterval(beatRef.current);
    try { wsRef.current?.close(); } catch { /* ignore */ }
  }, []);

  // ───────────────────────── cloud watchdog (24/7 provider check every 30s)
  const runHealth = useCallback(async () => {
    const t0 = Date.now();
    try {
      const r = await health({ data: { clientSentAt: t0 } });
      setCloud({
        ok: r.fish.ok,
        ms: Date.now() - t0,
        fishOk: r.fish.ok,
        note: r.fish.ok ? "Fish Audio reachable" : `Fish Audio: ${r.fish.error ?? "unavailable"}`,
      });
    } catch (e) {
      setCloud({ ok: false, ms: Date.now() - t0, fishOk: false, note: e instanceof Error ? e.message : "probe failed" });
    }
  }, [health]);

  useEffect(() => {
    runHealth();
    const id = setInterval(runHealth, 30000);
    const onOnline = () => { runHealth(); if (wantRef.current) connect(false); };
    window.addEventListener("online", onOnline);
    return () => { clearInterval(id); window.removeEventListener("online", onOnline); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runHealth]);

  // ───────────────────────── device enumeration
  const refreshDevices = useCallback(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      const list = await navigator.mediaDevices.enumerateDevices();
      const ins = list.filter((d) => d.kind === "audioinput");
      const outs = list.filter((d) => d.kind === "audiooutput");
      setInputs(ins);
      setOutputs(outs);
      setInputId((v) => v || ins[0]?.deviceId || "");
      setOutputId((v) => v || outs.find((d) => isVirtual(d.label))?.deviceId || outs[0]?.deviceId || "");
      setIoNote(null);
    } catch (e) {
      setIoNote(e instanceof Error ? e.message : "Device access denied");
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    const onChange = () => refreshDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", onChange);
  }, [refreshDevices]);

  const virtualOut = useMemo(() => outputs.find((d) => isVirtual(d.label)), [outputs]);

  // Default the stream output device to the first virtual output.
  useEffect(() => {
    setStreamDevice((v) => v || virtualOut?.deviceId || outputs[0]?.deviceId || "");
  }, [virtualOut, outputs]);

  // Live stream bus level meter.
  useEffect(() => {
    if (!streamOn) return;
    const stop = attachStreamMeter(setStreamLevel);
    return () => { stop(); setStreamLevel(0); };
  }, [streamOn]);

  // ───────────────────────── mic → virtual output routing with push-to-talk gate
  const stopRoute = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (sinkElRef.current) { sinkElRef.current.pause(); sinkElRef.current.srcObject = null; sinkElRef.current = null; }
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    gainRef.current = null;
    setLevel(0);
    setTalking(false);
  }, []);

  const startRoute = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { ...(inputId ? { deviceId: { exact: inputId } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx({ latencyHint: "interactive" });
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const gain = ctx.createGain();
      gain.gain.value = ptt.enabled ? 0 : 1;
      gainRef.current = gain;
      const dest = ctx.createMediaStreamDestination();
      src.connect(analyser);
      src.connect(gain);
      gain.connect(dest);

      const el = document.createElement("audio");
      el.autoplay = true;
      el.srcObject = dest.stream;
      sinkElRef.current = el;
      const withSink = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      if (outputId && withSink.setSinkId) {
        try { await withSink.setSinkId(outputId); } catch { setIoNote("This browser can't pick an output device — set Mutex's output in your OS sound settings."); }
      } else if (!withSink.setSinkId) {
        setIoNote("Output selection isn't supported here — choose the virtual device as your system output instead.");
      }
      await el.play().catch(() => {});

      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x; }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setRouteOn(true);
      push("Routing live: mic → " + (outputs.find((d) => d.deviceId === outputId)?.label || "system output"));
    } catch (e) {
      setIoNote(e instanceof Error ? e.message : "Could not open the microphone");
      setRouteOn(false);
    }
  }, [inputId, outputId, outputs, ptt.enabled, push]);

  useEffect(() => () => stopRoute(), [stopRoute]);

  const setTalk = useCallback((on: boolean) => {
    setTalking(on);
    const g = gainRef.current;
    const ctx = ctxRef.current;
    if (!g || !ctx) return;
    // Ramp to avoid clicks when gating the stream.
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.012);
    send({ t: "mute", on: !on });
  }, [send]);

  // Hold-key push-to-talk
  useEffect(() => {
    if (!ptt.enabled) return;
    const match = (e: KeyboardEvent) => (ptt.key === "Space" ? e.code === "Space" : e.key.toLowerCase() === ptt.key.toLowerCase());
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || !match(e) || e.repeat) return;
      e.preventDefault();
      if (ptt.latch) setTalk(!talking); else setTalk(true);
    };
    const up = (e: KeyboardEvent) => {
      if (typing(e.target) || !match(e) || ptt.latch) return;
      e.preventDefault();
      setTalk(false);
    };
    const blur = () => { if (!ptt.latch) setTalk(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [ptt, talking, setTalk]);

  // ───────────────────────── I/O test: 1s tone into the selected output
  const [testing, setTesting] = useState(false);
  const testOutput = async () => {
    setTesting(true);
    try {
      const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const dest = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = 440;
      g.gain.value = 0.0001;
      osc.connect(g); g.connect(dest); g.connect(ctx.destination);
      const el = document.createElement("audio");
      el.srcObject = dest.stream;
      const withSink = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      if (outputId && withSink.setSinkId) { try { await withSink.setSinkId(outputId); } catch { /* ignore */ } }
      await el.play().catch(() => {});
      osc.start();
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
      await new Promise((r) => setTimeout(r, 1000));
      osc.stop();
      el.pause();
      await ctx.close();
      push("Output test tone sent");
    } finally {
      setTesting(false);
    }
  };

  // ───────────────────────── live stream test: synthesized voice into the stream bus
  const testStreamPlayback = async () => {
    if (!streamOn) {
      push("Start stream output first, then run the test");
      return;
    }
    setStreamTest("synth");
    try {
      let audioBase64: string | undefined;
      let mime = "audio/mpeg";
      try {
        const r = await synth({
          data: {
            text: "Mutex live stream check — one, two.",
            model: "s2-pro",
            format: "mp3",
            emotionTag: "excited",
          },
        });
        audioBase64 = r.audioBase64;
        mime = r.mime;
      } catch (e) {
        push(`Fish Audio test failed: ${e instanceof Error ? e.message : "unknown"}`);
      }
      setStreamTest("play");
      const src = audioBase64 ? `data:${mime};base64,${audioBase64}` : undefined;
      if (src) {
        const el = playThroughStream(src);
        if (el) {
          el.play().catch(() => {});
          el.addEventListener("ended", () => setStreamTest("idle"));
          el.addEventListener("error", () => setStreamTest("idle"));
        } else {
          setStreamTest("idle");
        }
      } else {
        // Fallback test tone if the key is unavailable.
        const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const dest = ctx.createMediaStreamDestination();
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = 880;
        g.gain.value = 0.0001;
        osc.connect(g); g.connect(dest);
        osc.start();
        g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
        const el = playThroughStream(URL.createObjectURL(dest.stream as unknown as Blob));
        if (el) el.play().catch(() => {});
        setTimeout(() => { osc.stop(); ctx.close(); setStreamTest("idle"); }, 1300);
      }
    } catch (e) {
      setStreamTest("idle");
      push(`Stream test error: ${e instanceof Error ? e.message : "unknown"}`);
    }
  };

  // ───────────────────────── latency calibration
  const calibrate = async () => {
    setCalibrating(true);
    setCalProgress(0);
    const samples: number[] = [];
    const N = 12;
    for (let i = 0; i < N; i++) {
      const t0 = Date.now();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        const rtt = await new Promise<number>((resolve) => {
          const ws = wsRef.current!;
          const onMsg = (ev: MessageEvent) => {
            if (typeof ev.data !== "string") return;
            try {
              const m = JSON.parse(ev.data);
              if (m.t === "pong") { ws.removeEventListener("message", onMsg); resolve(Date.now() - t0); }
            } catch { /* ignore */ }
          };
          ws.addEventListener("message", onMsg);
          ws.send(JSON.stringify({ t: "ping", sentAt: t0 }));
          setTimeout(() => { ws.removeEventListener("message", onMsg); resolve(Date.now() - t0); }, 1200);
        });
        samples.push(rtt);
      } else {
        try { await health({ data: { clientSentAt: t0 } }); } catch { /* ignore */ }
        samples.push(Date.now() - t0);
      }
      setCalProgress(Math.round(((i + 1) / N) * 100));
      await new Promise((r) => setTimeout(r, 120));
    }
    // Add the local audio-graph contribution so the number reflects real mouth-to-ear delay.
    let graphMs = 0;
    const ctx = ctxRef.current;
    if (ctx) graphMs = Math.round(((ctx.baseLatency || 0) + ((ctx as AudioContext & { outputLatency?: number }).outputLatency || 0)) * 1000);
    const p50 = pct(samples, 50) + graphMs;
    const p95 = pct(samples, 95) + graphMs;
    // Recommend buffer/packet sizes: tight when the link is fast, safer when it's not.
    const bufferFrames = p95 < 90 ? 64 : p95 < 140 ? 128 : p95 < 200 ? 256 : 512;
    const packetMs = p95 < 140 ? 10 : p95 < 200 ? 20 : 40;
    const next: Cal = { p50, p95, bufferFrames, packetMs, at: Date.now(), samples };
    setCal(next);
    localStorage.setItem(CAL_KEY, JSON.stringify(next));
    send({ t: "start", bufferFrames, packetMs });
    setCalibrating(false);
    push(`Calibrated: p50 ${p50}ms · p95 ${p95}ms → ${bufferFrames} frames / ${packetMs}ms packets`);
  };

  const statusMeta: Record<BridgeStatus, { label: string; dot: string; text: string }> = {
    idle: { label: "Not connected", dot: "bg-muted-foreground", text: "text-muted-foreground" },
    connecting: { label: "Connecting…", dot: "bg-amber-400 animate-pulse", text: "text-amber-400" },
    connected: { label: "Engine connected", dot: "bg-cyan-glow animate-pulse", text: "text-cyan-glow" },
    reconnecting: { label: `Reconnecting (try ${attempts})`, dot: "bg-amber-400 animate-pulse", text: "text-amber-400" },
    error: { label: "Offline", dot: "bg-destructive", text: "text-destructive" },
  };
  const sm = statusMeta[status];
  const healthy = status === "connected" && lastBeat !== null && Date.now() - lastBeat < 8000;

  return (
    <div id="live-bridge" className="glass rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground"><Radio className="h-4 w-4" /> Live pipeline</div>
          <h3 className="mt-2 font-display text-2xl font-semibold">WhatsApp · Telegram · live calls</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] px-3 py-1.5">
            <span className={`h-2 w-2 rounded-full ${sm.dot}`} /><span className={sm.text}>{sm.label}</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] px-3 py-1.5">
            {cloud?.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-cyan-glow" /> : <XCircle className="h-3.5 w-3.5 text-destructive" />}
            <span className="text-muted-foreground">{cloud ? `Fish Audio ${cloud.ok ? "online" : "down"} · ${cloud.ms}ms` : "checking voice cloud…"}</span>
          </span>
          {bridgeRtt !== null && (
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${bridgeRtt > 200 ? "bg-destructive/15 text-destructive" : "bg-cyan-glow/10 text-cyan-glow"}`}>
              <Activity className="h-3.5 w-3.5" /> {bridgeRtt}ms bridge
            </span>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Bridge */}
        <div className="rounded-2xl bg-white/[0.02] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold"><Cable className="h-4 w-4 text-cyan-glow" /> Desktop engine bridge</div>
          <label className="mt-3 block text-[10px] uppercase tracking-wider text-muted-foreground">Loopback URL</label>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="mt-1 w-full rounded-lg bg-background/60 px-3 py-2 font-mono text-xs outline-none ring-1 ring-white/10 focus:ring-cyan-glow" />
          <label className="mt-2 block text-[10px] uppercase tracking-wider text-muted-foreground">Pairing token</label>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="from the tray app" className="mt-1 w-full rounded-lg bg-background/60 px-3 py-2 font-mono text-xs outline-none ring-1 ring-white/10 focus:ring-cyan-glow" />
          <div className="mt-3 flex flex-wrap gap-2">
            {status === "idle" || status === "error"
              ? <button onClick={() => connect(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-primary to-accent px-3 py-2 text-xs font-semibold text-background"><Link2 className="h-3.5 w-3.5" /> Connect</button>
              : <button onClick={disconnect} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"><Link2Off className="h-3.5 w-3.5" /> Disconnect</button>}
            <button onClick={() => { if (!probe()) push("No bridge session — connect first"); }} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/20"><Zap className="h-3.5 w-3.5" /> Latency probe</button>
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-3 py-2 text-[11px]">
              <input type="checkbox" checked={autoReconnect} onChange={(e) => setAutoReconnect(e.target.checked)} className="accent-cyan-glow" /> Auto-reconnect
            </label>
          </div>
          <div className="mt-3 space-y-1 text-[10px] text-muted-foreground">
            <div>Heartbeat: {healthy ? <span className="text-cyan-glow">healthy</span> : status === "connected" ? <span className="text-amber-400">waiting for pong</span> : "—"}{bridgeInfo?.sampleRate ? ` · ${bridgeInfo.sampleRate / 1000}kHz` : ""}</div>
            {log.map((l) => <div key={l} className="truncate font-mono">{l}</div>)}
          </div>
        </div>

        {/* Routing + I/O test */}
        <div className="rounded-2xl bg-white/[0.02] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold"><Headphones className="h-4 w-4 text-accent" /> Input / output test</div>
            <button onClick={refreshDevices} className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] hover:bg-white/20"><RefreshCw className="h-3 w-3" /> Rescan</button>
          </div>
          <label className="mt-3 block text-[10px] uppercase tracking-wider text-muted-foreground">Microphone</label>
          <select value={inputId} onChange={(e) => setInputId(e.target.value)} className="mt-1 w-full rounded-lg bg-background/60 px-2 py-2 text-xs ring-1 ring-white/10 focus:ring-cyan-glow">
            {inputs.length === 0 && <option value="">Grant mic access to list devices</option>}
            {inputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Input"}</option>)}
          </select>
          <label className="mt-2 block text-[10px] uppercase tracking-wider text-muted-foreground">Output (pick your virtual cable)</label>
          <select value={outputId} onChange={(e) => setOutputId(e.target.value)} className="mt-1 w-full rounded-lg bg-background/60 px-2 py-2 text-xs ring-1 ring-white/10 focus:ring-cyan-glow">
            {outputs.length === 0 && <option value="">No selectable outputs</option>}
            {outputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Output"}{isVirtual(d.label) ? " ✓ virtual" : ""}</option>)}
          </select>
          <div className="mt-2 text-[10px]">
            {virtualOut
              ? <span className="text-cyan-glow">Virtual device detected: {virtualOut.label}</span>
              : <span className="text-amber-400">No virtual cable found — install BlackHole (macOS) or VB-Cable (Windows), then rescan.</span>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={testOutput} disabled={testing} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/20 disabled:opacity-50"><Volume2 className="h-3.5 w-3.5" /> {testing ? "Playing tone…" : "Test output"}</button>
            <button onClick={() => (routeOn ? (stopRoute(), setRouteOn(false)) : startRoute())} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${routeOn ? "bg-destructive text-background" : "bg-gradient-to-r from-primary to-accent text-background"}`}><Mic className="h-3.5 w-3.5" /> {routeOn ? "Stop routing" : "Start routing"}</button>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Input level {Math.round(level * 100)}% {routeOn ? (talking || !ptt.enabled ? "· streaming" : "· gated (hold to talk)") : "· idle"}</div>
          {ioNote && <p className="mt-2 text-[10px] text-amber-400">{ioNote}</p>}
        </div>

        {/* PTT + calibration */}
        <div className="rounded-2xl bg-white/[0.02] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold"><Gauge className="h-4 w-4 text-magenta-glow" /> Push-to-talk & calibration</div>
          <div className="mt-3 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">Push-to-talk</span>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={ptt.enabled} onChange={(e) => { savePtt({ ...ptt, enabled: e.target.checked }); if (!e.target.checked) setTalk(true); else setTalk(false); }} className="accent-cyan-glow" /> on</label>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px]">
            <span className="text-muted-foreground">Hold key</span>
            <select value={ptt.key} onChange={(e) => savePtt({ ...ptt, key: e.target.value })} className="rounded-lg bg-background/60 px-2 py-1 text-xs ring-1 ring-white/10">
              {["Space", "v", "b", "z", "`"].map((k) => <option key={k} value={k}>{k === "Space" ? "Space" : k.toUpperCase()}</option>)}
            </select>
            <label className="ml-auto inline-flex items-center gap-1.5"><input type="checkbox" checked={ptt.latch} onChange={(e) => savePtt({ ...ptt, latch: e.target.checked })} className="accent-cyan-glow" /> latch</label>
          </div>
          <button
            onPointerDown={() => ptt.latch ? setTalk(!talking) : setTalk(true)}
            onPointerUp={() => { if (!ptt.latch) setTalk(false); }}
            onPointerLeave={() => { if (!ptt.latch) setTalk(false); }}
            disabled={!routeOn}
            className={`mt-3 w-full select-none rounded-xl px-4 py-4 text-sm font-semibold transition disabled:opacity-40 ${talking ? "bg-gradient-to-r from-primary to-accent text-background shadow-[var(--shadow-glow-cyan)]" : "bg-white/10 hover:bg-white/20"}`}
          >
            {talking ? "On air — release to cut" : `Hold to talk (${ptt.key})`}
          </button>
          <button onClick={calibrate} disabled={calibrating} className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/20 disabled:opacity-50">
            <Activity className="h-3.5 w-3.5" /> {calibrating ? `Calibrating ${calProgress}%` : "Run latency calibration"}
          </button>
          {cal && (
            <div className="mt-3 rounded-xl bg-background/50 p-3 text-[11px]">
              <div className="flex items-center justify-between"><span className="text-muted-foreground">p50 / p95</span><span className={cal.p95 > 200 ? "text-destructive" : "text-cyan-glow"}>{cal.p50}ms / {cal.p95}ms</span></div>
              <div className="mt-1 flex items-center justify-between"><span className="text-muted-foreground">Recommended buffer</span><span>{cal.bufferFrames} frames</span></div>
              <div className="mt-1 flex items-center justify-between"><span className="text-muted-foreground">Packet size</span><span>{cal.packetMs} ms</span></div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                {cal.p95 > 200
                  ? "Above the 200ms target: use a wired connection, close other tabs, and switch to push-to-talk with pre-rendered lines."
                  : "Under the 200ms target — safe for live calls."}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Live stream output mode (OBS-compatible virtual device) */}
      <div className="mt-4 rounded-2xl bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold"><Tv className="h-4 w-4 text-cyan-glow" /> Live stream output mode</div>
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] ${streamOn ? "bg-cyan-glow/10 text-cyan-glow" : "bg-white/[0.04] text-muted-foreground"}`}>
            <span className={`h-2 w-2 rounded-full ${streamOn ? "bg-cyan-glow animate-pulse" : "bg-muted-foreground"}`} />
            {streamOn ? "On air — cloned audio is going to your stream" : "Off — cloned audio plays locally only"}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground md:col-span-2">
            Stream device (OBS / virtual cable)
            <select value={streamDevice} onChange={(e) => setStreamDevice(e.target.value)} className="mt-1 w-full rounded-lg bg-background/60 px-2 py-2 text-xs normal-case tracking-normal text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
              {outputs.length === 0 && <option value="">No selectable outputs</option>}
              {outputs.map((d) => <option key={d.deviceId} value={d.deviceId} className="bg-background">{d.label || "Output"}{isVirtual(d.label) ? " ✓ stream-ready" : ""}</option>)}
            </select>
          </label>
          <label className="flex items-end gap-2 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={monitor} onChange={(e) => { setMonitor(e.target.checked); setStreamMonitor(e.target.checked); }} className="accent-cyan-glow" />
            Monitor in my headphones too
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={async () => {
              if (streamOn) { await disableStreamOutput(); setStreamOn(false); push("Live stream output off"); return; }
              const warn = await enableStreamOutput(streamDevice, monitor);
              setStreamOn(isStreamActive());
              setStreamNote(warn);
              push(warn ? `Stream output: ${warn}` : `Live stream output → ${outputs.find((d) => d.deviceId === streamDevice)?.label || "selected device"}`);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${streamOn ? "bg-destructive text-background" : "bg-gradient-to-r from-primary to-accent text-background"}`}
          >
            <Tv className="h-3.5 w-3.5" /> {streamOn ? "Stop stream output" : "Start stream output"}
          </button>
          <button onClick={testStreamPlayback} disabled={streamTest !== "idle"} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/20 disabled:opacity-50">
            <Volume2 className="h-3.5 w-3.5" />
            {streamTest === "synth" ? "Rendering test voice…" : streamTest === "play" ? "Playing on stream…" : "Test playback"}
          </button>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-[width] duration-75" style={{ width: `${Math.round(streamLevel * 100)}%` }} />
        </div>
        <div className="mt-1 text-[10px] text-muted-foreground">
          Stream bus level {Math.round(streamLevel * 100)}% · in OBS add “Audio Input Capture” and pick this same device. Voice Studio has a “Send to live stream” toggle that plays every clone through here.
        </div>
        {streamNote && <p className="mt-2 text-[10px] text-amber-400">{streamNote}</p>}
      </div>



      {/* Routing recipes */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { t: "WhatsApp / Telegram voice notes", s: ["Start routing above with your real mic as input.", "Set output to BlackHole/VB-Cable.", "In WhatsApp/Telegram Desktop settings, choose that same cable as the microphone.", "Hold your push-to-talk key while recording the note."] },
          { t: "Live calls (Zoom, Meet, Discord)", s: ["Install BlackHole (macOS) or VB-Cable (Windows).", "Route Mutex output into the cable, pick the cable as the app's mic.", "Run calibration and keep p95 under 200ms.", "Use a Multi-Output device if you also want to hear yourself."] },
          { t: "Live stream (OBS, X, TikTok)", s: ["Add the cable as an audio input capture source in OBS.", "Keep keep-alive on so long streams never throttle.", "Bridge auto-reconnects if the engine restarts mid-stream.", "Watch the bridge chip — red means over 200ms."] },
        ].map((c) => (
          <div key={c.t} className="rounded-2xl bg-white/[0.02] p-4">
            <div className="text-xs font-semibold">{c.t}</div>
            <ol className="mt-2 space-y-1.5 text-[11px] text-muted-foreground">
              {c.s.map((s, i) => <li key={s} className="flex gap-2"><span className="text-cyan-glow">{i + 1}.</span><span>{s}</span></li>)}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
