import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square, Upload, Loader2, Check, RefreshCw } from "lucide-react";
import { cloneFishVoice, listFishVoices } from "@/lib/api/voice.functions";
import { createRecorder, bufToB64 } from "@/lib/recording";
import { friendlyVoiceError } from "@/lib/friendly-error";

type FishVoice = { id: string; title: string; state: string; languages: string[] };

/** Record or upload a reference clip, train a Fish voice, and pick it as the active identity. */
export function FishClone({ onCloned, activeId }: { onCloned: (id: string) => void; activeId: string }) {
  const clone = useServerFn(cloneFishVoice);
  const list = useServerFn(listFishVoices);

  const [title, setTitle] = useState("My voice");
  const [transcript, setTranscript] = useState("");
  const [clip, setClip] = useState<{ base64: string; mime: string; seconds: number; url: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<FishVoice[]>([]);

  const elapsedRef = useRef(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const toClip = async (blob: Blob, mime: string, seconds: number) => {
    const buf = await blob.arrayBuffer();
    setClip({ base64: bufToB64(buf), mime, seconds, url: URL.createObjectURL(blob) });
  };

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const { rec, mime } = createRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime });
        void toClip(blob, mime, elapsedRef.current);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      setElapsed(0);
      elapsedRef.current = 0;
      timerRef.current = window.setInterval(() => { elapsedRef.current += 1; setElapsed(elapsedRef.current); }, 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microphone unavailable");
    }
  };

  const stop = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    recRef.current?.stop();
    recRef.current = null;
    setRecording(false);
  };


  const onFile = async (file: File) => {
    setError(null);
    await toClip(file, file.type || "audio/mpeg", 0);
  };

  const train = async () => {
    if (!clip) return;
    setBusy(true); setError(null); setStatus("Training the identity with Fish Audio…");
    try {
      const res = await clone({ data: { title: title.trim() || "My voice", audioBase64: clip.base64, mime: clip.mime, ...(transcript.trim() ? { transcript: transcript.trim() } : {}) } });
      onCloned(res.referenceId);
      setStatus(`Cloned "${res.title}" — now the active identity.`);
      await refresh();
    } catch (e) {
      setStatus(null);
      setError(friendlyVoiceError(e, "Cloning failed"));
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    try {
      const res = await list({ data: { pageSize: 20 } });
      setVoices(res.voices);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load voices");
    }
  };

  return (
    <div className="sm:col-span-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 normal-case">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-foreground">Clone your voice with Fish Audio</div>
        <button type="button" onClick={refresh} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-white/[0.12]">
          <RefreshCw className="h-3 w-3" /> My voices
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Record 30–60 seconds of clean speech (or upload a clip), then train. The trained id is used for every line you speak.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Identity name"
          className="rounded-lg bg-background/60 px-2 py-1.5 text-xs text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        <input value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Transcript of the clip (optional, improves fidelity)"
          className="rounded-lg bg-background/60 px-2 py-1.5 text-xs text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {recording ? (
          <button type="button" onClick={() => stop()} className="inline-flex items-center gap-1.5 rounded-full bg-red-500/90 px-3 py-1.5 text-xs font-semibold text-white">
            <Square className="h-3.5 w-3.5" /> Stop · {elapsed}s
          </button>
        ) : (
          <button type="button" onClick={start} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-medium hover:bg-white/[0.14]">
            <Mic className="h-3.5 w-3.5" /> Record reference
          </button>
        )}
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-medium hover:bg-white/[0.14]">
          <Upload className="h-3.5 w-3.5" /> Upload clip
          <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); }} />
        </label>
        <button type="button" disabled={!clip || busy} onClick={train}
          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-1.5 text-xs font-semibold text-background disabled:opacity-40">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Train identity
        </button>
      </div>

      {clip && (
        <audio controls src={clip.url} className="mt-3 w-full" />
      )}
      {status && <p className="mt-2 text-[11px] text-emerald-300">{status}</p>}
      {error && <p className="mt-2 text-[11px] text-red-300">{error}</p>}

      {voices.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {voices.map((v) => (
            <button key={v.id} type="button" onClick={() => onCloned(v.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${activeId === v.id ? "bg-primary/15 ring-1 ring-primary/40" : "bg-white/[0.04] hover:bg-white/[0.09]"}`}>
              <span className="truncate text-foreground">{v.title}</span>
              <span className="shrink-0 font-mono text-muted-foreground">{v.id.slice(0, 8)}…</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
