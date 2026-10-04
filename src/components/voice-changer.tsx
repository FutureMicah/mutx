import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square, Wand2, Waves, Zap } from "lucide-react";
import { changeVoice, transcribeAudio, synthesizeVoice } from "@/lib/api/voice.functions";
import { createRecorder } from "@/lib/recording";
import { playThroughStream } from "@/lib/stream-bus";
import { friendlyVoiceError } from "@/lib/friendly-error";

type Mode = "ai" | "retell" | "live";
const VOICES = ["Aurora", "Kael", "Sora", "Nyx"];

const blobToBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = rej;
    r.readAsDataURL(b);
  });

/** Granular pitch shifter: two crossfaded delay taps sweeping at a rate set by pitch ratio. */
function makePitchShifter(ctx: AudioContext, getRatio: () => number) {
  const size = 2048;
  const node = ctx.createScriptProcessor(size, 1, 1);
  const win = Math.floor(ctx.sampleRate * 0.05);
  const buf = new Float32Array(win * 4);
  let w = 0, phase = 0;
  node.onaudioprocess = (e) => {
    const inp = e.inputBuffer.getChannelData(0);
    const out = e.outputBuffer.getChannelData(0);
    const step = 1 - getRatio();
    for (let i = 0; i < inp.length; i++) {
      buf[w] = inp[i];
      phase = (phase + step / win + 1) % 1;
      let s = 0;
      for (const off of [0, 0.5]) {
        const p = (phase + off) % 1;
        const d = p * win;
        let idx = w - d - 1;
        while (idx < 0) idx += buf.length;
        const i0 = Math.floor(idx), f = idx - i0;
        const v = buf[i0 % buf.length] * (1 - f) + buf[(i0 + 1) % buf.length] * f;
        s += v * Math.sin(Math.PI * p);
      }
      out[i] = s * 0.8;
      w = (w + 1) % buf.length;
    }
  };
  return node;
}

export function VoiceChanger() {
  const [mode, setMode] = useState<Mode>("ai");
  const [voice, setVoice] = useState("Aurora");
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [pitch, setPitch] = useState(1.3);
  const [live, setLive] = useState(false);

  const recRef = useRef<{ rec: MediaRecorder; mime: string; stream: MediaStream } | null>(null);
  const liveRef = useRef<{ ctx: AudioContext; stream: MediaStream } | null>(null);
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;

  const change = useServerFn(changeVoice);
  const transcribe = useServerFn(transcribeAudio);
  const speak = useServerFn(synthesizeVoice);

  useEffect(() => () => { stopLive(); recRef.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const startRec = async () => {
    setStatus(""); setOutUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const { rec, mime } = createRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); process(new Blob(chunks, { type: mime }), mime); };
      rec.start();
      recRef.current = { rec, mime, stream };
      setRecording(true);
    } catch (e) { setStatus(friendlyVoiceError(e)); }
  };
  const stopRec = () => { recRef.current?.rec.stop(); setRecording(false); };

  const process = async (blob: Blob, mime: string) => {
    if (blob.size < 2000) { setStatus("Recording too short — speak for at least a second."); return; }
    setBusy(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      let b64: string;
      if (mode === "ai") {
        setStatus("Changing your voice…");
        b64 = (await change({ data: { audioBase64, mime, voiceName: voice } })).audioBase64;
      } else {
        setStatus("Listening to your words…");
        const t = await transcribe({ data: { audioBase64, mime } });
        if (!t.transcript.trim()) throw new Error("No speech detected — try again closer to the mic.");
        setStatus(`Re-speaking: "${t.transcript.slice(0, 60)}"`);
        b64 = (await speak({ data: { text: t.transcript, voiceName: voice } })).audioBase64;
      }
      const url = `data:audio/mpeg;base64,${b64}`;
      setOutUrl(url);
      playThroughStream(url) ?? new Audio(url).play();
      setStatus("Done — playing changed voice.");
    } catch (e) { setStatus(friendlyVoiceError(e)); }
    finally { setBusy(false); }
  };

  const startLive = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const ctx = new AudioContext({ latencyHint: "interactive" });
      const src = ctx.createMediaStreamSource(stream);
      const shifter = makePitchShifter(ctx, () => pitchRef.current);
      src.connect(shifter).connect(ctx.destination);
      liveRef.current = { ctx, stream };
      setLive(true);
      setStatus("Live — use headphones to avoid feedback.");
    } catch (e) { setStatus(friendlyVoiceError(e)); }
  };
  function stopLive() {
    liveRef.current?.stream.getTracks().forEach((t) => t.stop());
    liveRef.current?.ctx.close().catch(() => {});
    liveRef.current = null;
    setLive(false);
  }

  const modes: { id: Mode; label: string; hint: string; icon: typeof Wand2 }[] = [
    { id: "ai", label: "AI voice changer", hint: "Keeps your emotion, swaps the voice · 1–3 s delay", icon: Wand2 },
    { id: "retell", label: "Transcribe & re-speak", hint: "Your words spoken by the chosen voice", icon: Waves },
    { id: "live", label: "Instant pitch shift", hint: "Real-time, no delay, free effect", icon: Zap },
  ];

  return (
    <div className="glass rounded-3xl p-6 lg:col-span-3">
      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Voice changer</div>
      <h3 className="mt-2 font-display text-lg font-semibold">Speak — hear it in another voice</h3>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {modes.map((m) => (
          <button key={m.id} onClick={() => { if (live) stopLive(); setMode(m.id); setStatus(""); }}
            className={`rounded-2xl p-3 text-left ring-1 transition ${mode === m.id ? "bg-primary/15 ring-primary" : "bg-white/[0.03] ring-white/10 hover:bg-white/[0.06]"}`}>
            <div className="flex items-center gap-2 text-sm font-semibold"><m.icon className="h-4 w-4" />{m.label}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">{m.hint}</div>
          </button>
        ))}
      </div>

      {mode !== "live" ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Target voice"
            className="rounded-full bg-background/60 px-3 py-2 text-sm ring-1 ring-white/10">
            {VOICES.map((v) => <option key={v}>{v}</option>)}
          </select>
          {!recording ? (
            <button onClick={startRec} disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-5 py-2 text-sm font-semibold text-background disabled:opacity-50">
              <Mic className="h-4 w-4" /> {busy ? "Working…" : "Hold a phrase — start"}
            </button>
          ) : (
            <button onClick={stopRec} className="inline-flex items-center gap-2 rounded-full bg-destructive px-5 py-2 text-sm font-semibold text-destructive-foreground">
              <Square className="h-4 w-4" /> Stop & change
            </button>
          )}
          {outUrl && <audio controls src={outUrl} className="h-9 max-w-full" />}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="block text-xs text-muted-foreground">
            Pitch {pitch.toFixed(2)}× ({pitch > 1 ? "higher" : pitch < 1 ? "deeper" : "normal"})
            <input type="range" min={0.6} max={1.6} step={0.05} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="mt-1 w-full" />
          </label>
          <button onClick={live ? stopLive : startLive}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold ${live ? "bg-destructive text-destructive-foreground" : "bg-gradient-to-r from-primary to-accent text-background"}`}>
            {live ? <><Square className="h-4 w-4" /> Stop live</> : <><Zap className="h-4 w-4" /> Go live</>}
          </button>
        </div>
      )}
      {status && <p className="mt-3 text-sm text-muted-foreground" role="status">{status}</p>}
    </div>
  );
}
