import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mic, MicOff, Play, Plus, Lock, Globe, ChevronDown, Square, X, Activity, Library, Sliders, ShieldCheck, GraduationCap, BarChart3, Keyboard, Cloud, Languages, CreditCard, Check, ArrowRight, Volume2, Zap, Command } from "lucide-react";
import voiceOrb from "@/assets/voice-orb.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mutex — Your voice, redefined" },
      { name: "description", content: "Real-time AI voice cloning for calls. Multilingual, secure, sub-200ms latency." },
      { property: "og:title", content: "Mutex — Your voice, redefined" },
      { property: "og:description", content: "Real-time AI voice cloning for calls. Multilingual, secure, sub-200ms latency." },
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
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-[var(--shadow-glow-cyan)]">
            <Lock className="h-4 w-4 text-background" strokeWidth={2.5} />
          </div>
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </div>
        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground transition">Features</a>
          <a href="#how" className="hover:text-foreground transition">How it works</a>
          <a href="#security" className="hover:text-foreground transition">Security</a>
        </nav>
        <button className="rounded-full glass px-5 py-2 text-sm font-medium hover:bg-white/10 transition">
          Get early access
        </button>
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
            <button className="rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)] hover:opacity-90 transition">
              Try Mutex free
            </button>
            <button className="rounded-full glass px-6 py-3 text-sm font-medium hover:bg-white/10 transition">
              Watch demo
            </button>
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
            <button className="mt-8 rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)] hover:opacity-90 transition">
              Read the trust whitepaper
            </button>
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-7xl px-6 py-10 text-sm text-muted-foreground">
        <div className="flex flex-col items-start justify-between gap-4 border-t border-border/40 pt-8 md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-cyan-glow" />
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
