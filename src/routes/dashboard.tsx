import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { synthesizeVoice, synthesizeFish } from "@/lib/api/voice.functions";
import { Mic, MicOff, Volume2, Keyboard, Bitcoin, Check, Copy, Activity, Plus, LogOut, Play, Square, Zap, Loader2 } from "lucide-react";

import logoAsset from "@/assets/mutex-logo.jpeg.asset.json";
import { useKeepAlive } from "@/hooks/use-keep-alive";
import { RecordingHistory } from "@/components/recording-history";
import { VoiceStudio } from "@/components/voice-studio";
import { AssistiveTouch, makeDefaultFabActions } from "@/components/assistive-touch";
import { LatencyMonitor } from "@/components/latency-monitor";
import { ConsentPanel } from "@/components/consent-panel";
import { VoiceLibrary } from "@/components/voice-library";
import { UsageMeter } from "@/components/usage-meter";
import { AuditViewer } from "@/components/audit-viewer";
import { LiveBridge } from "@/components/live-bridge";
import { VoiceChanger } from "@/components/voice-changer";
import { LocalClone } from "@/components/local-clone";
import { LiveLocalChanger } from "@/components/live-local-changer";
import { VoiceDialogue } from "@/components/voice-dialogue";
import { VoiceBlend } from "@/components/voice-blend";
import { BackgroundScenes } from "@/components/background-scenes";



