import { useEffect, useRef, useState } from "react";
import { CloudRain, Coffee, Trees, Wind, VolumeX } from "lucide-react";

type Scene = {
  id: string;
  name: string;
  icon: typeof CloudRain;
  build: (ctx: AudioContext, out: GainNode) => () => void;
};

function noiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function loopNoise(ctx: AudioContext, out: GainNode, filterType: BiquadFilterType, freq: number, q = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  src.connect(filter).connect(out);
  src.start();
  return () => {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
    src.disconnect();
    filter.disconnect();
  };
}

const SCENES: Scene[] = [
  {
    id: "rain",
    name: "Rain",
    icon: CloudRain,
    build: (ctx, out) => loopNoise(ctx, out, "bandpass", 1800, 0.4),
  },
  {
    id: "cafe",
    name: "Café",
    icon: Coffee,
    build: (ctx, out) => {
      const stopMurMur = loopNoise(ctx, out, "bandpass", 400, 2);
      const stopClatter = loopNoise(ctx, out, "highpass", 5000);
      return () => {
        stopMurMur();
        stopClatter();
      };
    },
  },
  {
    id: "forest",
    name: "Forest",
    icon: Trees,
    build: (ctx, out) => loopNoise(ctx, out, "bandpass", 3200, 0.8),
  },
  {
    id: "wind",
    name: "Wind",
    icon: Wind,
    build: (ctx, out) => loopNoise(ctx, out, "lowpass", 300),
  },
];

/** Procedural background ambience that plays under your voice, in the browser and through the stream. */
export function BackgroundScenes() {
  const [active, setActive] = useState<string | null>(null);
  const [volume, setVolume] = useState(40);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const stop = () => {
    stopRef.current?.();
    stopRef.current = null;
    gainRef.current?.disconnect();
    gainRef.current = null;
    setActive(null);
  };

  const start = (scene: Scene) => {
    stop();
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    const ctx = ctxRef.current;
    void ctx.resume();
    const gain = ctx.createGain();
    gain.gain.value = volume / 100;
    gain.connect(ctx.destination);
    gainRef.current = gain;
    stopRef.current = scene.build(ctx, gain);
    setActive(scene.id);
  };

  useEffect(() => {
    if (gainRef.current) gainRef.current.gain.value = volume / 100;
  }, [volume]);

  useEffect(
    () => () => {
      stopRef.current?.();
      void ctxRef.current?.close();
    },
    [],
  );

  return (
    <section className="rounded-2xl border border-border/60 bg-card/40 p-5 backdrop-blur-xl">
      <div className="mb-3 flex items-center gap-2">
        <CloudRain className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">Background scenes</h2>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Add ambience under your voice — rain, a café, a forest, or wind. Generated live in your browser,
        nothing to download.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCENES.map((s) => {
          const Icon = s.icon;
          const on = active === s.id;
          return (
            <button
              key={s.id}
              onClick={() => (on ? stop() : start(s))}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-3 py-4 text-xs font-medium transition-colors ${
                on
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-5 w-5" />
              {s.name}
            </button>
          );
        })}
      </div>
      {active && (
        <div className="mt-4 flex items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">
            Volume
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="flex-1 accent-primary"
            />
            {volume}%
          </label>
          <button
            onClick={stop}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <VolumeX className="h-3.5 w-3.5" /> Stop
          </button>
        </div>
      )}
    </section>
  );
}
