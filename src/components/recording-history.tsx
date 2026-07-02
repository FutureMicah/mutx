import { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Trash2, Download, Pause, AlertTriangle, Sparkles, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { createRecorder, extForMime, humanizeStream, validateAudioBlob, type ValidationResult } from "@/lib/recording";

type SavedRecording = {
  id: string;
  name: string;
  voice: string;
  createdAt: number;
  durationMs: number;
  mime: string;
  ext: string;
  dataUrl: string;
  peaks: number[];
  humanized?: boolean;
};

const STORAGE_KEY = "mutex_recordings_v2";
const MAX_STORED = 12;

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
function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(meta)?.[1] || "application/octet-stream";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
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
      let max = 0; const start = i * size; const end = Math.min(start + size, ch.length);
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

type DiagState = "idle" | "requesting-mic" | "recording" | "encoding" | "saved" | "error";

export function RecordingHistory({ activeVoiceName }: { activeVoiceName: string }) {
  const [items, setItems] = useState<SavedRecording[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [humanize, setHumanize] = useState(true);
  const [diag, setDiag] = useState<{ state: DiagState; mime?: string; ext?: string; attempts?: string[]; bytes?: number; lastError?: string; humanized?: boolean }>({ state: "idle" });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const humanizeRef = useRef<ReturnType<typeof humanizeStream> | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => { setItems(loadAll()); }, []);

  const start = async () => {
    setDiag({ state: "requesting-mic" });
    setValidation(null);
    try {
      const raw = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      rawStreamRef.current = raw;
      let recStream: MediaStream = raw;
      if (humanize) {
        humanizeRef.current = humanizeStream(raw);
        recStream = humanizeRef.current.processedStream;
      }
      const { rec, mime, ext, attempts } = createRecorder(recStream);
      setDiag({ state: "recording", mime, ext, attempts, humanized: humanize });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onerror = (ev) => {
        const message = (ev as unknown as { error?: { message?: string } }).error?.message || "MediaRecorder error";
        setDiag((d) => ({ ...d, state: "error", lastError: message }));
      };
      rec.onstop = async () => {
        raw.getTracks().forEach((t) => t.stop());
        humanizeRef.current?.dispose();
        humanizeRef.current = null;
        rawStreamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: mime });
        setDiag((d) => ({ ...d, state: "encoding", bytes: blob.size }));
        const durationMs = Date.now() - startRef.current;
        try {
          const [dataUrl, peaks] = await Promise.all([blobToDataUrl(blob), extractPeaks(blob)]);
          const item: SavedRecording = {
            id: crypto.randomUUID(),
            name: `Take ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
            voice: activeVoiceName,
            createdAt: Date.now(),
            durationMs, mime, ext: ext || extForMime(mime),
            dataUrl, peaks, humanized: humanize,
          };
          const next = [item, ...loadAll()].slice(0, MAX_STORED);
          saveAll(next); setItems(next);
          setDiag((d) => ({ ...d, state: "saved" }));
        } catch (e) {
          setDiag((d) => ({ ...d, state: "error", lastError: e instanceof Error ? e.message : "Save failed" }));
        }
      };
      rec.start();
      recRef.current = rec;
      startRef.current = Date.now();
      setRecording(true);
      setElapsed(0);
      tickRef.current = window.setInterval(() => setElapsed(Date.now() - startRef.current), 100);
    } catch (e) {
      setDiag({ state: "error", lastError: e instanceof Error ? e.message : "Mic access denied" });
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
    humanizeRef.current?.dispose();
    rawStreamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const playToggle = (item: SavedRecording) => {
    if (playingId === item.id) { audioElRef.current?.pause(); setPlayingId(null); return; }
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
    a.download = `${item.voice}-${item.name}.${item.ext || extForMime(item.mime)}`;
    a.click();
  };

  // Replay the most recent recording AND revalidate its mime/ext/decodability.
  // This proves iOS Safari can actually decode the audio/mp4 file we saved.
  const replayLast = async () => {
    const last = items[0];
    if (!last) return;
    setValidating(true);
    try {
      const blob = dataUrlToBlob(last.dataUrl);
      const result = await validateAudioBlob(blob, last.mime);
      // reconcile declared ext against the mime we actually stored
      const expectedExt = extForMime(last.mime);
      if (expectedExt !== last.ext) {
        const patched = { ...last, ext: expectedExt };
        const next = [patched, ...items.slice(1)];
        saveAll(next); setItems(next);
      }
      setValidation(result);
      if (result.ok) {
        if (audioElRef.current) audioElRef.current.pause();
        const a = new Audio(last.dataUrl);
        audioElRef.current = a;
        a.onended = () => setPlayingId(null);
        a.play().then(() => setPlayingId(last.id)).catch(() => setPlayingId(null));
      }
    } finally { setValidating(false); }
  };

  const lastItem = items[0];

  return (
    <div className="glass rounded-3xl p-4 sm:p-6 lg:col-span-3">
      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Recordings</div>
          <h3 className="mt-2 font-display text-xl sm:text-2xl font-semibold">Capture &amp; replay</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">Saved locally ({items.length}/{MAX_STORED}).</p>
        </div>
        {recording ? (
          <button onClick={stop} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background sm:text-sm">
            <Square className="h-4 w-4" /> Stop · {fmtDur(elapsed)}
          </button>
        ) : (
          <button onClick={start} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background sm:text-sm">
            <Mic className="h-4 w-4" /> Record clip
          </button>
        )}
      </div>

      {/* Toolbar: humanize toggle + replay-last validator */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setHumanize((h) => !h)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition ${humanize ? "bg-gradient-to-r from-cyan-glow/80 to-primary text-background ring-transparent" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08]"}`}
          title="Auto-gain, warm EQ, presence lift, de-ess, compression"
        >
          <Sparkles className="h-3.5 w-3.5" /> Humanize {humanize ? "· on" : "· off"}
        </button>
        <button
          onClick={replayLast}
          disabled={!lastItem || validating}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-foreground ring-1 ring-white/10 hover:bg-white/[0.1] disabled:opacity-50"
          title="Play the newest file and revalidate its mime/extension"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${validating ? "animate-spin" : ""}`} /> Replay last &amp; check
        </button>
        {validation && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-mono ${validation.ok ? "bg-cyan-glow/10 text-cyan-glow" : "bg-destructive/20 text-destructive"}`}>
            {validation.ok
              ? <><CheckCircle2 className="h-3 w-3" /> OK · {validation.mime} · .{validation.ext} · {validation.durationSec.toFixed(1)}s · {validation.channels}ch · {validation.sampleRate}Hz</>
              : <><XCircle className="h-3 w-3" /> {validation.mime} · .{validation.ext} · {validation.reason}</>
            }
          </span>
        )}
      </div>

      {/* Diagnostics panel — always visible so iOS issues are debuggable */}
      <div className="mb-3 rounded-lg bg-background/40 p-3 text-[11px] ring-1 ring-white/5">
        <div className="mb-1 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
          <AlertTriangle className="h-3 w-3" /> Recorder diagnostics
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[10.5px]">
          <dt className="text-muted-foreground">state</dt><dd>{diag.state}</dd>
          <dt className="text-muted-foreground">mime</dt><dd className="truncate">{diag.mime ?? "—"}</dd>
          <dt className="text-muted-foreground">ext</dt><dd>{diag.ext ?? "—"}</dd>
          <dt className="text-muted-foreground">humanized</dt><dd>{diag.humanized ? "yes" : "no"}</dd>
          <dt className="text-muted-foreground">size</dt><dd>{diag.bytes ? `${diag.bytes} B` : "—"}</dd>
          <dt className="text-muted-foreground">tried</dt><dd className="truncate">{diag.attempts?.join("  →  ") ?? "—"}</dd>
          <dt className="text-muted-foreground">error</dt><dd className="text-destructive break-words">{diag.lastError ?? "—"}</dd>
        </dl>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-muted-foreground">
          No recordings yet. Tap <span className="text-foreground">Record clip</span> to capture your first take.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className="group rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/5 hover:bg-white/[0.04] sm:p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold">
                    {item.name}
                    {item.humanized && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-cyan-glow/10 px-1.5 py-[1px] text-[9px] font-medium text-cyan-glow"><Sparkles className="h-2.5 w-2.5" /> HQ</span>}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {item.voice} · {fmtDur(item.durationMs)} · .{item.ext}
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
