// Live stream output bus — a single shared AudioContext whose output is pinned to
// an OBS-compatible virtual audio device (BlackHole / VB-Cable / Voicemeeter …).
// Any cloned/synthesized audio played through this bus lands in OBS, Streamlabs,
// Discord, WhatsApp or Telegram instead of only the local speakers.

type Bus = {
  ctx: AudioContext;
  gain: GainNode;
  dest: MediaStreamAudioDestinationNode;
  el: HTMLAudioElement;
  deviceId: string;
  monitor: boolean;
  monitorGain: GainNode;
};

let bus: Bus | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const STREAM_EVENT = "mutex-stream-output";

export function onStreamChange(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export const OBS_HINTS = [
  "blackhole", "vb-audio", "vb audio", "cable", "voicemeeter", "loopback",
  "soundflower", "obs", "virtual", "mutex", "stream",
];
export const isStreamDevice = (label: string) =>
  OBS_HINTS.some((h) => label.toLowerCase().includes(h));

export function isStreamActive() {
  return !!bus;
}
export function streamDeviceId() {
  return bus?.deviceId ?? "";
}
export function streamMonitoring() {
  return bus?.monitor ?? false;
}

function makeCtx() {
  const Ctx: typeof AudioContext =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctx({ latencyHint: "interactive" });
}

/** Open (or re-point) the stream bus at a device. Returns a warning string when
 *  the browser can't pick outputs and the OS output must be used instead. */
export async function enableStreamOutput(deviceId: string, monitor = false): Promise<string | null> {
  await disableStreamOutput();
  const ctx = makeCtx();
  const gain = ctx.createGain();
  gain.gain.value = 1;
  const dest = ctx.createMediaStreamDestination();
  const monitorGain = ctx.createGain();
  monitorGain.gain.value = monitor ? 1 : 0;
  gain.connect(dest);
  gain.connect(monitorGain);
  monitorGain.connect(ctx.destination);

  const el = document.createElement("audio");
  el.autoplay = true;
  el.srcObject = dest.stream;
  let warn: string | null = null;
  const withSink = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  if (deviceId && withSink.setSinkId) {
    try {
      await withSink.setSinkId(deviceId);
    } catch {
      warn = "This browser refused the output pick — set the virtual device as your system output instead.";
    }
  } else if (!withSink.setSinkId) {
    warn = "Output selection isn't supported in this browser — set the virtual device as your system output.";
  }
  await el.play().catch(() => {});
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});

  bus = { ctx, gain, dest, el, deviceId, monitor, monitorGain };
  notify();
  return warn;
}

export async function disableStreamOutput() {
  if (!bus) return;
  const b = bus;
  bus = null;
  try { b.el.pause(); b.el.srcObject = null; } catch { /* ignore */ }
  await b.ctx.close().catch(() => {});
  notify();
}

export function setStreamMonitor(on: boolean) {
  if (!bus) return;
  bus.monitor = on;
  bus.monitorGain.gain.setTargetAtTime(on ? 1 : 0, bus.ctx.currentTime, 0.02);
  notify();
}

export function setStreamGain(v: number) {
  if (!bus) return;
  bus.gain.gain.setTargetAtTime(Math.max(0, Math.min(2, v)), bus.ctx.currentTime, 0.02);
}

/** Play any audio src (data:/blob:/https:) into the stream device.
 *  Returns the element so callers keep their own progress/ended handlers. */
export function playThroughStream(src: string): HTMLAudioElement | null {
  if (!bus) return null;
  const el = new Audio(src);
  el.crossOrigin = "anonymous";
  // Element audio is graph-routed, so it must not also hit the default device.
  el.muted = true;
  const node = bus.ctx.createMediaElementSource(el);
  node.connect(bus.gain);
  el.addEventListener("ended", () => { try { node.disconnect(); } catch { /* ignore */ } });
  return el;
}

/** Live level of whatever is currently on the bus (0–1), for meters. */
export function attachStreamMeter(cb: (level: number) => void): () => void {
  if (!bus) return () => {};
  const analyser = bus.ctx.createAnalyser();
  analyser.fftSize = 512;
  bus.gain.connect(analyser);
  const buf = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x; }
    cb(Math.min(1, Math.sqrt(sum / buf.length) * 3));
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => { cancelAnimationFrame(raf); try { analyser.disconnect(); } catch { /* ignore */ } };
}
