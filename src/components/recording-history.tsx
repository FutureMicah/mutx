import { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Trash2, Download, Pause } from "lucide-react";

type SavedRecording = {
  id: string;
  name: string;
  voice: string;
  createdAt: number;
  durationMs: number;
  mime: string;
  dataUrl: string;
  peaks: number[]; // 0..1 normalized samples for waveform
};

const STORAGE_KEY = "mutex_recordings_v1";
const MAX_STORED = 12; // keep localStorage manageable

function loadAll(): SavedRecording[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedRecording[]) : [];
  } catch { return []; }
}

function saveAll(items: SavedRecording[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_STORED))); } catch { /* quota */ }
}

function fmtDur(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("read failed"));
    r.readAsDataURL(blob);
  });
}

async function extractPeaks(blob: Blob, buckets = 64): Promise<number[]> {
  try {
    const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const ab = await blob.arrayBuffer();
    const audio = await ctx.decodeAudioData(ab.slice(0));
    const ch = audio.getChannelData(0);
    const size = Math.floor(ch.length / buckets) || 1;
    const peaks: number[] = [];
    for (let i = 0; i < buckets; i++) {
      let max = 0;
      const start = i * size;
      const end = Math.min(start + size, ch.length);
      for (let j = start; j < end; j++) { const v = Math.abs(ch[j]); if (v > max) max = v; }
      peaks.push(max);
    }
    ctx.close().catch(() => {});
    const m = Math.max(...peaks, 0.001);
    return peaks.map((p) => p / m);
  } catch {
    return Array.from({ length: buckets }, () => 0.3 + Math.random() * 0.5);
  }
}

export function RecordingHistory({ activeVoiceName }: { activeVoiceName: string }) {
  const [items, setItems] = useState<SavedRecording[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { setItems(loadAll()); }, []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/aac"];
      const supported = candidates.find((c) => MediaRecorder.isTypeSupported(c));
      const rec = supported ? new MediaRecorder(stream, { mimeType: supported }) : new MediaRecorder(stream);
      const mime = rec.mimeType || supported || "audio/webm";
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        const durationMs = Date.now() - startRef.current;
        const [dataUrl, peaks] = await Promise.all([blobToDataUrl(blob), extractPeaks(blob)]);
        const item: SavedRecording = {
          id: crypto.randomUUID(),
          name: `Take ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
          voice: activeVoiceName,
          createdAt: Date.now(),
          durationMs,
          mime,
          dataUrl,
          peaks,
        };
        const next = [item, ...loadAll()].slice(0, MAX_STORED);
        saveAll(next);
        setItems(next);
      };
      rec.start();
      recRef.current = rec;
      startRef.current = Date.now();
      setRecording(true);
      setElapsed(0);
      tickRef.current = window.setInterval(() => setElapsed(Date.now() - startRef.current), 100);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mic access denied");
    }
  };

  const stop = () => {
    recRef.current?.stop();
    recRef.current = null;
    setRecording(false);
    if (tickRef.current) { clearInterval(tickRef.current); tickRef.current = null; }
  };

  useEffect(() => () => {
    if (tickRef.current) clearInterval(tickRef.current);
    recRef.current?.stop();
  }, []);

  const playToggle = (item: SavedRecording) => {
    if (playingId === item.id) {
      audioElRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioElRef.current) audioElRef.current.pause();
    const a = new Audio(item.dataUrl);
    audioElRef.current = a;
    a.onended = () => setPlayingId(null);
    a.play().then(() => setPlayingId(item.id)).catch(() => setPlayingId(null));
  };

  const remove = (id: string) => {
    if (playingId === id) { audioElRef.current?.pause(); setPlayingId(null); }
    const next = items.filter((i) => i.id !== id);
    saveAll(next); setItems(next);
  };

  const download = (item: SavedRecording) => {
    const a = document.createElement("a");
    a.href = item.dataUrl;
    a.download = `${item.voice}-${item.name}.${item.mime.includes("mp4") ? "m4a" : "webm"}`;
    a.click();
  };

  return (
    <div className="glass rounded-3xl p-6 lg:col-span-3">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Recordings</div>
          <h3 className="mt-2 font-display text-2xl font-semibold">Capture &amp; replay</h3>
          <p className="mt-1 text-xs text-muted-foreground">Records the mic input. Saved locally to this browser ({items.length}/{MAX_STORED}).</p>
        </div>
        {recording ? (
          <button onClick={stop} className="inline-flex items-center gap-2 rounded-full bg-destructive px-5 py-2.5 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)]">
            <Square className="h-4 w-4" /> Stop · {fmtDur(elapsed)}
          </button>
        ) : (
          <button onClick={start} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-5 py-2.5 text-sm font-semibold text-background">
            <Mic className="h-4 w-4" /> Record clip
          </button>
        )}
      </div>

      {error && <p className="mb-3 text-xs text-destructive">Mic error: {error}</p>}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-muted-foreground">
          No recordings yet. Hit <span className="text-foreground">Record clip</span> to capture your first take.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className="group rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5 hover:bg-white/[0.04]">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold">{item.name}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {item.voice} · {fmtDur(item.durationMs)} · {new Date(item.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button onClick={() => playToggle(item)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Play">
                    {playingId === item.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                  <button onClick={() => download(item)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Download">
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => remove(item.id)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-destructive hover:bg-destructive/20" aria-label="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <Waveform peaks={item.peaks} active={playingId === item.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Waveform({ peaks, active }: { peaks: number[]; active: boolean }) {
  return (
    <div className="mt-3 flex h-12 items-center gap-[2px] rounded-lg bg-background/40 px-2 py-1">
      {peaks.map((p, i) => (
        <span
          key={i}
          className={`w-[3px] flex-1 rounded-full transition-colors ${active ? "bg-gradient-to-t from-primary to-accent" : "bg-white/30"}`}
          style={{ height: `${Math.max(8, p * 100)}%` }}
        />
      ))}
    </div>
  );
}
