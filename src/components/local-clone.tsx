import { useEffect, useRef, useState } from "react";
import { Cpu, Loader2, Play, Trash2, Upload, RefreshCw } from "lucide-react";
import { toCleanWav } from "@/lib/cloned-voices";

const BASE = "http://127.0.0.1:7861";
type V = { id: string; name: string; seconds: number };

export function LocalClone() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [voices, setVoices] = useState<V[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [transcript, setTranscript] = useState("");
  const [sel, setSel] = useState("");
  const [text, setText] = useState("Hello, this is my cloned voice speaking.");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const check = async () => {
    try {
      const r = await fetch(`${BASE}/health`);
      setOnline(r.ok);
      if (r.ok) {
        const v: V[] = await (await fetch(`${BASE}/voices`)).json();
        setVoices(v);
        if (!sel && v[0]) setSel(v[0].id);
      }
    } catch { setOnline(false); }
  };
  useEffect(() => { check(); const t = setInterval(check, 8000); return () => clearInterval(t); }, []); // eslint-disable-line

  const err = async (r: Response) => {
    try { const j = await r.json(); return j.detail ?? "Something went wrong"; } catch { return "Something went wrong"; }
  };

  const clone = async () => {
    if (!file || !name.trim()) return setMsg("Pick a voice file and give it a name.");
    setBusy("clone"); setMsg(null);
    try {
      const { wav, seconds } = await toCleanWav(file);
      if (seconds < 20) throw new Error(`Sample is ${Math.round(seconds)}s — at least 20 seconds needed.`);
      const fd = new FormData();
      fd.append("name", name.trim()); fd.append("transcript", transcript); fd.append("file", wav, "sample.wav");
      const r = await fetch(`${BASE}/clone`, { method: "POST", body: fd });
      if (!r.ok) throw new Error(await err(r));
      const v: V = await r.json();
      setSel(v.id); setMsg(`"${v.name}" is ready.`); setFile(null); setName(""); check();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't clone this file."); }
    setBusy(null);
  };

  const speak = async () => {
    if (!sel || !text.trim()) return;
    setBusy("speak"); setMsg(null);
    try {
      const fd = new FormData(); fd.append("voice_id", sel); fd.append("text", text);
      const r = await fetch(`${BASE}/speak`, { method: "POST", body: fd });
      if (!r.ok) throw new Error(await err(r));
      const url = URL.createObjectURL(await r.blob());
      audioRef.current?.pause();
      audioRef.current = new Audio(url); await audioRef.current.play();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't speak."); }
    setBusy(null);
  };

  const remove = async (id: string) => { await fetch(`${BASE}/voices/${id}`, { method: "DELETE" }); if (sel === id) setSel(""); check(); };

  return (
    <div className="glass rounded-3xl p-6 lg:col-span-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Free local cloning</div>
          <h3 className="mt-2 flex items-center gap-2 font-display text-lg font-semibold"><Cpu className="h-4 w-4" />Clone voices free on your PC</h3>
        </div>
        <button onClick={check} className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs ring-1 ${online ? "bg-primary/15 ring-primary" : "ring-white/10"}`}>
          <RefreshCw className="h-3 w-3" />{online === null ? "Checking…" : online ? "Online" : "Offline"}
        </button>
      </div>

      {!online && (
        <div className="mt-4 rounded-2xl bg-white/[0.03] p-4 text-sm text-muted-foreground ring-1 ring-white/10">
          Start the free engine on your computer: install Python, then run
          <code className="mx-1 rounded bg-white/10 px-1">pip install f5-tts fastapi uvicorn python-multipart soundfile</code>
          and <code className="mx-1 rounded bg-white/10 px-1">python server.py</code> from the <b>local-engine</b> folder of the project. Use Chrome or Edge on the same PC.
        </div>
      )}

      {online && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            <div className="text-sm font-semibold">1. Bring a voice (20 s or more)</div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-sm ring-1 ring-white/10">
              <Upload className="h-4 w-4" />{file ? file.name : "Choose audio or video file"}
              <input type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Voice name" className="w-full rounded-xl bg-white/[0.05] px-3 py-2 text-sm ring-1 ring-white/10" />
            <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Optional: the words said in the first 12 seconds (improves quality)" className="w-full rounded-xl bg-white/[0.05] px-3 py-2 text-sm ring-1 ring-white/10" rows={2} />
            <button disabled={busy !== null} onClick={clone} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy === "clone" && <Loader2 className="h-4 w-4 animate-spin" />}Clone voice
            </button>
          </div>
          <div className="space-y-2 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            <div className="text-sm font-semibold">2. Speak in that voice</div>
            {voices.length === 0 && <div className="text-xs text-muted-foreground">No cloned voices yet.</div>}
            {voices.map((v) => (
              <div key={v.id} className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ring-1 ${sel === v.id ? "bg-primary/15 ring-primary" : "ring-white/10"}`}>
                <button className="flex-1 text-left" onClick={() => setSel(v.id)}>{v.name} <span className="text-xs text-muted-foreground">· {v.seconds}s</span></button>
                <button onClick={() => remove(v.id)} aria-label="Delete voice"><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
              </div>
            ))}
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="w-full rounded-xl bg-white/[0.05] px-3 py-2 text-sm ring-1 ring-white/10" />
            <button disabled={!sel || busy !== null} onClick={speak} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy === "speak" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}Speak
            </button>
          </div>
        </div>
      )}
      {msg && <div className="mt-3 text-sm text-muted-foreground">{msg}</div>}
    </div>
  );
}
