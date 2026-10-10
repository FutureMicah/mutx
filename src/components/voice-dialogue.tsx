import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, Download, Loader2, MessagesSquare, Play, Plus, Square, Trash2 } from "lucide-react";
import { synthesizeVoice } from "@/lib/api/voice.functions";
import { loadCloned, type ClonedVoice } from "@/lib/cloned-voices";
import { playThroughStream } from "@/lib/stream-bus";
import { friendlyVoiceError } from "@/lib/friendly-error";

const STUDIO = ["Aurora", "Kael", "Sora", "Nyx"];
type Line = { id: number; voice: string; text: string };
type Clip = { url: string; text: string; voice: string };

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buf);
  const w = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  w(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

/** Script a dialogue between several voices, hear it played back, and export one audio file. */
export function VoiceDialogue() {
  const [lines, setLines] = useState<Line[]>([
    { id: 1, voice: "Aurora", text: "" },
    { id: 2, voice: "Kael", text: "" },
  ]);
  const [cloned, setCloned] = useState<ClonedVoice[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [playing, setPlaying] = useState<number | null>(null);
  const clipsRef = useRef<Clip[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speak = useServerFn(synthesizeVoice);
  useEffect(() => setCloned(loadCloned()), []);

  const voiceLabel = (v: string) =>
    v.startsWith("clone:") ? (cloned.find((c) => `clone:${c.voiceId}` === v)?.name ?? "Cloned voice") : v;

  const setLine = (id: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const generate = async () => {
    const ready = lines.filter((l) => l.text.trim());
    if (!ready.length) {
      setStatus("Write at least one line.");
      return;
    }
    setBusy("gen");
    setPlaying(null);
    clipsRef.current = [];
    const clips: Clip[] = [];
    try {
      for (let i = 0; i < ready.length; i++) {
        const l = ready[i];
        setStatus(`Generating line ${i + 1} of ${ready.length} — ${voiceLabel(l.voice)}…`);
        const cloneId = l.voice.startsWith("clone:") ? l.voice.slice(6) : undefined;
        const out = await speak({
          data: {
            text: l.text.trim(),
            voiceName: cloneId ? "Aurora" : l.voice,
            ...(cloneId ? { voiceId: cloneId } : {}),
            stability: 0.45,
            style: 0.55,
          },
        });
        clips.push({ url: `data:audio/mpeg;base64,${out.audioBase64}`, text: l.text.trim(), voice: l.voice });
      }
      clipsRef.current = clips;
      setStatus("Conversation ready — press Play.");
    } catch (e) {
      setStatus(friendlyVoiceError(e));
    }
    setBusy(null);
  };

  const play = async () => {
    const clips = clipsRef.current;
    if (!clips.length) return;
    for (let i = 0; i < clips.length; i++) {
      setPlaying(i);
      setStatus(`Line ${i + 1} — ${voiceLabel(clips[i].voice)}: "${clips[i].text.slice(0, 70)}"`);
      const el = playThroughStream(clips[i].url) ?? new Audio(clips[i].url);
      audioRef.current = el;
      await el.play().catch(() => {});
      await new Promise<void>((res) => {
        el.onended = () => res();
        el.onerror = () => res();
      });
    }
    setPlaying(null);
    setStatus("Done.");
  };

  const stop = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(null);
  };

  const download = async () => {
    if (!clipsRef.current.length) return;
    setBusy("dl");
    setStatus("Building one audio file…");
    try {
      const ctx = new AudioContext();
      const parts: Float32Array[] = [];
      let rate = 44100;
      for (const c of clipsRef.current) {
        const buf = await ctx.decodeAudioData(await (await fetch(c.url)).arrayBuffer());
        rate = buf.sampleRate;
        parts.push(buf.getChannelData(0));
        parts.push(new Float32Array(Math.round(rate * 0.25)));
      }
      const total = parts.reduce((n, p) => n + p.length, 0);
      const merged = new Float32Array(total);
      let off = 0;
      for (const p of parts) {
        merged.set(p, off);
        off += p.length;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(encodeWav(merged, rate));
      a.download = "mutex-conversation.wav";
      a.click();
      setStatus("Saved as mutex-conversation.wav.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : friendlyVoiceError(e));
    }
    setBusy(null);
  };

  return (
    <div className="glass rounded-3xl p-6 lg:col-span-3">
      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Multi-voice conversations</div>
      <h3 className="mt-2 flex items-center gap-2 font-display text-lg font-semibold">
        <MessagesSquare className="h-4 w-4" />Script a dialogue, hear it played
      </h3>

      <div className="mt-4 space-y-2">
        {lines.map((l, i) => (
          <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/[0.03] p-2 ring-1 ring-white/10">
            <span className="w-6 text-center text-xs text-muted-foreground">{i + 1}</span>
            <select value={l.voice} onChange={(e) => setLine(l.id, { voice: e.target.value })} aria-label={`Speaker for line ${i + 1}`}
              className="rounded-full bg-background/60 px-3 py-1.5 text-xs ring-1 ring-white/10">
              <optgroup label="Studio voices">
                {STUDIO.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </optgroup>
              {cloned.length > 0 && (
                <optgroup label="Cloned voices">
                  {cloned.map((c) => (
                    <option key={c.voiceId} value={`clone:${c.voiceId}`}>{c.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <input value={l.text} onChange={(e) => setLine(l.id, { text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setLines((ls) => [...ls, { id: Date.now(), voice: ls[ls.length - 1]?.voice ?? "Aurora", text: "" }]);
                }
              }}
              placeholder="What this voice says…" aria-label={`Text for line ${i + 1}`}
              className="min-w-[12rem] flex-1 rounded-full bg-white/[0.05] px-3 py-1.5 text-sm ring-1 ring-white/10 placeholder:text-muted-foreground" />
            <button onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.id !== l.id) : ls))} aria-label={`Remove line ${i + 1}`}
              className="text-muted-foreground hover:text-foreground">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={() => setLines((ls) => [...ls, { id: Date.now(), voice: "Aurora", text: "" }])}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">
          <Plus className="h-3.5 w-3.5" /> Add line
        </button>
        <button onClick={generate} disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-sm font-semibold text-background disabled:opacity-50">
          {busy === "gen" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Generate
        </button>
        {playing !== null ? (
          <button onClick={stop} className="inline-flex items-center gap-2 rounded-full bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground">
            <Square className="h-4 w-4" /> Stop
          </button>
        ) : (
          <button onClick={play} disabled={!clipsRef.current.length || busy !== null}
            className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-4 py-2 text-sm ring-1 ring-white/10 hover:bg-white/[0.1] disabled:opacity-50">
            <Play className="h-4 w-4" /> Play
          </button>
        )}
        <button onClick={download} disabled={!clipsRef.current.length || busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-4 py-2 text-sm ring-1 ring-white/10 hover:bg-white/[0.1] disabled:opacity-50">
          {busy === "dl" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Export WAV
        </button>
        {playing !== null && <span className="inline-flex items-center gap-1 text-xs text-cyan-glow"><ArrowDown className="h-3 w-3" /> line {playing + 1}</span>}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Each line is spoken by the picked voice, played in order, and can be exported as one audio file.
        Cloned voices need a plan that allows cloning. If the stream output is on, playback also goes to OBS or calls.
      </p>
      {status && <p className="mt-2 text-sm text-muted-foreground" role="status">{status}</p>}
    </div>
  );
}
