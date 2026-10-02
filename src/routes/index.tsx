import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mic, MicOff, Play, Plus, Lock, Globe, ChevronDown, Square, Activity, ShieldCheck, GraduationCap, BarChart3, Keyboard, Cloud, Languages, Check, ArrowRight, Volume2, Smartphone, Wifi, QrCode } from "lucide-react";
import voiceOrb from "@/assets/voice-orb.jpg";
import logoAsset from "@/assets/mutex-logo.jpeg.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mutex — Your voice, redefined" },
      { name: "description", content: "Real-time AI voice cloning for calls. Multilingual, secure, sub-200ms latency." },
      { property: "og:title", content: "Mutex — Your voice, redefined" },
      { property: "og:description", content: "Real-time AI voice cloning for calls. Multilingual, secure, sub-200ms latency." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Screen = "idle" | "recording" | "processing";

function Index() {
  const [screen, setScreen] = useState<Screen>("idle");
  const [seconds, setSeconds] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (screen === "recording") {
      const id = setInterval(() => setSeconds((s) => s + 1), 1000);
      return () => clearInterval(id);
    }
    if (screen === "processing") {
      setProgress(0);
      const id = setInterval(() => {
        setProgress((p) => {
          if (p >= 100) { clearInterval(id); setTimeout(() => { setScreen("idle"); setSeconds(0); }, 800); return 100; }
          return p + 1;
        });
      }, 60);
      return () => clearInterval(id);
    }
  }, [screen]);

  const fmt = (s: number) => {
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${h} : ${m} : ${ss}`;
  };

  return (
    <main className="min-h-screen w-full overflow-x-hidden">
      {/* Top nav */}
      <header className="relative z-30 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={logoAsset.url} alt="Mutex logo" className="h-10 w-10 rounded-xl object-cover mix-blend-screen" />
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground transition">Features</a>
          <a href="#android" className="hover:text-foreground transition">Android</a>
          <a href="#security" className="hover:text-foreground transition">Security</a>
          <Link to="/guide" className="hover:text-foreground transition">Guide</Link>
          <Link to="/dashboard" className="hover:text-foreground transition">Dashboard</Link>
        </nav>
        <Link to="/auth" className="rounded-full glass px-5 py-2 text-sm font-medium hover:bg-white/10 transition">
          Sign in
        </Link>
      </header>

      {/* Hero */}
      <section className="relative mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 pb-24 pt-12 lg:grid-cols-2 lg:gap-8 lg:pt-20">
        <div className="flex flex-col justify-center">
          <div className="inline-flex w-fit items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-glow animate-pulse" />
            Real-time cloning · &lt;200ms latency
          </div>
          <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl lg:text-7xl">
            Your voice,<br />
            <span className="text-gradient">redefined.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground md:text-lg">
            Mutex intercepts your mic in real time, clones your voice with AI, and routes it straight into WhatsApp, Zoom, or any call. Multilingual. Secure. Instant.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/auth" className="rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)] hover:opacity-90 transition">
              Create account
            </Link>
            <Link to="/dashboard" className="rounded-full glass px-6 py-3 text-sm font-medium hover:bg-white/10 transition">
              Open dashboard
            </Link>
          </div>
          <div className="mt-10 flex items-center gap-8 text-xs text-muted-foreground">
            <div>
              <div className="font-mono text-2xl text-foreground">&lt;200<span className="text-muted-foreground">ms</span></div>
              <div className="mt-1">Round-trip latency</div>
            </div>
            <div>
              <div className="font-mono text-2xl text-foreground">12<span className="text-muted-foreground">+</span></div>
              <div className="mt-1">Languages</div>
            </div>
            <div>
              <div className="font-mono text-2xl text-foreground">E2E</div>
              <div className="mt-1">Encrypted vault</div>
            </div>
          </div>
        </div>

        {/* Phone trio */}
        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 -z-10 blur-3xl">
            <div className="absolute left-1/3 top-1/4 h-72 w-72 rounded-full bg-primary/30" />
            <div className="absolute right-1/4 bottom-1/4 h-72 w-72 rounded-full bg-accent/30" />
          </div>
          <Phone screen={screen} seconds={seconds} progress={progress} setScreen={setScreen} fmt={fmt} />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mb-14 max-w-2xl">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Capabilities</div>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Built for live <span className="text-gradient">conversation</span>.
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <article key={f.title} className="group glass rounded-3xl p-6 transition hover:bg-white/[0.06]">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-accent/30 text-cyan-glow">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Latency monitor */}
      <LatencySection />

      {/* Voice library */}
      <VoiceLibrarySection />

      {/* Audio controls + Mute toggle */}
      <ControlsSection />

      {/* WhatsApp routing setup */}
      <SetupFlowSection />

      {/* Usage / subscription */}
      <SubscriptionSection />

      {/* Analytics + Hotkeys + Cloud + Translation */}
      <PowerGridSection />

      {/* How it works */}
      <section id="how" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mb-14 max-w-2xl">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Architecture</div>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Mic → AI → <span className="text-gradient">Call.</span>
          </h2>
        </div>
        <ol className="relative grid grid-cols-1 gap-px overflow-hidden rounded-3xl glass md:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.title} className="relative bg-card/40 p-6">
              <div className="font-mono text-xs text-cyan-glow">0{i + 1}</div>
              <div className="mt-4 font-display text-base font-semibold">{s.title}</div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Android companion */}
      <AndroidCompanionSection />


      {/* Security */}
      <section id="security" className="mx-auto max-w-7xl px-6 py-24">
        <div className="relative overflow-hidden rounded-[2.5rem] glass p-10 md:p-16">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
          <div className="relative max-w-2xl">
            <Lock className="h-8 w-8 text-cyan-glow" />
            <h2 className="mt-6 font-display text-4xl font-semibold tracking-tight md:text-5xl">
              Consent-first. <span className="text-gradient">Encrypted by default.</span>
            </h2>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground">
              Voice samples are encrypted at rest, watermarked on the wire, and require explicit consent before any third-party voice is cloned. Mutex logs every session for accountability.
            </p>
            <Link to="/auth" className="mt-8 inline-flex rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)] hover:opacity-90 transition">
              Get started securely
            </Link>
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-7xl px-6 py-10 text-sm text-muted-foreground">
        <div className="flex flex-col items-start justify-between gap-4 border-t border-border/40 pt-8 md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            <img src={logoAsset.url} alt="Mutex" className="h-6 w-6 rounded-md object-cover mix-blend-screen" />
            <span>Mutex — Your voice, redefined.</span>
          </div>
          <div className="font-mono text-xs">© {new Date().getFullYear()} Mutex Labs</div>
        </div>
      </footer>
    </main>
  );
}

function Phone({
  screen, seconds, progress, setScreen, fmt,
}: { screen: Screen; seconds: number; progress: number; setScreen: (s: Screen) => void; fmt: (n: number) => string }) {
  return (
    <div className="phone-frame relative h-[640px] w-[320px] overflow-hidden p-5 animate-float">
      {/* notch */}
      <div className="absolute left-1/2 top-3 z-20 h-5 w-24 -translate-x-1/2 rounded-full bg-black/80" />
      {/* aurora bottom */}
      <div className="pointer-events-none absolute -bottom-20 left-0 right-0 h-48 bg-gradient-to-t from-primary/30 via-accent/10 to-transparent blur-2xl" />

      <div className="relative flex h-full flex-col pt-6">
        {screen === "idle" && <IdleScreen onStart={() => setScreen("recording")} />}
        {screen === "recording" && (
          <RecordingScreen seconds={seconds} fmt={fmt} onStop={() => setScreen("processing")} />
        )}
        {screen === "processing" && <ProcessingScreen progress={progress} onCancel={() => { setScreen("idle"); }} />}
      </div>
    </div>
  );
}

function IdleScreen({ onStart }: { onStart: () => void }) {
  return (
    <>
      <h3 className="px-2 text-center font-display text-[22px] font-medium leading-tight">
        Hello, would you like<br />to clone now?
      </h3>
      <div className="relative mt-6 grid flex-1 place-items-center">
        <div className="absolute h-52 w-52 rounded-full bg-primary/20 blur-3xl" />
        <img
          src={voiceOrb}
          alt="Voice particle orb"
          width={1024}
          height={1024}
          className="relative h-56 w-56 object-cover [mask-image:radial-gradient(circle,black_55%,transparent_75%)]"
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 rounded-full glass px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2"><Globe className="h-3.5 w-3.5" /> Conversation type</span>
        <ChevronDown className="h-3.5 w-3.5" />
      </div>
      <div className="mt-6 flex items-center justify-between px-2">
        <CornerBtn><Play className="h-4 w-4" /></CornerBtn>
        <button onClick={onStart} className="group relative grid place-items-center">
          <span className="absolute h-20 w-20 rounded-full bg-gradient-to-br from-primary to-accent opacity-40 blur-xl" />
          <span className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-primary to-accent shadow-[var(--shadow-glow-magenta)] transition group-hover:scale-105">
            <Mic className="h-6 w-6 text-background" />
          </span>
          <span className="mt-2 text-[11px] text-muted-foreground">Clone Now</span>
        </button>
        <CornerBtn><Plus className="h-4 w-4" /></CornerBtn>
      </div>
    </>
  );
}

function RecordingScreen({ seconds, fmt, onStop }: { seconds: number; fmt: (n: number) => string; onStop: () => void }) {
  return (
    <>
      <h3 className="text-center font-display text-[22px] font-medium">Cloning..</h3>
      <div className="relative mt-10 flex flex-1 flex-col items-center justify-center">
        <Waveform />
        <div className="mt-10 rounded-full bg-black/60 px-8 py-3 font-mono text-xl tracking-widest text-foreground ring-1 ring-white/10">
          {fmt(seconds)}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between px-2">
        <CornerBtn><Play className="h-4 w-4" /></CornerBtn>
        <button onClick={onStop} className="group relative grid place-items-center">
          <span className="absolute h-20 w-20 rounded-full bg-destructive/40 blur-xl animate-pulse" />
          <span className="relative grid h-16 w-16 place-items-center rounded-full shadow-[var(--shadow-record)] transition group-hover:scale-105" style={{ background: "var(--gradient-record)" }}>
            <MicOff className="h-6 w-6 text-white" />
          </span>
          <span className="mt-2 text-[11px] text-muted-foreground">Stop Cloning</span>
        </button>
        <CornerBtn><Plus className="h-4 w-4" /></CornerBtn>
      </div>
    </>
  );
}

function ProcessingScreen({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  const r = 88;
  const c = 2 * Math.PI * r;
  return (
    <>
      <h3 className="px-2 text-center font-display text-[20px] font-medium leading-tight">
        Please wait, your clone<br />is currently processing.
      </h3>
      <div className="relative mt-6 grid flex-1 place-items-center">
        <div className="absolute h-52 w-52 rounded-full bg-primary/10 blur-2xl" />
        <svg className="absolute h-56 w-56 animate-spin-slow" viewBox="0 0 200 200">
          <defs>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="oklch(0.82 0.16 210)" />
              <stop offset="100%" stopColor="oklch(0.65 0.26 330)" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r={r} stroke="oklch(1 0 0 / 0.08)" strokeWidth="3" fill="none" />
          <circle
            cx="100" cy="100" r={r} stroke="url(#ring)" strokeWidth="3" fill="none" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (c * progress) / 100} transform="rotate(-90 100 100)"
          />
          <circle cx={100 + r} cy="100" r="5" fill="oklch(0.82 0.16 210)" transform={`rotate(${(progress / 100) * 360 - 90} 100 100)`} />
        </svg>
        <div className="relative grid h-40 w-40 place-items-center rounded-full bg-gradient-to-br from-card to-background shadow-inner">
          <span className="font-display text-4xl font-light text-gradient">{progress}%</span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between px-2">
        <CornerBtn><Play className="h-4 w-4" /></CornerBtn>
        <button onClick={onCancel} className="group relative grid place-items-center">
          <span className="absolute h-20 w-20 rounded-full bg-destructive/40 blur-xl" />
          <span className="relative grid h-16 w-16 place-items-center rounded-full shadow-[var(--shadow-record)] transition group-hover:scale-105" style={{ background: "var(--gradient-record)" }}>
            <Square className="h-5 w-5 fill-white text-white" />
          </span>
          <span className="mt-2 text-[11px] text-muted-foreground">Cancel process</span>
        </button>
        <CornerBtn><Plus className="h-4 w-4" /></CornerBtn>
      </div>
    </>
  );
}

function CornerBtn({ children }: { children: React.ReactNode }) {
  return (
    <span className="grid h-11 w-11 place-items-center rounded-full glass text-muted-foreground">
      {children}
    </span>
  );
}

function Waveform() {
  const bars = Array.from({ length: 36 });
  return (
    <div className="flex h-28 items-center gap-1.5">
      {bars.map((_, i) => {
        const h = 20 + Math.sin(i * 0.5) * 30 + (i % 4) * 8;
        return (
          <span
            key={i}
            className="w-1 rounded-full bg-gradient-to-t from-primary to-accent animate-wave"
            style={{ height: `${h}px`, animationDelay: `${i * 60}ms` }}
          />
        );
      })}
    </div>
  );
}

function LatencySection() {
  const [latency, setLatency] = useState(142);
  // Deterministic seed so SSR and client markup match (no hydration mismatch).
  const [history, setHistory] = useState<number[]>(() =>
    Array.from({ length: 40 }, (_, i) => Math.round(120 + 45 * Math.sin(i / 3.2) + 15 * Math.cos(i / 1.7))),
  );
  useEffect(() => {
    const id = setInterval(() => {
      const next = Math.round(110 + Math.random() * 90);
      setLatency(next);
      setHistory((h) => [...h.slice(-39), next]);
    }, 800);
    return () => clearInterval(id);
  }, []);
  const pct = Math.min(100, (latency / 300) * 100);
  const under = latency < 200;
  const max = 250;
  const pts = history.map((v, i) => `${(i / (history.length - 1)) * 100},${100 - (Math.min(v, max) / max) * 100}`).join(" ");
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Live monitor</div>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Round-trip latency, <span className="text-gradient">visible at all times.</span>
          </h2>
          <p className="mt-5 max-w-md text-muted-foreground">
            Mutex pins a target indicator at 200ms. If the pipeline drifts above target, the bar turns amber and a fallback to your raw mic kicks in automatically.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
            <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Mic capture, encode, AI synth, virtual mic — each leg timed.</li>
            <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Per-call jitter, packet loss, and frame-drop counters.</li>
            <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Auto-failover to passthrough above threshold.</li>
          </ul>
        </div>
        <div className="glass rounded-3xl p-8">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Round trip</div>
              <div className="mt-2 font-mono text-6xl tracking-tight">
                {latency}
                <span className="ml-2 text-2xl text-muted-foreground">ms</span>
              </div>
            </div>
            <div className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs ${under ? "bg-primary/15 text-cyan-glow" : "bg-destructive/15 text-destructive"}`}>
              <Activity className="h-3.5 w-3.5" />
              {under ? "Within target" : "Over target"}
            </div>
          </div>
          <div className="relative mt-8 h-3 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${under ? "bg-gradient-to-r from-primary to-accent" : "bg-gradient-to-r from-amber-400 to-destructive"}`}
              style={{ width: `${pct}%` }}
            />
            <div className="absolute top-0 h-full w-px bg-cyan-glow" style={{ left: `${(200 / 300) * 100}%` }} />
            <div className="absolute -top-5 text-[10px] font-mono text-cyan-glow" style={{ left: `${(200 / 300) * 100}%` }}>200ms</div>
          </div>
          <div className="mt-8 rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
            <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
              <span>Last 30s</span>
              <span className="font-mono">target 200ms</span>
            </div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-24 w-full">
              <defs>
                <linearGradient id="latFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.82 0.16 210)" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="oklch(0.82 0.16 210)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <line x1="0" x2="100" y1={100 - (200 / max) * 100} y2={100 - (200 / max) * 100} stroke="oklch(0.82 0.16 210 / 0.4)" strokeWidth="0.5" strokeDasharray="2 2" />
              <polyline points={`0,100 ${pts} 100,100`} fill="url(#latFill)" stroke="none" />
              <polyline points={pts} fill="none" stroke="oklch(0.82 0.16 210)" strokeWidth="1.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <div className="mt-6 grid grid-cols-4 gap-3 text-xs">
            {[
              { l: "Capture", v: "12ms" },
              { l: "Encode", v: "18ms" },
              { l: "AI synth", v: "84ms" },
              { l: "Output", v: "22ms" },
            ].map((s) => (
              <div key={s.l} className="rounded-xl bg-white/[0.03] p-3">
                <div className="text-muted-foreground">{s.l}</div>
                <div className="mt-1 font-mono text-foreground">{s.v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const voices = [
  { name: "Aurora", lang: "English · US", tag: "Warm · Female", gradient: "from-primary to-accent" },
  { name: "Kael", lang: "Yoruba · NG", tag: "Calm · Male", gradient: "from-accent to-amber-400" },
  { name: "Sora", lang: "French · FR", tag: "Bright · Neutral", gradient: "from-cyan-glow to-primary" },
  { name: "Nyx", lang: "Spanish · MX", tag: "Deep · Male", gradient: "from-magenta-glow to-destructive" },
];

function VoiceLibrarySection() {
  const [active, setActive] = useState(0);
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="mb-14 max-w-2xl">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Voice library</div>
        <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          A roster of cloned <span className="text-gradient">identities.</span>
        </h2>
        <p className="mt-4 text-muted-foreground">Switch personas mid-call. Every voice carries its own language profile, accent map, and consent record.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {voices.map((v, i) => (
          <button
            key={v.name}
            onClick={() => setActive(i)}
            className={`group relative overflow-hidden rounded-3xl p-5 text-left transition ${i === active ? "ring-2 ring-cyan-glow" : "glass hover:bg-white/[0.06]"}`}
          >
            <div className={`absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br ${v.gradient} opacity-30 blur-2xl`} />
            <div className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${v.gradient} text-background`}>
              <Volume2 className="h-5 w-5" />
            </div>
            <div className="mt-5 font-display text-lg font-semibold">{v.name}</div>
            <div className="mt-1 text-xs text-muted-foreground">{v.lang}</div>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-1 text-[10px] text-muted-foreground">{v.tag}</div>
            {i === active && (
              <div className="mt-4 flex items-center gap-1 text-[11px] text-cyan-glow">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-glow animate-pulse" /> Active on this call
              </div>
            )}
          </button>
        ))}
      </div>
      <Link to="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-full glass px-5 py-2.5 text-sm hover:bg-white/10 transition">
        <Plus className="h-4 w-4" /> Add a new voice
      </Link>
    </section>
  );
}

function ControlsSection() {
  const [muted, setMuted] = useState(false);
  const [pitch, setPitch] = useState(50);
  const [tone, setTone] = useState(65);
  const [clarity, setClarity] = useState(78);
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3 glass rounded-3xl p-8">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Audio quality</div>
          <h3 className="mt-3 font-display text-3xl font-semibold">Pitch · Tone · Clarity</h3>
          <p className="mt-2 text-sm text-muted-foreground">Fine-tune the cloned stream in real time. Presets save per voice.</p>
          <div className="mt-8 space-y-6">
            {[
              { label: "Pitch", val: pitch, set: setPitch },
              { label: "Tone", val: tone, set: setTone },
              { label: "Clarity", val: clarity, set: setClarity },
            ].map((s) => (
              <div key={s.label}>
                <div className="mb-2 flex justify-between text-xs">
                  <span className="text-muted-foreground">{s.label}</span>
                  <span className="font-mono text-foreground">{s.val}</span>
                </div>
                <input
                  type="range" min={0} max={100} value={s.val}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="w-full accent-[var(--cyan-glow)]"
                />
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-2 glass rounded-3xl p-8 flex flex-col">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Seamless toggle</div>
          <h3 className="mt-3 font-display text-3xl font-semibold">{muted ? "Raw mic" : "Cloned mic"}</h3>
          <p className="mt-2 text-sm text-muted-foreground">One tap swaps live mic with the cloned stream — zero audio dropouts.</p>
          <button
            onClick={() => setMuted((m) => !m)}
            className="relative mx-auto my-auto grid h-44 w-44 place-items-center"
          >
            <span className={`absolute inset-0 rounded-full blur-2xl transition ${muted ? "bg-destructive/30" : "bg-primary/30"}`} />
            <span className={`relative grid h-36 w-36 place-items-center rounded-full transition ${muted ? "bg-gradient-to-br from-destructive to-amber-500" : "bg-gradient-to-br from-primary to-accent"}`}>
              {muted ? <MicOff className="h-10 w-10 text-background" /> : <Mic className="h-10 w-10 text-background" />}
            </span>
          </button>
          <div className="flex justify-center gap-2 text-xs">
            <span className={`rounded-full px-3 py-1 ${!muted ? "bg-primary/20 text-cyan-glow" : "bg-white/5 text-muted-foreground"}`}>Cloned</span>
            <span className={`rounded-full px-3 py-1 ${muted ? "bg-destructive/20 text-destructive" : "bg-white/5 text-muted-foreground"}`}>Passthrough</span>
          </div>
        </div>
      </div>
    </section>
  );
}

const setupSteps = [
  { n: "01", t: "Install Mutex", d: "Download for macOS, Windows, or sideload the Android beta." },
  { n: "02", t: "Add virtual audio driver", d: "Mutex bundles VB-Cable (Win) / BlackHole (mac). One-click install with consent prompt." },
  { n: "03", t: "Pick Mutex as mic in WhatsApp", d: "Open WhatsApp Web → Settings → Audio → Microphone → select Mutex Virtual Mic." },
  { n: "04", t: "Calibrate levels", d: "Mutex runs a 5-second tone test so the cloned stream lands at -12 dBFS." },
  { n: "05", t: "Pin a voice & call", d: "Select a voice from your library and hit dial — WhatsApp hears the clone." },
];

function SetupFlowSection() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="mb-14 max-w-2xl">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Routing setup</div>
        <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Route Mutex into <span className="text-gradient">WhatsApp</span> in five steps.
        </h2>
        <p className="mt-4 text-muted-foreground">Works with WhatsApp Web on desktop today. Android beta uses an in-call accessibility service to inject the virtual mic.</p>
      </div>
      <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        {setupSteps.map((s) => (
          <li key={s.n} className="glass rounded-3xl p-6">
            <div className="font-mono text-xs text-cyan-glow">{s.n}</div>
            <div className="mt-3 font-display text-base font-semibold">{s.t}</div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{s.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const tiers = [
  { name: "Basic", price: "$0", mins: "30 min / mo", feats: ["1 cloned voice", "English only", "Watermarked output"], cta: "Start free" },
  { name: "Pro", price: "$19", mins: "20 hrs / mo", feats: ["10 cloned voices", "12 languages", "Cloud sync", "Hotkeys"], cta: "Go Pro", highlight: true },
  { name: "Unlimited", price: "$49", mins: "Unmetered", feats: ["Unlimited voices", "All languages", "Team workspace", "Priority synth queue"], cta: "Contact us" },
];

function SubscriptionSection() {
  const used = 62;
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="mb-10 max-w-2xl">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Subscription & usage</div>
        <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Track every minute, <span className="text-gradient">live.</span>
        </h2>
      </div>
      <div className="mb-10 glass rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Pro plan · this cycle</div>
            <div className="mt-1 font-mono text-2xl">12h 24m <span className="text-sm text-muted-foreground">/ 20h</span></div>
          </div>
          <div className="text-xs text-muted-foreground">Resets in 9 days</div>
        </div>
        <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-white/5">
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all" style={{ width: `${used}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {tiers.map((t) => (
          <div key={t.name} className={`relative rounded-3xl p-6 ${t.highlight ? "bg-gradient-to-b from-primary/15 to-transparent ring-2 ring-cyan-glow" : "glass"}`}>
            {t.highlight && <span className="absolute right-5 top-5 rounded-full bg-cyan-glow/20 px-2 py-0.5 text-[10px] text-cyan-glow">Popular</span>}
            <div className="font-display text-lg">{t.name}</div>
            <div className="mt-2 font-display text-4xl">{t.price}<span className="text-sm text-muted-foreground"> /mo</span></div>
            <div className="mt-1 text-xs text-muted-foreground">{t.mins}</div>
            <ul className="mt-5 space-y-2 text-sm">
              {t.feats.map((f) => (
                <li key={f} className="flex items-center gap-2 text-muted-foreground"><Check className="h-4 w-4 text-cyan-glow" /> {f}</li>
              ))}
            </ul>
            <Link to="/auth" className={`mt-6 block w-full rounded-full px-5 py-2.5 text-center text-sm font-medium transition ${t.highlight ? "bg-gradient-to-r from-primary to-accent text-background hover:opacity-90" : "glass hover:bg-white/10"}`}>{t.cta}</Link>
          </div>
        ))}
      </div>
    </section>
  );
}

const powerItems = [
  {
    icon: BarChart3, title: "Analytics dashboard",
    body: (
      <div className="mt-4 space-y-2">
        {[
          { l: "Calls this week", v: "23", bar: 70 },
          { l: "Voice notes", v: "184", bar: 88 },
          { l: "Avg latency", v: "147ms", bar: 42 },
        ].map((r) => (
          <div key={r.l}>
            <div className="flex justify-between text-xs text-muted-foreground"><span>{r.l}</span><span className="font-mono text-foreground">{r.v}</span></div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-primary to-accent" style={{ width: `${r.bar}%` }} /></div>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: Keyboard, title: "Hotkey controls",
    body: (
      <div className="mt-4 space-y-2 text-xs">
        {[
          ["Mute / unmute", "⌥ M"],
          ["Next voice", "⌥ ]"],
          ["Speak typed text", "⌥ T"],
          ["Toggle passthrough", "⌥ P"],
        ].map(([l, k]) => (
          <div key={l} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
            <span className="text-muted-foreground">{l}</span>
            <kbd className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px]">{k}</kbd>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: Cloud, title: "Cloud sync",
    body: (
      <div className="mt-4">
        <p className="text-xs text-muted-foreground">End-to-end encrypted voiceprints, synced across desktop and mobile.</p>
        <div className="mt-4 flex items-center justify-center gap-3">
          {["macOS", "Win", "iOS", "Android"].map((d) => (
            <span key={d} className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-muted-foreground">{d}</span>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-primary/10 p-3 text-xs text-cyan-glow">
          <ShieldCheck className="h-4 w-4" /> Last sync · 2s ago
        </div>
      </div>
    ),
  },
  {
    icon: Languages, title: "Multilingual translation",
    body: (
      <div className="mt-4">
        <div className="rounded-2xl bg-white/[0.03] p-3 text-xs">
          <div className="text-muted-foreground">You speak</div>
          <div className="mt-1 text-foreground">"Good morning, how are you?"</div>
        </div>
        <div className="my-2 flex justify-center text-muted-foreground"><ArrowRight className="h-4 w-4 rotate-90" /></div>
        <div className="rounded-2xl bg-gradient-to-br from-primary/15 to-accent/15 p-3 text-xs">
          <div className="text-cyan-glow">Cloned voice outputs</div>
          <div className="mt-1 text-foreground">"E kàárọ̀, ṣé dáadáa ni?"</div>
        </div>
      </div>
    ),
  },
  {
    icon: GraduationCap, title: "Tutorial mode",
    body: (
      <ol className="mt-4 space-y-2 text-xs text-muted-foreground">
        {["Record a 30-second sample", "Approve consent + watermark", "Pick a target language", "Make your first call"].map((t, i) => (
          <li key={t} className="flex items-center gap-3">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/20 font-mono text-[10px] text-cyan-glow">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    icon: ShieldCheck, title: "Privacy safeguards",
    body: (
      <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
        <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Explicit consent recorded before any new clone.</li>
        <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Inaudible watermark on every synthesized frame.</li>
        <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Hardware-keyed vault, zero plaintext at rest.</li>
        <li className="flex gap-2"><Check className="h-4 w-4 text-cyan-glow" /> Ethical-use reminder before each session.</li>
      </ul>
    ),
  },
];

function PowerGridSection() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="mb-14 max-w-2xl">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Power tools</div>
        <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Everything you need <span className="text-gradient">around the call.</span>
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {powerItems.map((p) => (
          <article key={p.title} className="glass rounded-3xl p-6">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-accent/30 text-cyan-glow">
                <p.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-semibold">{p.title}</h3>
            </div>
            {p.body}
          </article>
        ))}
      </div>
    </section>
  );
}


const features = [
  { icon: Mic, title: "Real-time cloning", desc: "Sub-200ms round trip from mic to call. Conversations feel natural, not delayed." },
  { icon: Globe, title: "Multilingual", desc: "Speak English, output Yoruba, French, Spanish — speech-to-speech translation built in." },
  { icon: Lock, title: "Encrypted vault", desc: "Every voiceprint is encrypted at rest and protected by hardware-backed keys." },
  { icon: Play, title: "Voice library", desc: "Switch between cloned identities mid-call. Curate a roster of personas." },
  { icon: MicOff, title: "Seamless mute", desc: "One-tap mute/unmute with passthrough fallback to your raw voice." },
  { icon: Plus, title: "Works everywhere", desc: "Virtual audio driver pipes Mutex into WhatsApp, Zoom, Discord, Meet." },
];

const steps = [
  { title: "Mic capture", desc: "Raw input at low buffer for minimal jitter." },
  { title: "Stream to AI", desc: "WebRTC to the cloning engine of your choice." },
  { title: "Clone synth", desc: "Resemble, Deepgram or MorVoice generate the stream." },
  { title: "Virtual driver", desc: "VB-Cable / BlackHole exposes a fake mic device." },
  { title: "Call app", desc: "WhatsApp & friends hear your cloned voice." },
];

function AndroidCompanionSection() {
  return (
    <section id="android" className="mx-auto max-w-7xl px-6 py-24">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Android companion</div>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Your phone is the <span className="text-gradient">mic.</span>
          </h2>
          <p className="mt-5 max-w-md text-muted-foreground">
            Pair the Mutex Android app over the same Wi-Fi. Your phone captures the mic, the cloned stream is routed back into WhatsApp voice notes and live calls through an accessibility-level audio injector.
          </p>
          <ol className="mt-6 space-y-3 text-sm">
            {[
              { i: QrCode, t: "Scan the pairing QR from the desktop dashboard." },
              { i: Wifi, t: "Phone streams raw mic over LAN with <40ms hop." },
              { i: Smartphone, t: "Cloned audio injected as virtual mic in WhatsApp." },
              { i: ShieldCheck, t: "Per-session token, end-to-end encrypted on link." },
            ].map((row) => (
              <li key={row.t} className="flex items-start gap-3 text-muted-foreground">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-cyan-glow"><row.i className="h-4 w-4" /></span>
                <span>{row.t}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative">
          <div className="absolute inset-0 -z-10 blur-3xl">
            <div className="absolute left-1/4 top-1/4 h-64 w-64 rounded-full bg-accent/30" />
            <div className="absolute right-1/4 bottom-1/4 h-64 w-64 rounded-full bg-primary/30" />
          </div>
          <div className="glass mx-auto flex max-w-md flex-col gap-5 rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-cyan-glow animate-pulse" />
                Pixel 8 · Mutex companion
              </div>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] text-cyan-glow">paired</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/[0.03] p-4">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground">LAN hop</div>
                <div className="mt-1 font-mono text-2xl">28<span className="text-sm text-muted-foreground">ms</span></div>
              </div>
              <div className="rounded-2xl bg-white/[0.03] p-4">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Battery</div>
                <div className="mt-1 font-mono text-2xl">87<span className="text-sm text-muted-foreground">%</span></div>
              </div>
            </div>
            <div className="grid place-items-center rounded-2xl bg-gradient-to-br from-primary/15 to-accent/15 p-6">
              <div className="grid h-32 w-32 place-items-center rounded-2xl bg-background ring-1 ring-white/10">
                <QrCode className="h-20 w-20 text-foreground" />
              </div>
              <div className="mt-3 text-xs text-muted-foreground">Scan to pair a new device</div>
            </div>
            <button className="rounded-full bg-gradient-to-r from-primary to-accent px-5 py-2.5 text-sm font-semibold text-background">Route to WhatsApp voice note</button>
          </div>
        </div>
      </div>
    </section>
  );
}