export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Mutex" },
      { name: "description", content: "Manage voices, subscription, hotkeys, and live latency." },
      { property: "og:title", content: "Dashboard — Mutex" },
      { property: "og:description", content: "Manage voices, subscription, hotkeys, and live latency." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const VOICES = [
  { name: "Aurora", lang: "English · US", langCode: "en-US", accent: "american", seed: 101, sample: "Hi, I'm Aurora. This is how I'll sound on your call.", tag: "Warm · Female", gender: "female", gradient: "from-primary to-accent" },
  { name: "Kael", lang: "Yoruba · NG", langCode: "yo-NG", accent: "nigerian", seed: 202, sample: "Báwo ni? Èmi ni Kael. Mo lè bá ọ sọrọ ní èdè Yorùbá.", tag: "Calm · Male", gender: "male", gradient: "from-accent to-amber-400" },
  { name: "Sora", lang: "French · FR", langCode: "fr-FR", accent: "french", seed: 303, sample: "Bonjour, je suis Sora. Voici à quoi ressemble ma voix clonée.", tag: "Bright · Neutral", gender: "female", gradient: "from-cyan-glow to-primary" },
  { name: "Nyx", lang: "Spanish · MX", langCode: "es-MX", accent: "mexican", seed: 404, sample: "Hola, soy Nyx. Así sonaré en tus llamadas.", tag: "Deep · Male", gender: "male", gradient: "from-magenta-glow to-destructive" },
];


type Plan = { name: string; minutes: number; usd: number; btc: string; eth: string; usdt: string; tag?: string };
const PLANS: Plan[] = [
  { name: "1 Hour", minutes: 60, usd: 10, btc: "0.00009", eth: "0.0028", usdt: "10", tag: "Minimum" },
  { name: "5 Hours", minutes: 300, usd: 40, btc: "0.00036", eth: "0.011", usdt: "40", tag: "Best value" },
  { name: "Unlimited / 30 days", minutes: 99999, usd: 99, btc: "0.00088", eth: "0.027", usdt: "99" },
];
const TRIAL_SECONDS = 120; // 2 minutes free on signup




function Dashboard() {
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [planMinutes, setPlanMinutes] = useState(0);
  const [usedSeconds, setUsedSeconds] = useState(0);
  const [activeVoice, setActiveVoice] = useState(0);
  const [muted, setMuted] = useState(true);
  const [latency, setLatency] = useState(142);
  // Deterministic seed so SSR and client markup match (no hydration mismatch).
  const [history, setHistory] = useState<number[]>(() =>
    Array.from({ length: 40 }, (_, i) => Math.round(120 + 45 * Math.sin(i / 3.2) + 15 * Math.cos(i / 1.7))),
  );
  const [tts, setTts] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [loadingIdx, setLoadingIdx] = useState<number | null>(null);
  const [engineNote, setEngineNote] = useState("Neural voices (ElevenLabs · Fish Audio)");
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const evSynth = useServerFn(synthesizeVoice);
  const fishSynth = useServerFn(synthesizeFish);
  const micStreamRef = useRef<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [level, setLevel] = useState(0);
  const [keepAliveOn, setKeepAliveOn] = useState(false);
  const { active: keepAliveActive, supported: keepAliveSupported } = useKeepAlive(keepAliveOn);

  useEffect(() => {
    const u = localStorage.getItem("mutex_user");
    if (u) setUser(JSON.parse(u));
    setSubscribed(localStorage.getItem("mutex_sub") === "active");
    setPlanMinutes(Number(localStorage.getItem("mutex_plan_minutes") || 0));
    setUsedSeconds(Number(localStorage.getItem("mutex_used_seconds") || 0));
  }, []);

  // Live call-time meter: only counts while mic is live (unmuted) and user has remaining time
  const capacitySeconds = subscribed ? planMinutes * 60 : TRIAL_SECONDS;
  const remaining = Math.max(0, capacitySeconds - usedSeconds);
  const exhausted = remaining <= 0;

  useEffect(() => {
    if (muted || exhausted) return;
    const id = setInterval(() => {
      setUsedSeconds((s) => {
        const next = s + 1;
        localStorage.setItem("mutex_used_seconds", String(next));
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [muted, exhausted]);

  // (Live latency now handled by <LatencyMonitor /> — no mock loop needed.)


  // Load system TTS voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setSystemVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.onvoiceschanged = load;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  const pickVoice = (langCode: string, gender: string) => {
    if (!systemVoices.length) return null;
    const exact = systemVoices.filter((v) => v.lang.toLowerCase() === langCode.toLowerCase());
    const langOnly = systemVoices.filter((v) => v.lang.toLowerCase().startsWith(langCode.split("-")[0].toLowerCase()));
    const pool = exact.length ? exact : langOnly.length ? langOnly : systemVoices;
    const gendered = pool.find((v) => v.name.toLowerCase().includes(gender));
    return gendered || pool[0];
  };

  const browserSpeak = (text: string, voiceIdx: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      flash("Speech not supported in this browser");
      return;
    }
    window.speechSynthesis.cancel();
    const v = VOICES[voiceIdx];
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v.langCode;
    const sysVoice = pickVoice(v.langCode, v.gender);
    if (sysVoice) u.voice = sysVoice;
    u.rate = 1; u.pitch = 1;
    u.onstart = () => setSpeakingIdx(voiceIdx);
    u.onend = () => setSpeakingIdx(null);
    u.onerror = () => setSpeakingIdx(null);
    window.speechSynthesis.speak(u);
  };

  /** Neural preview: ElevenLabs first, Fish Audio as backup, device voice last. */
  const speak = async (text: string, voiceIdx: number) => {
    if (!text.trim()) return;
    if (loadingIdx !== null) return; // guard rapid clicks
    stopSpeak();
    const v = VOICES[voiceIdx];
    const key = `${v.name}|${v.seed}|${text}`;
    setLoadingIdx(voiceIdx);
    try {
      let src = audioCacheRef.current.get(key);
      if (!src) {
        let out: { audioBase64: string; mime: string };
        try {
          out = await evSynth({ data: { text, voiceName: v.name, accent: v.accent, seed: v.seed, modelId: "eleven_multilingual_v2", stability: 0.42, similarity: 0.88, style: 0.55, speakerBoost: true, speed: 1 } });
          setEngineNote("ElevenLabs neural voice");
        } catch {
          out = await fishSynth({ data: { text, model: "s2-pro", format: "mp3", seed: v.seed, temperature: 0.82, topP: 0.8, chunkLength: 260, normalize: true } });
          setEngineNote("Fish Audio neural voice");
        }
        src = `data:${out.mime};base64,${out.audioBase64}`;
        audioCacheRef.current.set(key, src);
      }
      const a = new Audio(src);
      audioElRef.current = a;
      a.onended = () => setSpeakingIdx(null);
      a.onerror = () => setSpeakingIdx(null);
      setSpeakingIdx(voiceIdx);
      await a.play();
    } catch {
      setEngineNote("Neural voices unavailable — using this device's voice");
      browserSpeak(text, voiceIdx);
    } finally {
      setLoadingIdx(null);
    }
  };

  const stopSpeak = () => {
    if (audioElRef.current) { audioElRef.current.pause(); audioElRef.current = null; }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingIdx(null);
  };

  const handleSpeak = () => {
    if (!tts.trim()) { flash("Type something first"); return; }
    void speak(tts, activeVoice);
  };


  // Real mic capture — turns on when unmuted
  useEffect(() => {
    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
      setLevel(0);
    };
    if (muted || exhausted) { stop(); return; }
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        micStreamRef.current = stream;
        const Ctx: typeof AudioContext = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
        const ctx = new Ctx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyserRef.current = analyser;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        // Real round-trip latency = AudioContext base latency + output latency
        const baseMs = Math.round(((ctx.baseLatency || 0) + ((ctx as AudioContext & { outputLatency?: number }).outputLatency || 0)) * 1000);
        if (baseMs > 0) setLatency(60 + baseMs);
        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x; }
          setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3));
          raf = requestAnimationFrame(tick);
        };
        tick();
        setMicError(null);
      } catch (e) {
        setMicError(e instanceof Error ? e.message : "Mic access denied");
        setMuted(true);
      }
    })();
    return stop;
  }, [muted, exhausted]);

  useEffect(() => {
    if (exhausted) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "m") { e.preventDefault(); setMuted((m) => !m); flash(`Mic ${!muted ? "muted" : "live"}`); }
      else if (e.key === "]") { e.preventDefault(); setActiveVoice((i) => (i + 1) % VOICES.length); flash("Next voice"); }
      else if (e.key === "[") { e.preventDefault(); setActiveVoice((i) => (i - 1 + VOICES.length) % VOICES.length); flash("Previous voice"); }
      else if (k === "t") { e.preventDefault(); handleSpeak(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exhausted, muted, tts, activeVoice, systemVoices]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1400);
  };

  const subscribe = (plan: Plan) => {
    localStorage.setItem("mutex_sub", "active");
    localStorage.setItem("mutex_plan", plan.name);
    localStorage.setItem("mutex_plan_minutes", String(plan.minutes));
    localStorage.setItem("mutex_used_seconds", "0");
    setSubscribed(true);
    setPlanMinutes(plan.minutes);
    setUsedSeconds(0);
    flash(`${plan.name} activated`);
  };

  const logout = () => {
    localStorage.removeItem("mutex_user");
    localStorage.removeItem("mutex_sub");
    localStorage.removeItem("mutex_plan_minutes");
    localStorage.removeItem("mutex_used_seconds");
    window.location.href = "/";
  };

  if (!user) {
    return (
      <main className="min-h-screen grid place-items-center px-6">
        <div className="glass max-w-md rounded-3xl p-10 text-center">
          <h1 className="font-display text-2xl font-semibold">Sign in required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Create a Mutex account to claim your 2 free minutes.</p>
          <Link to="/auth" className="mt-6 inline-flex rounded-full bg-gradient-to-r from-primary to-accent px-6 py-2.5 text-sm font-semibold text-background">Continue to sign in</Link>
        </div>
      </main>
    );
  }

  // Trial exhausted → must subscribe (min 1 hour / $10)
  if (!subscribed && exhausted) return <SubscribeGate user={user} plans={PLANS} onSubscribe={subscribe} onLogout={logout} reason="trial-exhausted" />;
  // Subscription used up → renew
  if (subscribed && exhausted) return <SubscribeGate user={user} plans={PLANS} onSubscribe={subscribe} onLogout={logout} reason="plan-exhausted" />;




  return (
    <main className="min-h-screen w-full">
      <header className="relative z-30 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={logoAsset.url} alt="Mutex" className="h-10 w-10 rounded-xl object-cover mix-blend-screen" />
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </Link>
        <div className="flex items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground md:block">{user.email}</span>
          <Link to="/guide" className="rounded-full glass px-4 py-2 hover:bg-white/10">Guide</Link>
          <button
            onClick={() => { if (!keepAliveSupported) { flash("Keep-alive not supported in this browser"); return; } setKeepAliveOn((v) => !v); flash(`Keep-alive ${!keepAliveOn ? "on" : "off"}`); }}
            className={`flex items-center gap-2 rounded-full px-4 py-2 transition ${keepAliveOn ? "bg-gradient-to-r from-primary to-accent text-background" : "glass hover:bg-white/10"}`}
            title="Prevents screen sleep + tab throttling during long calls"
          >
            <Zap className={`h-4 w-4 ${keepAliveActive ? "animate-pulse" : ""}`} />
            <span className="hidden sm:inline">Keep alive{keepAliveOn ? " · on" : ""}</span>
          </button>
          <button onClick={logout} className="flex items-center gap-2 rounded-full glass px-4 py-2 hover:bg-white/10"><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-6 pb-16 lg:grid-cols-3">
        {/* Live status */}
        <div className="glass rounded-3xl p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Live session</div>
              <h2 className="mt-2 font-display text-2xl font-semibold truncate">{muted ? "Passthrough mic" : `Cloned: ${VOICES[activeVoice].name}`}</h2>
            </div>
            <button onClick={() => setMuted((m) => !m)} className={`relative grid h-20 w-20 shrink-0 place-items-center rounded-full transition ${muted ? "bg-gradient-to-br from-destructive to-amber-500" : "bg-gradient-to-br from-primary to-accent"}`}>
              {!muted && <span className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-cyan-glow/60" style={{ transform: `scale(${1 + level * 0.35})`, opacity: 0.4 + level * 0.6, transition: "transform 80ms linear" }} />}
              {muted ? <MicOff className="h-7 w-7 text-background" /> : <Mic className="h-7 w-7 text-background" />}
            </button>
          </div>
          {micError && <p className="mt-3 text-xs text-destructive">Mic error: {micError}. Click the mic to retry — your browser must grant microphone access.</p>}

          {/* Real-time usage / call-time meter */}
          <div className="mt-6">
            <UsageMeter
              capacitySeconds={capacitySeconds}
              usedSeconds={Math.min(usedSeconds, capacitySeconds)}
              live={!muted && !exhausted}
              planLabel={subscribed ? (planMinutes >= 99999 ? "Unmetered" : `${planMinutes} min plan`) : "Free trial · 2 min"}
              onTopUp={() => { setUsedSeconds(capacitySeconds); localStorage.setItem("mutex_used_seconds", String(capacitySeconds)); }}
            />
            {!subscribed && (
              <p className="mt-2 text-[11px] text-muted-foreground">When your 2 free minutes run out, you'll need to subscribe (minimum 1 hour for $10).</p>
            )}
          </div>


          <div className="mt-4">
            <LatencyMonitor />
          </div>
        </div>



        {/* Hotkeys */}
        <div className="glass rounded-3xl p-6">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground"><Keyboard className="h-4 w-4" /> Global hotkeys</div>
          <h3 className="mt-2 font-display text-lg font-semibold">Live now</h3>
          <div className="mt-4 space-y-2 text-xs">
            {[["Mute / unmute", "Alt + M"], ["Next voice", "Alt + ]"], ["Previous voice", "Alt + ["], ["Speak typed text", "Alt + T"]].map(([l, k]) => (
              <div key={l} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                <span className="text-muted-foreground">{l}</span>
                <kbd className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px]">{k}</kbd>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <input value={tts} onChange={(e) => setTts(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") handleSpeak(); }} placeholder={`Type to speak as ${VOICES[activeVoice].name}…`} className="w-full rounded-lg bg-white/[0.03] px-3 py-2 text-xs outline-none ring-1 ring-white/5 focus:ring-cyan-glow" />
            {speakingIdx !== null
              ? <button onClick={stopSpeak} className="rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-background inline-flex items-center gap-1"><Square className="h-3 w-3" /> Stop</button>
              : <button onClick={handleSpeak} className="rounded-lg bg-gradient-to-r from-primary to-accent px-3 py-2 text-xs font-semibold text-background">Speak</button>}
          </div>
          <p className="mt-2 text-[10px] text-muted-foreground">{engineNote}. Tone is locked per voice, so every play sounds the same.</p>
        </div>

        {/* Voice library */}
        <div className="glass rounded-3xl p-6 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Voice library</div>
              <h3 className="mt-2 font-display text-2xl font-semibold">Switch mid-call</h3>
            </div>
            <button onClick={() => { document.getElementById("voice-studio")?.scrollIntoView({ behavior: "smooth", block: "start" }); flash("Record a clip in Voice Studio below"); }} className="inline-flex items-center gap-2 rounded-full glass px-4 py-2 text-xs hover:bg-white/10"><Plus className="h-4 w-4" /> Clone new voice</button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            {VOICES.map((v, i) => (
              <div key={v.name} className={`relative overflow-hidden rounded-2xl p-5 transition ${i === activeVoice ? "ring-2 ring-cyan-glow bg-white/[0.04]" : "bg-white/[0.02] hover:bg-white/[0.04]"}`}>
                <div className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br ${v.gradient} opacity-30 blur-2xl`} />
                <button onClick={() => { setActiveVoice(i); flash(`Switched to ${v.name}`); }} className="block w-full text-left">
                  <div className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${v.gradient} text-background`}><Volume2 className="h-4 w-4" /></div>
                  <div className="mt-4 font-display text-base font-semibold">{v.name}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{v.lang}</div>
                  <div className="mt-2 inline-flex rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-muted-foreground">{v.tag}</div>
                </button>
                <div className="mt-3 flex items-center justify-between gap-2">
                  {i === activeVoice
                    ? <div className="flex items-center gap-1 text-[10px] text-cyan-glow"><span className="h-1.5 w-1.5 rounded-full bg-cyan-glow animate-pulse" /> Active</div>
                    : <span className="text-[10px] text-muted-foreground">Tap to select</span>}
                  <button
                    onClick={() => { if (speakingIdx === i) stopSpeak(); else void speak(v.sample, i); }}
                    disabled={loadingIdx !== null && loadingIdx !== i}
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium hover:bg-white/20 disabled:opacity-40"
                    aria-label={`Preview ${v.name}`}
                  >
                    {loadingIdx === i
                      ? <><Loader2 className="h-3 w-3 animate-spin" /> Loading</>
                      : speakingIdx === i ? <><Square className="h-3 w-3" /> Stop</> : <><Play className="h-3 w-3" /> Preview</>}
                  </button>

                </div>
              </div>
            ))}
          </div>
        </div>

        <VoiceChanger />
        <LocalClone />
        <LiveLocalChanger />
        <VoiceDialogue />
        <VoiceBlend />
        <BackgroundScenes />
        <div className="lg:col-span-3">
          <LiveBridge />
        </div>
        <div className="lg:col-span-3">
          <ConsentPanel />
        </div>
        <div className="lg:col-span-3">
          <AuditViewer />
        </div>
        <div className="lg:col-span-3">
          <VoiceLibrary />
        </div>


        <VoiceStudio activeVoiceName={VOICES[activeVoice].name} />
        <RecordingHistory activeVoiceName={VOICES[activeVoice].name} />
      </section>

      {toast && (
        <div className="fixed bottom-8 left-1/2 z-[80] -translate-x-1/2 rounded-full glass px-5 py-2.5 text-sm shadow-[var(--shadow-glow-cyan)]">
          {toast}
        </div>
      )}

      <AssistiveTouch
        actions={makeDefaultFabActions({
          muted,
          toggleMute: () => { setMuted((m) => !m); flash(`Mic ${!muted ? "muted" : "live"}`); },
          nextVoice: () => { setActiveVoice((i) => (i + 1) % VOICES.length); flash("Next voice"); },
          prevVoice: () => { setActiveVoice((i) => (i - 1 + VOICES.length) % VOICES.length); flash("Previous voice"); },
          openStudio: () => { document.getElementById("voice-studio")?.scrollIntoView({ behavior: "smooth", block: "start" }); },
        })}
      />
    </main>
  );
}

