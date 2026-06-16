import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2, Play, Square, Mic, FileText, Wand2, AlertTriangle } from "lucide-react";
import { synthesizeVoice, transcribeAudio, ACCENT_VOICES } from "@/lib/api/voice.functions";
import { createRecorder, bufToB64 } from "@/lib/recording";

type DiagState = "idle" | "requesting-mic" | "recording" | "encoding" | "uploading" | "done" | "error";

export function VoiceStudio({ activeVoiceName }: { activeVoiceName: string }) {
  const synth = useServerFn(synthesizeVoice);
  const stt = useServerFn(transcribeAudio);

  const [text, setText] = useState("Welcome to Mutex. This is my cloned voice — crisp, expressive, real.");
  const [stability, setStability] = useState(0.45);
  const [similarity, setSimilarity] = useState(0.8);
  const [style, setStyle] = useState(0.55);
  const [speed, setSpeed] = useState(1);
  const [speakerBoost, setSpeakerBoost] = useState(true);
  const [accent, setAccent] = useState<string>("default");
  const [modelId, setModelId] = useState<"eleven_multilingual_v2" | "eleven_turbo_v2_5">("eleven_multilingual_v2");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // STT + diagnostics
  const [recording, setRecording] = useState(false);
  const [sttBusy, setSttBusy] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [diag, setDiag] = useState<{ state: DiagState; mime?: string; attempts?: string[]; bytes?: number; lastError?: string }>({ state: "idle" });
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const speak = async () => {
    setErr(null); setBusy(true);
    try {
      const { audioBase64, mime } = await synth({ data: { text, voiceName: activeVoiceName, accent, stability, similarity, style, speakerBoost, speed, modelId } });
      const a = new Audio(`data:${mime};base64,${audioBase64}`);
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
    setDiag({ state: "requesting-mic" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const { rec, mime, attempts } = createRecorder(stream);
      setDiag({ state: "recording", mime, attempts });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onerror = (ev) => {
        const message = (ev as unknown as { error?: { message?: string } }).error?.message || "MediaRecorder error";
        setDiag((d) => ({ ...d, state: "error", lastError: message }));
        setErr(message);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        setDiag((d) => ({ ...d, state: "encoding", bytes: blob.size }));
        const buf = await blob.arrayBuffer();
        const b64 = bufToB64(buf);
        setSttBusy(true);
        setDiag((d) => ({ ...d, state: "uploading" }));
        try {
          const out = await stt({ data: { audioBase64: b64, mime } });
          setTranscript(out.transcript || "(no speech detected)");
          setDiag((d) => ({ ...d, state: "done" }));
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Transcription failed";
          setErr(msg);
          setDiag((d) => ({ ...d, state: "error", lastError: msg }));
        } finally { setSttBusy(false); }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Mic access denied";
      setErr(msg);
      setDiag({ state: "error", lastError: msg });
    }
  };

  const stopRec = () => { recRef.current?.stop(); recRef.current = null; setRecording(false); };

  return (
    <div id="voice-studio" className="glass rounded-3xl p-4 sm:p-6 lg:col-span-3 scroll-mt-24">
      <div className="mb-4">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Voice studio</div>
        <h3 className="mt-2 font-display text-xl sm:text-2xl font-semibold">ElevenLabs · Deepgram</h3>
        <p className="mt-1 text-xs text-muted-foreground">Expressive cloned-voice TTS and pro transcription — active voice: <span className="text-foreground">{activeVoiceName}</span>.</p>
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

          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <label className="block">
              <div className="mb-1">Accent / character</div>
              <select value={accent} onChange={(e) => setAccent(e.target.value)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                {Object.entries(ACCENT_VOICES).map(([k, v]) => (
                  <option key={k} value={k} className="bg-background">{v.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <div className="mb-1">Model</div>
              <select value={modelId} onChange={(e) => setModelId(e.target.value as typeof modelId)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                <option value="eleven_multilingual_v2" className="bg-background">Multilingual v2 · most human</option>
                <option value="eleven_turbo_v2_5" className="bg-background">Turbo v2.5 · low latency</option>
              </select>
            </label>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-[10px] uppercase tracking-widest text-muted-foreground sm:grid-cols-4">
            <Knob label="Stability" value={stability} onChange={setStability} />
            <Knob label="Similarity" value={similarity} onChange={setSimilarity} />
            <Knob label="Style" value={style} onChange={setStyle} />
            <Knob label="Speed" value={speed} min={0.7} max={1.2} onChange={setSpeed} />
          </div>

          <label className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={speakerBoost} onChange={(e) => setSpeakerBoost(e.target.checked)} className="accent-cyan-glow" />
            Speaker boost (clarity + presence)
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {playing ? (
              <button onClick={stop} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop</button>
            ) : (
              <button onClick={speak} disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Speak as {accent !== "default" ? ACCENT_VOICES[accent].label : activeVoiceName}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">MP3 · 128kbps</span>
          </div>
        </div>

        {/* STT */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><FileText className="h-3.5 w-3.5" /> Transcribe</div>
          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <button onClick={stopRec} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop &amp; transcribe</button>
            ) : (
              <button onClick={startRec} disabled={sttBusy} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-glow to-primary px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {sttBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />} {sttBusy ? "Transcribing…" : "Record clip"}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">Deepgram nova-2 · smart format</span>
          </div>
          <div className="mt-3 min-h-[88px] rounded-lg bg-background/40 px-3 py-2 text-sm ring-1 ring-white/5">
            {transcript ? <p className="whitespace-pre-wrap">{transcript}</p> : <p className="text-xs text-muted-foreground">Transcripts appear here. Tap record, speak, hit stop.</p>}
          </div>

          {/* Diagnostics panel */}
          <div className="mt-3 rounded-lg bg-background/40 p-3 text-[11px] ring-1 ring-white/5">
            <div className="mb-1 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
              <AlertTriangle className="h-3 w-3" /> Recorder diagnostics
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[10.5px]">
              <dt className="text-muted-foreground">state</dt><dd>{diag.state}</dd>
              <dt className="text-muted-foreground">mime</dt><dd className="truncate">{diag.mime ?? "—"}</dd>
              <dt className="text-muted-foreground">size</dt><dd>{diag.bytes ? `${diag.bytes} B` : "—"}</dd>
              <dt className="text-muted-foreground">tried</dt><dd className="truncate">{diag.attempts?.join("  →  ") ?? "—"}</dd>
              <dt className="text-muted-foreground">error</dt><dd className="text-destructive break-words">{diag.lastError ?? "—"}</dd>
            </dl>
          </div>
        </div>
      </div>

      {err && <p className="mt-3 text-xs text-destructive break-words">Error: {err}</p>}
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
