import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square, Wand2, Waves, Zap, Upload, MonitorPlay, Trash2 } from "lucide-react";
import { loadCloned, saveCloned, toCleanWav, type ClonedVoice } from "@/lib/cloned-voices";
import { loadPresets, savePresets, type VoicePreset } from "@/lib/presets";
import { changeVoice, cloneElevenVoice, transcribeAudio, synthesizeVoice } from "@/lib/api/voice.functions";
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
  const [cloned, setCloned] = useState<ClonedVoice[]>([]);
  const [cleanAudio, setCleanAudio] = useState(true);
  const [emotion, setEmotion] = useState(0.5);
  const [outPitch, setOutPitch] = useState(1);
  const [cloneName, setCloneName] = useState("");
  const [sample, setSample] = useState<{ wav: Blob; seconds: number; url: string } | null>(null);
  const [capturing, setCapturing] = useState<"" | "mic" | "tab">("");
  const capRef = useRef<{ rec: MediaRecorder; stream: MediaStream; started: number } | null>(null);
  const [capSecs, setCapSecs] = useState(0);
  const clone = useServerFn(cloneElevenVoice);
  useEffect(() => setCloned(loadCloned()), []);
  const [presets, setPresets] = useState<VoicePreset[]>([]);
  const [presetName, setPresetName] = useState("");
  useEffect(() => setPresets(loadPresets()), []);
  const applyPreset = (p: VoicePreset) => {
    setMode(p.mode as Mode); setVoice(p.voice); setEmotion(p.emotion); setOutPitch(p.outPitch); setCleanAudio(p.cleanAudio);
    setStatus(`Preset "${p.name}" applied.`);
  };
  const savePreset = () => {
    const name = presetName.trim() || `Preset ${presets.length + 1}`;
    const next = [...presets.filter((p) => p.name !== name), { id: String(Date.now()), name, mode, voice, emotion, outPitch, cleanAudio }];
    setPresets(next); savePresets(next); setPresetName("");
    setStatus(`Saved "${name}".`);
  };
  const removePreset = (id: string) => {
    const n = presets.filter((p) => p.id !== id);
    setPresets(n); savePresets(n);
  };
  useEffect(() => {
    if (!capturing) return;
    const iv = window.setInterval(() => capRef.current && setCapSecs(Math.floor((Date.now() - capRef.current.started) / 1000)), 250);
    return () => clearInterval(iv);
  }, [capturing]);

  const useSampleBlob = async (b: Blob) => {
    try {
      setStatus("Preparing sample…");
      const { wav, seconds } = await toCleanWav(b);
      if (seconds < 20) { setSample(null); setStatus(`Sample is ${seconds.toFixed(0)} s — at least 20 seconds of clear speech is needed.`); return; }
      setSample({ wav, seconds, url: URL.createObjectURL(wav) });
      setStatus(`Sample ready · ${Math.round(seconds)} s${seconds > 180 ? " (first 3 min used)" : ""}.`);
    } catch { setStatus("Couldn't read that file. Try an mp3, wav, m4a, mp4 or webm."); }
  };

  const startCapture = async (kind: "mic" | "tab") => {
    try {
      let stream: MediaStream;
      if (kind === "tab") {
        const d = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        d.getVideoTracks().forEach((t) => t.stop());
        if (!d.getAudioTracks().length) { setStatus("No sound shared — pick the tab playing the video and tick \"Share audio\"."); return; }
        stream = new MediaStream(d.getAudioTracks());
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: cleanAudio, echoCancellation: cleanAudio } });
      }
      const { rec, mime } = createRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setCapturing(""); useSampleBlob(new Blob(chunks, { type: mime })); };
      rec.start(1000);
      capRef.current = { rec, stream, started: Date.now() };
      setCapSecs(0); setCapturing(kind);
      setStatus(kind === "tab" ? "Capturing the video's sound — let it play at least 20 s." : "Recording — speak for at least 20 s.");
    } catch (e) { setStatus(friendlyVoiceError(e)); }
  };

  const runClone = async () => {
    if (!sample) return;
    const name = cloneName.trim() || `Voice ${cloned.length + 1}`;
    setBusy(true); setStatus("Cloning voice…");
    try {
      const { voiceId } = await clone({ data: { name, audioBase64: await blobToBase64(sample.wav), removeNoise: cleanAudio } });
      const next = [{ name, voiceId, seconds: Math.round(sample.seconds), createdAt: Date.now() }, ...cloned];
      setCloned(next); saveCloned(next); setVoice(`clone:${voiceId}`); setSample(null); setCloneName("");
      setStatus(`"${name}" cloned. Speak with the AI voice changer to hear it.`);
    } catch (e) { setStatus(friendlyVoiceError(e)); }
    finally { setBusy(false); }
  };
  const removeClone = (id: string) => { const n = cloned.filter((c) => c.voiceId !== id); setCloned(n); saveCloned(n); if (voice === `clone:${id}`) setVoice("Aurora"); };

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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: cleanAudio, noiseSuppression: cleanAudio, autoGainControl: true } });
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
        const cloneId = voice.startsWith("clone:") ? voice.slice(6) : undefined;
        b64 = (await change({ data: { audioBase64, mime, voiceName: cloneId ? "Aurora" : voice, voiceId: cloneId, removeNoise: cleanAudio, style: emotion, stability: 1 - emotion * 0.7 } })).audioBase64;
      } else {
        setStatus("Listening to your words…");
        const t = await transcribe({ data: { audioBase64, mime } });
        if (!t.transcript.trim()) throw new Error("No speech detected — try again closer to the mic.");
        setStatus(`Re-speaking: "${t.transcript.slice(0, 60)}"`);
        if (voice.startsWith("clone:")) throw new Error("Cloned voices work with the AI voice changer mode.");
        b64 = (await speak({ data: { text: t.transcript, voiceName: voice, style: emotion, stability: 1 - emotion * 0.7 } })).audioBase64;
      }
      const url = `data:audio/mpeg;base64,${b64}`;
      setOutUrl(url);
      const el = playThroughStream(url) ?? new Audio(url);
      el.preservesPitch = false; el.playbackRate = outPitch;
      el.play().catch(() => {});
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

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Presets</span>
        {presets.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-xs ring-1 ring-white/10">
            <button onClick={() => applyPreset(p)}>{p.name}</button>
            <button onClick={() => removePreset(p.id)} aria-label={`Remove preset ${p.name}`} className="text-muted-foreground">×</button>
          </span>
        ))}
        <input value={presetName} onChange={(e) => setPresetName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") savePreset(); }}
          placeholder="Name current setup…" className="w-40 rounded-full bg-white/[0.06] px-3 py-1 text-xs ring-1 ring-white/10 placeholder:text-muted-foreground" />
        <button onClick={savePreset} className="rounded-full bg-white/[0.06] px-3 py-1 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">Save preset</button>
      </div>

      <div className="mt-5 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
        <div className="text-sm font-semibold">Clone a voice</div>
        <p className="mt-1 text-[11px] text-muted-foreground">Bring at least 20 seconds of one person speaking: upload an audio or video file, record with your mic, or capture the sound of a video playing in another tab. Only clone voices you have permission to use.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">
            <Upload className="h-3.5 w-3.5" /> Upload audio / video
            <input type="file" accept="audio/*,video/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) useSampleBlob(f); e.target.value = ""; }} />
          </label>
          {capturing ? (
            <button onClick={() => { if (capSecs < 20) { setStatus(`Keep going — ${20 - capSecs} s more needed.`); return; } capRef.current?.rec.stop(); }}
              className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground">
              <Square className="h-3.5 w-3.5" /> Stop · {capSecs}s {capSecs < 20 ? `/ 20s` : "✓"}
            </button>
          ) : (
            <>
              <button onClick={() => startCapture("mic")} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]"><Mic className="h-3.5 w-3.5" /> Record with mic</button>
              <button onClick={() => startCapture("tab")} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]"><MonitorPlay className="h-3.5 w-3.5" /> Capture a playing video</button>
            </>
          )}
        </div>
        {sample && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <audio controls src={sample.url} className="h-9 max-w-full" />
            <input value={cloneName} onChange={(e) => setCloneName(e.target.value)} placeholder="Name this voice" aria-label="Clone name"
              className="rounded-full bg-background/60 px-3 py-1.5 text-sm ring-1 ring-white/10 placeholder:text-muted-foreground" />
            <button onClick={runClone} disabled={busy} className="rounded-full bg-gradient-to-r from-primary to-accent px-4 py-1.5 text-xs font-semibold text-background disabled:opacity-50">{busy ? "Cloning…" : "Clone voice"}</button>
          </div>
        )}
        {cloned.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {cloned.map((c) => (
              <li key={c.voiceId} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ring-1 ${voice === `clone:${c.voiceId}` ? "bg-primary/15 ring-primary" : "bg-white/[0.04] ring-white/10"}`}>
                <button onClick={() => { setVoice(`clone:${c.voiceId}`); setMode("ai"); }}>{c.name} · {c.seconds}s</button>
                <button onClick={() => removeClone(c.voiceId)} aria-label={`Remove ${c.name}`}><Trash2 className="h-3 w-3" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-xs ring-1 ring-white/10">
          Remove background noise
          <button onClick={() => setCleanAudio(!cleanAudio)} role="switch" aria-checked={cleanAudio}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cleanAudio ? "bg-primary/20 text-primary" : "bg-white/10 text-muted-foreground"}`}>{cleanAudio ? "On" : "Off"}</button>
        </label>
        <label className="rounded-xl bg-white/[0.03] px-3 py-2 text-xs ring-1 ring-white/10">
          Emotion {Math.round(emotion * 100)}%
          <input type="range" min={0} max={1} step={0.05} value={emotion} onChange={(e) => setEmotion(Number(e.target.value))} className="mt-1 w-full" />
        </label>
        <label className="rounded-xl bg-white/[0.03] px-3 py-2 text-xs ring-1 ring-white/10">
          Pitch {outPitch.toFixed(2)}×
          <input type="range" min={0.85} max={1.15} step={0.01} value={outPitch} onChange={(e) => setOutPitch(Number(e.target.value))} className="mt-1 w-full" />
        </label>
      </div>

      {mode !== "live" ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Target voice"
            className="rounded-full bg-background/60 px-3 py-2 text-sm ring-1 ring-white/10">
            <optgroup label="Studio voices">{VOICES.map((v) => <option key={v}>{v}</option>)}</optgroup>
            {cloned.length > 0 && <optgroup label="Your cloned voices">{cloned.map((c) => <option key={c.voiceId} value={`clone:${c.voiceId}`}>{c.name}</option>)}</optgroup>}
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
