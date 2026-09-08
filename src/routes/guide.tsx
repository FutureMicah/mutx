import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Mic, Cable, Radio, Headphones, Keyboard, Activity, ShieldCheck,
  Sparkles, Phone, MonitorSmartphone, ChevronDown, ArrowRight,
} from "lucide-react";
import logoAsset from "@/assets/mutex-logo.jpeg.asset.json";

export const Route = createFileRoute("/guide")({
  head: () => ({
    meta: [
      { title: "Mutex Guide — Set up cloning, routing & live calls" },
      { name: "description", content: "Step-by-step walkthroughs for Mutex: clone your voice with Fish Audio, route audio through BlackHole or VB-Cable, stream into WhatsApp, Telegram and OBS, and keep latency under 200ms." },
      { property: "og:title", content: "Mutex Guide — Set up cloning, routing & live calls" },
      { property: "og:description", content: "Clone your voice, route it into calls and streams, and tune latency below 200ms — one guide, every Mutex panel explained." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GuidePage,
});

type Section = {
  id: string;
  icon: typeof Mic;
  title: string;
  blurb: string;
  steps: string[];
  note?: string;
};

const SECTIONS: Section[] = [
  {
    id: "clone",
    icon: Mic,
    title: "1 · Clone your voice",
    blurb: "Record a clean reference, then let Fish Audio build the identity you speak through.",
    steps: [
      "Open the Dashboard and press Record in the Transcribe panel. Speak 30–60 seconds in your normal tone — no music, no other voices.",
      "Read varied sentences: a statement, a question, a laugh, a slow line. Range is what makes the clone sound human instead of flat.",
      "Stop recording. The clip lands in Recording History with its waveform, duration and validated file type.",
      "Hit A/B to compare Raw vs Humanized. Pick the take that sounds most like you at speaking distance.",
      "Open Voice Studio → Clone new voice, attach that clip as the reference, and save the identity.",
      "Type a line, choose a feeling and intensity, then press Speak to audition it. Keep Locked tone on so the timbre never drifts between plays.",
    ],
    note: "Tone changes between plays come from a new random seed. Locked tone pins the seed — change it only when you want a different timbre.",
  },
  {
    id: "routing",
    icon: Cable,
    title: "2 · Install a virtual audio cable",
    blurb: "Apps like WhatsApp can only pick a microphone the operating system exposes. A virtual cable is that microphone.",
    steps: [
      "macOS: install BlackHole 2ch (free). It appears as both an input and an output device.",
      "Windows: install VB-Audio Cable (or Voicemeeter Banana for mixing). CABLE Input is the output you send to; CABLE Output is the mic apps see.",
      "Reboot once so the driver registers with the OS audio stack.",
      "Back in Mutex → Live Bridge, open Live stream output mode. The device picker highlights detected virtual cables.",
      "Press Test input/output. You should see level movement on the meter — that confirms the cable is passing audio.",
    ],
    note: "On macOS, create a Multi-Output Device in Audio MIDI Setup (BlackHole + your headphones) if you also want to hear yourself.",
  },
  {
    id: "stream",
    icon: Radio,
    title: "3 · Send the clone into the cable",
    blurb: "Stream output mode pipes every synthesized line into the virtual device instead of your speakers.",
    steps: [
      "In Live stream output mode, select your virtual cable as the output device.",
      "Press Start stream output. The On Air indicator turns live and the level meter becomes active.",
      "Press Test playback — Mutex synthesizes a short line straight into the cable (falling back to a test tone if no API key is set).",
      "Turn on Headphone monitoring if you want to hear the clone locally while it streams.",
      "Adjust Gain so peaks sit below clipping; the meter should breathe, not pin to the top.",
    ],
  },
  {
    id: "calls",
    icon: Phone,
    title: "4 · Speak through WhatsApp, Telegram or a call",
    blurb: "The call app listens to the cable; Mutex speaks into it.",
    steps: [
      "Open WhatsApp / Telegram / Discord / Zoom settings → Microphone, and select BlackHole 2ch or CABLE Output.",
      "Start a call with a second device of yours first, so you can verify before it matters.",
      "In Mutex, type or speak your line and press Speak with stream output running.",
      "Hold your push-to-talk key (Space, V, B, Z or `) so audio only streams while you intend it to.",
      "Confirm the other device hears the cloned voice. If it hears silence, the app is still on the built-in mic — re-check the picker.",
    ],
    note: "For voice notes, start the WhatsApp recording, then press Speak in Mutex — the note captures whatever the selected mic receives.",
  },
  {
    id: "obs",
    icon: MonitorSmartphone,
    title: "5 · Live streaming with OBS",
    blurb: "Treat Mutex as an audio source, not a screen capture.",
    steps: [
      "In OBS, add Sources → Audio Input Capture and select your virtual cable.",
      "Keep Mutex stream output pointed at that same cable.",
      "Use the OBS mixer to balance the clone against game or desktop audio.",
      "Press Test playback in Mutex and watch the OBS meter move before going live.",
    ],
  },
  {
    id: "latency",
    icon: Activity,
    title: "6 · Get under 200 ms",
    blurb: "The latency monitor measures real round-trip delay, not an estimate.",
    steps: [
      "Open Latency Monitor and run Calibrate — it fires 12 probes and reports the median round trip.",
      "Set your threshold (default 200 ms). Breaches are timestamped and charted per ping.",
      "If you breach often: lower the buffer in Live Bridge, use a wired network, and close other audio apps.",
      "Configure escalation — toast vs modal, repeat count, quiet hours — and press Test alert to confirm you'll actually notice.",
      "For the lowest possible delay, pair the JUCE desktop companion (docs/juce-desktop-bridge.md); it replaces the HTTP ping with a loopback WebSocket probe.",
    ],
  },
  {
    id: "hotkeys",
    icon: Keyboard,
    title: "7 · Hotkeys & the assistive button",
    blurb: "Controls you can reach mid-call without hunting for a tab.",
    steps: [
      "Alt+M toggles mute with a click-free ramp — no pop in the call.",
      "Alt+] cycles voice identities; Alt+T opens Voice Studio.",
      "Hold your push-to-talk key to gate the stream open only while pressed.",
      "The floating assistive button is draggable — park it over any panel for one-tap mute, voice switch or Studio.",
    ],
  },
  {
    id: "safety",
    icon: ShieldCheck,
    title: "8 · Consent, watermarking & audit",
    blurb: "Cloning a voice is a permissioned act. Mutex keeps the paper trail.",
    steps: [
      "Record consent in the Consent panel before cloning any voice that isn't yours.",
      "Leave watermarking on — an inaudible 18 kHz marker is embedded in every render.",
      "Every synthesis writes an audit entry: timestamp, voice, model, watermark state, content hash.",
      "Use the Audit Viewer to search and filter, or Export audit log for JSON/CSV.",
    ],
  },
  {
    id: "usage",
    icon: Sparkles,
    title: "9 · Trial time & subscriptions",
    blurb: "Free minutes first, then hourly access.",
    steps: [
      "New accounts get 2 minutes of live voice time; the usage meter counts down while your mic is active.",
      "The ring shows burn rate in real time — switch it between time remaining and capacity in its settings.",
      "When the trial runs out the paywall opens automatically. The entry plan is 1 hour for $10, paid in crypto.",
      "Ring style, colour theme and metric choice are saved to your preferences.",
    ],
  },
];

function GuidePage() {
  const [open, setOpen] = useState<string | null>("clone");

  return (
    <main className="min-h-screen w-full overflow-x-hidden">
      <header className="relative z-30 mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={logoAsset.url} alt="Mutex logo" className="h-10 w-10 rounded-xl object-cover mix-blend-screen" />
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </Link>
        <Link to="/dashboard" className="rounded-full glass px-5 py-2 text-sm font-medium hover:bg-white/10 transition">
          Open dashboard
        </Link>
      </header>

      <section className="mx-auto max-w-5xl px-6 pb-10 pt-4">
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Guide</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Every part of Mutex, in order
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Follow this top to bottom once. By the end you'll have a cloned voice that sounds
          human, routed through a virtual cable, playing inside a real call — with latency you
          can measure.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background transition hover:opacity-90"
          >
            Start with step 1 <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#latency"
            className="inline-flex items-center gap-2 rounded-full glass px-6 py-3 text-sm font-medium transition hover:bg-white/10"
          >
            <Headphones className="h-4 w-4" /> Fix my latency
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-5xl space-y-3 px-6 pb-24">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const isOpen = open === s.id;
          return (
            <article key={s.id} id={s.id} className="glass rounded-2xl scroll-mt-24">
              <button
                onClick={() => setOpen(isOpen ? null : s.id)}
                aria-expanded={isOpen}
                className="flex w-full items-start gap-4 px-5 py-5 text-left"
              >
                <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-semibold tracking-tight">{s.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{s.blurb}</span>
                </span>
                <ChevronDown
                  className={`mt-2 h-5 w-5 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
              </button>

              {isOpen && (
                <div className="border-t border-white/5 px-5 py-5 sm:pl-19">
                  <ol className="space-y-3">
                    {s.steps.map((step, i) => (
                      <li key={i} className="flex gap-3 text-sm leading-relaxed text-muted-foreground">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/5 text-xs font-semibold text-foreground">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                  {s.note && (
                    <p className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">Note · </span>
                      {s.note}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