function SubscribeGate({ user, plans, onSubscribe, onLogout, reason = "trial-exhausted" }: { user: { email: string }; plans: Plan[]; onSubscribe: (p: Plan) => void; onLogout: () => void; reason?: "trial-exhausted" | "plan-exhausted" }) {
  const [picked, setPicked] = useState<Plan>(plans[0]);
  const [chain, setChain] = useState<"btc" | "eth" | "usdt">("btc");
  const addr = {
    btc: "bc1qmutex9k7v3hpklm0xs5e8jq4r2t6yhdcvwxn",
    eth: "0x9F4B3a8E2c1Df5e6A7C9b0E4d3F8a5C2b7E1D9F0",
    usdt: "TMutexUsd9Tq7v4hKpLm0xS5e8jQ4R2T6yHdCv",
  }[chain];
  const amount = picked[chain];
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const heading = reason === "trial-exhausted"
    ? "Your 2 free minutes are up."
    : "Plan minutes exhausted.";
  const sub = reason === "trial-exhausted"
    ? "Top up to keep cloning. The minimum is 1 hour of call time for $10 — pay with crypto."
    : "Add more call time to keep your line live. Minimum 1 hour for $10.";

  return (
    <main className="min-h-screen w-full">
      <header className="relative z-30 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={logoAsset.url} alt="Mutex" className="h-10 w-10 rounded-xl object-cover mix-blend-screen" />
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </Link>
        <button onClick={onLogout} className="flex items-center gap-2 rounded-full glass px-4 py-2 text-sm hover:bg-white/10"><LogOut className="h-4 w-4" /> Sign out</button>
      </header>

      <section className="mx-auto max-w-5xl px-6 pb-24 pt-6">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{user.email}</div>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          {heading.split(" ").slice(0, -1).join(" ")} <span className="text-gradient">{heading.split(" ").slice(-1)}</span>
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">{sub}</p>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <button key={p.name} onClick={() => setPicked(p)} className={`relative rounded-3xl p-6 text-left transition ${picked.name === p.name ? "bg-gradient-to-b from-primary/15 to-transparent ring-2 ring-cyan-glow" : "glass hover:bg-white/[0.06]"}`}>
              {p.tag && <span className="absolute right-5 top-5 rounded-full bg-cyan-glow/20 px-2 py-0.5 text-[10px] text-cyan-glow">{p.tag}</span>}
              <div className="font-display text-lg">{p.name}</div>
              <div className="mt-2 font-display text-3xl">${p.usd}</div>
              <div className="mt-1 text-xs text-muted-foreground">{p.minutes >= 99999 ? "Unmetered · 30 days" : `${p.minutes} min of call time`}</div>
              <div className="mt-2 font-mono text-[11px] text-muted-foreground">{p.btc} BTC · {p.eth} ETH · {p.usdt} USDT</div>
              {picked.name === p.name && <div className="mt-3 inline-flex items-center gap-1 text-[11px] text-cyan-glow"><Check className="h-3 w-3" /> selected</div>}
            </button>
          ))}
        </div>



        <div className="mt-8 glass rounded-3xl p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Bitcoin className="h-5 w-5 text-cyan-glow" />
            <span className="font-display text-lg">Pay with crypto</span>
            <div className="ml-auto flex gap-1 rounded-full bg-white/[0.04] p-1 text-xs">
              {(["btc", "eth", "usdt"] as const).map((c) => (
                <button key={c} onClick={() => setChain(c)} className={`rounded-full px-3 py-1 uppercase tracking-wider ${chain === c ? "bg-gradient-to-r from-primary to-accent text-background" : "text-muted-foreground"}`}>{c}</button>
              ))}
            </div>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto]">
            <div className="rounded-2xl bg-white/[0.03] p-5">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Send exactly</div>
              <div className="mt-1 font-mono text-2xl">{amount} <span className="text-sm uppercase text-muted-foreground">{chain}</span></div>
              <div className="mt-4 text-[10px] uppercase tracking-widest text-muted-foreground">To address</div>
              <div className="mt-1 flex items-center gap-2 rounded-lg bg-background/60 px-3 py-2 font-mono text-xs">
                <span className="truncate">{addr}</span>
                <button onClick={copy} className="ml-auto shrink-0 rounded-md bg-white/10 px-2 py-1 text-[10px] hover:bg-white/20">{copied ? "copied" : <span className="flex items-center gap-1"><Copy className="h-3 w-3" /> copy</span>}</button>
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">Subscription activates after 1 network confirmation (typically 2–10 minutes).</p>
            </div>
            <div className="grid place-items-center rounded-2xl bg-white/[0.03] p-5">
              <div className="grid h-40 w-40 place-items-center rounded-xl bg-background ring-1 ring-white/10">
                <QRPlaceholder />
              </div>
              <div className="mt-2 text-[10px] text-muted-foreground">Scan with wallet</div>
            </div>
          </div>
          <button onClick={() => onSubscribe(picked)} className="mt-6 w-full rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)]">
            I sent the payment — unlock dashboard
          </button>
        </div>
      </section>
    </main>
  );
}

function QRPlaceholder() {
  const cells = Array.from({ length: 144 }, (_, i) => ((i * 7919) % 13) > 6);
  return (
    <div className="grid grid-cols-12 gap-px p-2">
      {cells.map((on, i) => (
        <span key={i} className={`h-2 w-2 ${on ? "bg-foreground" : "bg-transparent"}`} />
      ))}
    </div>
  );
}
