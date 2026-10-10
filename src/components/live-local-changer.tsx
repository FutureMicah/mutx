import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AudioLines, CircleStop, Mic, RefreshCw } from "lucide-react";
import { transcribeAudio } from "@/lib/api/voice.functions";
import { createRecorder } from "@/lib/recording";
import { playThroughStream } from "@/lib/stream-bus";
import { friendlyVoiceError } from "@/lib/friendly-error";

const BASE = "http://127.0.0.1:7861";
type V = { id: string; name: string };

const blobToBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = rej;
    r.readAsDataURL(b);
  });

/**
 * Near-live local voice changing: the mic is captured in ~3 s chunks, each chunk
 * is transcribed, then the local F5-TTS engine re-speaks it in the chosen
 * cloned voice. Fully free — runs on the user's own PC.
 */
export function LiveLocalChanger() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [voices, setVoices] = useState<V[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [live, setLive] = useState(false);
  const [status, setStatus] = useState("");
  const [spoken, setSpoken] = useState(0);
  const [delayMs, setDelayMs] = useState<number | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopRef = useRef(false);
  const voiceRef = useRef("");
  voiceRef.current = voiceId;
  const queueRef = useRef<string[]>([]);
  const playingRef = useRef(false);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const transcribe = useServerFn(transcribeAudio);

  const check = async () => {
    try {
      const r = await fetch(`${BASE}/health`);
      setOnline(r.ok);
      if (r.ok) {
        const v: V[] = await (await fetch(`${BASE}/voices`)).json();
        setVoices(v);
        if (!voiceRef.current && v[0]) setVoiceId(v[0].id);
      }
    } catch {
      setOnline(false);
    }
  };
  useEffect(() => {
    check();
    const t = setInterval(check, 8000);
    return () => clearInterval(t);
  }, []);

  const playNext = () => {
    if (playingRef.current) return;
    const url = queueRef.current.shift();
    if (!url) return;
    playingRef.current = true;
    const el = playThroughStream(url) ?? new Audio(url);
    audioRef.current = el;
    el.play().catch(() => {});
    const done = () => {
      playingRef.current = false;
      if (queueRef.current.length) playNext();
    };
    el.onended = done;
    el.onerror = done;
  };

  const processChunk = (blob: Blob, mime: string) => {
    chainRef.current = chainRef.current.then(async () => {
      if (stopRef.current) return;
      const t0 = Date.now();
      try {
        const audioBase64 = await blobToBase64(blob);
        const t = await transcribe({ data: { audioBase64, mime } });
        const text = t.transcript.trim();
        if (!text || stopRef.current) {
          setStatus("…no speech in that moment, still listening.");
          return;
        }
        const fd = new FormData();
        fd.append("voice_id", voiceRef.current);
        fd.append("text", text);
        const r = await fetch(`${BASE}/speak`, { method: "POST", body: fd });
        if (!r.ok) throw new Error("The local engine refused that line — check it is still running.");
        const url = URL.createObjectURL(await r.blob());
        queueRef.current.push(url);
        setSpoken((n) => n + 1);
        setDelayMs(Date.now() - t0);
        playNext();
      } catch (e) {
        setStatus(e instanceof Error ? e.message : friendlyVoiceError(e));
      }
    });
  };

  const start = async () => {
    if (!voiceId) {
      setStatus("Clone a voice in the Free local cloning panel above first.");
      return;
    }
    setStatus("");
    stopRef.current = false;
    setSpoken(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const { rec, mime } = createRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size) processChunk(e.data, mime);
      };
      rec.start(3000);
      recRef.current = rec;
      setLive(true);
      setStatus("Live — speak a phrase, then pause. It comes back in the cloned voice.");
    } catch (e) {
      setStatus(friendlyVoiceError(e));
    }
  };

  const stop = () => {
    stopRef.current = true;
    recRef.current?.stop();
    recRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    queueRef.current = [];
    audioRef.current?.pause();
    setLive(false);
    setStatus("Live changer stopped.");
  };

  useEffect(
    () => () => {
      stopRef.current = true;
      recRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return (
    <div className="glass rounded-3xl p-6 lg:col-span-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Free live voice changer</div>
          <h3 className="mt-2 flex items-center gap-2 font-display text-lg font-semibold">
            <AudioLines className="h-4 w-4" />Speak, hear it back in a cloned voice
          </h3>
        </div>
        <button onClick={check} className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs ring-1 ${online ? "bg-primary/15 ring-primary" : "ring-white/10"}`}>
          <RefreshCw className="h-3 w-3" />{online === null ? "Checking…" : online ? "Online" : "Offline"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} aria-label="Local voice"
          className="rounded-full bg-background/60 px-3 py-2 text-sm ring-1 ring-white/10">
          {voices.length === 0 && <option value="">No local voices yet</option>}
          {voices.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
        {live ? (
          <button onClick={stop} className="inline-flex items-center gap-2 rounded-full bg-destructive px-5 py-2 text-sm font-semibold text-destructive-foreground">
            <CircleStop className="h-4 w-4" /> Stop live
          </button>
        ) : (
          <button onClick={start} disabled={online !== true || !voiceId}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-5 py-2 text-sm font-semibold text-background disabled:opacity-50">
            <Mic className="h-4 w-4" /> Go live (free)
          </button>
        )}
        {spoken > 0 && (
          <span className="text-xs text-muted-foreground">
            {spoken} phrase{spoken === 1 ? "" : "s"} changed{delayMs !== null ? ` · last took ${(delayMs / 1000).toFixed(1)} s` : ""}
          </span>
        )}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Needs the free engine running on your PC (see <b>Free local cloning</b> above). Each phrase is
        transcribed, then re-spoken by the local model — expect a few seconds of delay without a graphics card.
        Turn on the stream output in Live bridge to send the changed voice into calls.
      </p>
      {status && <p className="mt-2 text-sm text-muted-foreground" role="status">{status}</p>}
    </div>
  );
}
