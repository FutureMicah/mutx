import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2, Play, Square, Mic, FileText, Wand2 } from "lucide-react";
import { synthesizeVoice, transcribeAudio } from "@/lib/api/voice.functions";

export function VoiceStudio({ activeVoiceName }: { activeVoiceName: string }) {
  const synth = useServerFn(synthesizeVoice);
  const stt = useServerFn(transcribeAudio);

  const [text, setText] = useState("Welcome to Mutex. This is my cloned voice — crisp, expressive, real.");
  const [stability, setStability] = useState(0.5);
  const [similarity, setSimilarity] = useState(0.75);
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // STT state
  const [recording, setRecording] = useState(false);
  const [sttBusy, setSttBusy] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const speak = async () => {
    setErr(null); setBusy(true);
    try {
      const { audioBase64, mime } = await synth({ data: { text, voiceName: activeVoiceName, stability, similarity, speed } });
      const url = `data:${mime};base64,${audioBase64}`;
      const a = new Audio(url);
      audioRef.current?.pause();
      audioRef.current = a;
      a.onended = () => setPlaying(false);
      await a.play();
      setPlaying(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "TTS failed");
    } finally { setBusy(false); }
  };

  const stop = () => { audioRef.current?.pause(); setPlaying(false); };

  const startRec = async () => {
    setErr(null); setTranscript(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const actualMime = rec.mimeType || mime || "audio/webm";
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: actualMime });
        const buf = await blob.arrayBuffer();
        const b64 = bufToB64(buf);
        setSttBusy(true);
        try {
          const out = await stt({ data: { audioBase64: b64, mime: actualMime } });
          setTranscript(out.transcript || "(no speech detected)");
        } catch (e) {
          setErr(e instanceof Error ? e.message : "Transcription failed");
        } finally { setSttBusy(false); }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Mic access denied");
    }
  };

  const stopRec = () => { recRef.current?.stop(); recRef.current = null; setRecording(false); };

  return (
    <div id="voice-studio" className="glass rounded-3xl p-6 lg:col-span-3 scroll-mt-24">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Voice studio</div>
          <h3 className="mt-2 font-display text-2xl font-semibold">ElevenLabs · Deepgram</h3>
          <p className="mt-1 text-xs text-muted-foreground">Real cloned-voice TTS and pro-grade transcription, powered by your active voice — <span className="text-foreground">{activeVoiceName}</span>.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* TTS */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><Wand2 className="h-3.5 w-3.5" /> Synthesize</div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            className="w-full rounded-lg bg-background/40 px-3 py-2 text-sm outline-none ring-1 ring-white/5 focus:ring-cyan-glow resize-none"
            placeholder="Type something for the cloned voice to say…"
          />
          <div className="mt-3 grid grid-cols-3 gap-3 text-[10px] uppercase tracking-widest text-muted-foreground">
            <Knob label="Stability" value={stability} onChange={setStability} />
            <Knob label="Similarity" value={similarity} onChange={setSimilarity} />
            <Knob label="Speed" value={speed} min={0.7} max={1.2} onChange={setSpeed} />
          </div>
          <div className="mt-4 flex items-center gap-2">
            {playing ? (
              <button onClick={stop} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop</button>
            ) : (
              <button onClick={speak} disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Speak as {activeVoiceName}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">MP3 · 128kbps · turbo v2.5</span>
          </div>
        </div>

        {/* STT */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><FileText className="h-3.5 w-3.5" /> Transcribe</div>
          <div className="flex items-center gap-2">
            {recording ? (
              <button onClick={stopRec} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop &amp; transcribe</button>
            ) : (
              <button onClick={startRec} disabled={sttBusy} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-glow to-primary px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {sttBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />} {sttBusy ? "Transcribing…" : "Record clip"}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">Deepgram nova-2 · smart format · diarize</span>
          </div>
          <div className="mt-3 min-h-[88px] rounded-lg bg-background/40 px-3 py-2 text-sm ring-1 ring-white/5">
            {transcript ? <p className="whitespace-pre-wrap">{transcript}</p> : <p className="text-xs text-muted-foreground">Transcripts appear here. Tap record, speak, and hit stop.</p>}
          </div>
        </div>
      </div>

      {err && <p className="mt-3 text-xs text-destructive">Error: {err}</p>}
    </div>
  );
}

function Knob({ label, value, onChange, min = 0, max = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between">
        <span>{label}</span>
        <span className="font-mono text-[10px] normal-case text-foreground">{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-cyan-glow" />
    </label>
  );
}

function pickMime(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/aac"];
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const c of candidates) { if (MediaRecorder.isTypeSupported(c)) return c; }
  return undefined;
}

function bufToB64(buf: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}
