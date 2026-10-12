import { useEffect, useRef, useState } from "react";
import {
  CloudRain,
  CloudLightning,
  Coffee,
  Trees,
  Wind,
  Waves,
  Flame,
  Building2,
  MoonStar,
  Plane,
  Keyboard,
  TrainFront,
  VolumeX,
  type LucideIcon,
} from "lucide-react";

type Scene = {
  id: string;
  name: string;
  icon: LucideIcon;
  build: (ctx: AudioContext, out: GainNode) => () => void;
};

function noiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function loopNoise(
  ctx: AudioContext,
  out: AudioNode,
  filterType: BiquadFilterType,
  freq: number,
  q = 1,
  gainValue = 1,
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = gainValue;
  src.connect(filter).connect(gain).connect(out);
  src.start();
  return () => {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
}

/** Random short one-shot bursts (thunder, crackles, keyboard clicks, chirps…). */
function randomBursts(
  ctx: AudioContext,
  out: AudioNode,
  opts: {
    gapMs: [number, number];
    lengthMs: number;
    make: (burstOut: GainNode, when: number) => void;
    envelope?: boolean;
  },
) {
  let cancelled = false;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const schedule = () => {
    if (cancelled) return;
    const [min, max] = opts.gapMs;
    const gap = min + Math.random() * (max - min);
    timers.push(
      setTimeout(() => {
        if (cancelled) return;
        const burstOut = ctx.createGain();
        burstOut.gain.value = 0.15 + Math.random() * 0.5;
        burstOut.connect(out);
        const when = ctx.currentTime + 0.01;
        opts.make(burstOut, when);
        if (opts.envelope) {
          burstOut.gain.setValueAtTime(burstOut.gain.value, when);
          burstOut.gain.exponentialRampToValueAtTime(0.0001, when + opts.lengthMs / 1000);
        }
        timers.push(setTimeout(() => burstOut.disconnect(), opts.lengthMs + 200));
        schedule();
      }, gap),
    );
  };
  schedule();

  return () => {
    cancelled = true;
    timers.forEach(clearTimeout);
  };
}

function burstNoise(ctx: AudioContext, burstOut: GainNode, when: number, lengthMs: number, filterType: BiquadFilterType, freq: number, q = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  src.connect(filter).connect(burstOut);
  src.start(when);
  src.stop(when + lengthMs / 1000);
}

function burstTone(ctx: AudioContext, burstOut: GainNode, when: number, lengthMs: number, freq: number, type: OscillatorType = "sine") {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(burstOut);
  osc.start(when);
  osc.stop(when + lengthMs / 1000);
}

const SCENES: Scene[] = [
  {
    id: "rain",
    name: "Rain",
    icon: CloudRain,
    build: (ctx, out) => loopNoise(ctx, out, "bandpass", 1800, 0.4),
  },
  {
    id: "storm",
    name: "Thunderstorm",
    icon: CloudLightning,
    build: (ctx, out) => {
      const stopRain = loopNoise(ctx, out, "bandpass", 1400, 0.4, 0.9);
      const thunder = randomBursts(ctx, out, {
        gapMs: [6000, 18000],
        lengthMs: 2500,
        envelope: true,
        make: (burstOut, when) => burstNoise(ctx, burstOut, when, 2500, "lowpass", 120, 0.5),
      });
      return () => {
        stopRain();
        thunder();
      };
    },
  },
  {
    id: "cafe",
    name: "Café",
    icon: Coffee,
    build: (ctx, out) => {
      const stopMurmur = loopNoise(ctx, out, "bandpass", 400, 2);
      const stopClatter = loopNoise(ctx, out, "highpass", 5000, 1, 0.4);
      return () => {
        stopMurmur();
        stopClatter();
      };
    },
  },
  {
    id: "forest",
    name: "Forest",
    icon: Trees,
    build: (ctx, out) => {
      const stopLeaves = loopNoise(ctx, out, "bandpass", 3200, 0.8, 0.7);
      const stopBirds = randomBursts(ctx, out, {
        gapMs: [1200, 5000],
        lengthMs: 180,
        make: (burstOut, when) => {
          burstTone(ctx, burstOut, when, 90, 2400 + Math.random() * 1200);
          burstTone(ctx, burstOut, when + 0.09, 90, 2800 + Math.random() * 1000);
        },
      });
      return () => {
        stopLeaves();
        stopBirds();
      };
    },
  },
  {
    id: "wind",
    name: "Wind",
    icon: Wind,
    build: (ctx, out) => loopNoise(ctx, out, "lowpass", 300),
  },
  {
    id: "ocean",
    name: "Ocean",
    icon: Waves,
    build: (ctx, out) => {
      const stopSurf = loopNoise(ctx, out, "lowpass", 600, 0.5);
      // Slow swell: a ~0.08 Hz LFO breathes on top of the surf noise.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.35;
      lfo.connect(lfoGain).connect(out.gain ?? out);
      lfo.start();
      return () => {
        lfoGain.disconnect();
        stopSurf();
      };
    },
  },
  {
    id: "fire",
    name: "Fireplace",
    icon: Flame,
    build: (ctx, out) => {
      const stopRumble = loopNoise(ctx, out, "lowpass", 250, 0.6);
      const crackles = randomBursts(ctx, out, {
        gapMs: [120, 1400],
        lengthMs: 50,
        envelope: true,
        make: (burstOut, when) => burstNoise(ctx, burstOut, when, 50, "highpass", 2500 + Math.random() * 2500, 2),
      });
      return () => {
        stopRumble();
        crackles();
      };
    },
  },
  {
    id: "city",
    name: "City street",
    icon: Building2,
    build: (ctx, out) => {
      const stopTraffic = loopNoise(ctx, out, "bandpass", 700, 0.5, 0.8);
      const stopHorns = randomBursts(ctx, out, {
        gapMs: [4000, 14000],
        lengthMs: 400,
        make: (burstOut, when) => {
          burstTone(ctx, burstOut, when, 350, 620, "square");
        },
      });
      return () => {
        stopTraffic();
        stopHorns();
      };
    },
  },
  {
    id: "crickets",
    name: "Night crickets",
    icon: MoonStar,
    build: (ctx, out) => {
      const stopChirps = randomBursts(ctx, out, {
        gapMs: [300, 1500],
        lengthMs: 220,
        envelope: true,
        make: (burstOut, when) => {
          burstTone(ctx, burstOut, when, 60, 4200, "triangle");
          burstTone(ctx, burstOut, when + 0.07, 60, 4200, "triangle");
          burstTone(ctx, burstOut, when + 0.14, 60, 4200, "triangle");
        },
      });
      return () => {
        stopChirps();
      };
    },
  },
  {
    id: "airplane",
    name: "Airplane cabin",
    icon: Plane,
    build: (ctx, out) => {
      const stopRumble = loopNoise(ctx, out, "lowpass", 150, 0.4, 1.2);
      const stopAir = loopNoise(ctx, out, "bandpass", 2200, 0.3, 0.3);
      return () => {
        stopRumble();
        stopAir();
      };
    },
  },
  {
    id: "office",
    name: "Office typing",
    icon: Keyboard,
    build: (ctx, out) => {
      const stopMurmur = loopNoise(ctx, out, "bandpass", 450, 2, 0.5);
      const stopKeys = randomBursts(ctx, out, {
        gapMs: [80, 700],
        lengthMs: 25,
        envelope: true,
        make: (burstOut, when) => burstNoise(ctx, burstOut, when, 25, "bandpass", 3800 + Math.random() * 2000, 4),
      });
      return () => {
        stopMurmur();
        stopKeys();
      };
    },
  },
  {
    id: "train",
    name: "Train ride",
    icon: TrainFront,
    build: (ctx, out) => {
      const stopRumble = loopNoise(ctx, out, "lowpass", 220, 0.5, 1.1);
      const stopClacks = randomBursts(ctx, out, {
        gapMs: [680, 720],
        lengthMs: 90,
        envelope: true,
        make: (burstOut, when) => {
          burstNoise(ctx, burstOut, when, 90, "bandpass", 1400, 3);
        },
      });
      return () => {
        stopRumble();
        stopClacks();
      };
    },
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
        Add ambience under your voice — rain, thunder, a café, a forest, ocean, fire, a city street and
        more. Generated live in your browser, nothing to download.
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
