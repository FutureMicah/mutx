import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Blend, Download, Loader2, Play } from "lucide-react";
import { synthesizeVoice } from "@/lib/api/voice.functions";
import { playThroughStream } from "@/lib/stream-bus";
import { friendlyVoiceError } from "@/lib/friendly-error";

const STUDIO = ["Aurora", "Kael", "Sora", "Nyx"];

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

/** Blend two studio voices into one hybrid take of the same line. */
export function VoiceBlend() {
  const [voiceA, setVoiceA] = useState("Aurora");
  const [voiceB, setVoiceB] = useState("Kael");
  const [weight, setWeight] = useState(50); // % of voice A
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const speak = useServerFn(synthesizeVoice);

  const blend = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setStatus("Speaking the line in both voices…");
    setResultUrl(null);
    try {
      const [a, b] = await Promise.all([
        speak({ data: { text: text.trim(), voiceName: voiceA } }),
        speak({ data: { text: text.trim(), voiceName: voiceB } }),
      ]);
      const urlA = typeof a === "string" ? a : (a as { url?: string })?.url;
      const urlB = typeof b === "string" ? b : (b as { url?: string })?.url;
      if (!urlA || !urlB) throw new Error("One of the voices returned no audio.");

      setStatus("Mixing the two takes…");
      const ctx = new OfflineAudioContext(1, 48000 * 60, 48000);
      const [bufA, bufB] = await Promise.all(
        [urlA, urlB].map(async (u) => {
          const res = await fetch(u);
          const arr = await res.arrayBuffer();
          return ctx.decodeAudioData(arr);
        }),
      );
      const len = Math.max(bufA.length, bufB.length);
      const out = ctx.createBuffer(1, len, 48000);
      const outData = out.getChannelData(0);
      const dA = bufA.getChannelData(0);
      const dB = bufB.getChannelData(0);
      const wa = weight / 100;
      for (let i = 0; i < len; i++) {
        outData[i] = (i < dA.length ? dA[i] * wa : 0) + (i < dB.length ? dB[i] * (1 - wa) : 0);
      }
      const blob = encodeWav(outData, 48000);
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      playThroughStream(url);
      new Audio(url).play();
      setStatus(`Blended ${voiceA} (${weight}%) + ${voiceB} (${100 - weight}%).`);
    } catch (e) {
      setStatus(friendlyVoiceError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border/60 bg-card/40 p-5 backdrop-blur-xl">
      <div className="mb-3 flex items-center gap-2">
        <Blend className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">Voice blender</h2>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Mix two voices into one hybrid take. Slide the balance toward the voice you want to dominate.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">
          Voice A
          <select
            value={voiceA}
            onChange={(e) => setVoiceA(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm text-foreground"
          >
            {STUDIO.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Voice B
          <select
            value={voiceB}
            onChange={(e) => setVoiceB(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm text-foreground"
          >
            {STUDIO.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 block text-xs text-muted-foreground">
        Balance — {voiceA} {weight}% / {voiceB} {100 - weight}%
        <input
          type="range"
          min={0}
          max={100}
          value={weight}
          onChange={(e) => setWeight(Number(e.target.value))}
          className="mt-1 w-full accent-primary"
        />
      </label>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type the line both voices should say…"
        rows={2}
        className="mt-3 w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={blend}
          disabled={busy || !text.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          Blend & play
        </button>
        {resultUrl && (
          <a
            href={resultUrl}
            download={`mutex-blend-${voiceA}-${voiceB}.wav`}
            className="inline-flex items-center gap-2 rounded-lg border border-border/60 px-4 py-2 text-xs font-semibold text-foreground"
          >
            <Download className="h-3.5 w-3.5" /> Download WAV
          </a>
        )}
      </div>
      {status && <p className="mt-3 text-xs text-muted-foreground">{status}</p>}
    </section>
  );
}
