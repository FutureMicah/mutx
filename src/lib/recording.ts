// Shared mic-capture helpers. iOS Safari only reliably records audio/mp4 (AAC).
// Chromium/Firefox prefer audio/webm;opus.

export type MimeCandidate = { mime: string; ext: string };

export const MIME_CANDIDATES: MimeCandidate[] = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/webm",              ext: "webm" },
  { mime: "audio/mp4;codecs=mp4a.40.2", ext: "m4a" },
  { mime: "audio/mp4",               ext: "m4a" },
  { mime: "audio/aac",               ext: "aac" },
];

export const FALLBACK_MIME: MimeCandidate = { mime: "audio/mp4", ext: "m4a" };

export function pickSupportedMime(): MimeCandidate | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const c of MIME_CANDIDATES) {
    try { if (MediaRecorder.isTypeSupported(c.mime)) return c; } catch { /* noop */ }
  }
  return null;
}

export function extForMime(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes("mp4")) return "m4a";
  if (m.includes("aac")) return "aac";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("wav")) return "wav";
  return "webm";
}

/**
 * Start recording with automatic fallback. Tries the best supported mime first,
 * and if MediaRecorder construction throws (iOS Safari sometimes rejects opus
 * even when isTypeSupported returns true), retries with audio/mp4.
 */
export function createRecorder(stream: MediaStream): { rec: MediaRecorder; mime: string; ext: string; attempts: string[] } {
  const attempts: string[] = [];
  const tryMime = (m: string | undefined) => {
    try {
      attempts.push(m ?? "(default)");
      return m ? new MediaRecorder(stream, { mimeType: m }) : new MediaRecorder(stream);
    } catch (e) {
      attempts[attempts.length - 1] += ` ✗ ${(e as Error).message}`;
      return null;
    }
  };
  const preferred = pickSupportedMime();
  let rec = preferred ? tryMime(preferred.mime) : null;
  if (!rec) rec = tryMime(FALLBACK_MIME.mime);             // iOS Safari fallback
  if (!rec) rec = tryMime(undefined);                       // browser default
  if (!rec) throw new Error(`No supported MediaRecorder mime. Tried: ${attempts.join(", ")}`);
  const mime = rec.mimeType || preferred?.mime || FALLBACK_MIME.mime;
  return { rec, mime, ext: extForMime(mime), attempts };
}

export function bufToB64(buf: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

/* ────────────────────────────────────────────────────────────
 * On-device audio humanization chain
 * Auto-gain (compressor makeup) → gentle low-shelf warm →
 * presence tilt (2.5 kHz bump) → de-ess low-pass → soft compressor.
 * Returns a NEW MediaStream that can be fed into MediaRecorder.
 * ──────────────────────────────────────────────────────────── */
export type HumanizeHandle = {
  processedStream: MediaStream;
  ctx: AudioContext;
  setEnabled: (on: boolean) => void;
  dispose: () => void;
};

export function humanizeStream(input: MediaStream): HumanizeHandle {
  const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const source = ctx.createMediaStreamSource(input);

  // Warm low-shelf (+2 dB @ 180 Hz) — body & presence
  const warm = ctx.createBiquadFilter();
  warm.type = "lowshelf"; warm.frequency.value = 180; warm.gain.value = 2.2;

  // Presence peak (+3 dB @ 2.6 kHz) — intelligibility
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking"; presence.frequency.value = 2600; presence.Q.value = 1.1; presence.gain.value = 3;

  // De-ess (-4 dB @ 7 kHz)
  const deess = ctx.createBiquadFilter();
  deess.type = "peaking"; deess.frequency.value = 7000; deess.Q.value = 3; deess.gain.value = -4;

  // High-pass rumble cut @ 80 Hz
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 80;

  // Soft compressor for even level / auto-gain feel
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 24;
  comp.ratio.value = 3;
  comp.attack.value = 0.008;
  comp.release.value = 0.18;

  // Makeup gain
  const makeup = ctx.createGain();
  makeup.gain.value = 1.35;

  // Bypass gain lets us disable the chain live
  const bypass = ctx.createGain();
  bypass.gain.value = 1;

  const dest = ctx.createMediaStreamDestination();

  // Wire: source → hp → warm → presence → deess → comp → makeup → bypass → dest
  source.connect(hp);
  hp.connect(warm);
  warm.connect(presence);
  presence.connect(deess);
  deess.connect(comp);
  comp.connect(makeup);
  makeup.connect(bypass);
  bypass.connect(dest);

  return {
    processedStream: dest.stream,
    ctx,
    setEnabled: (on: boolean) => {
      // when off, collapse the tone shaping by zeroing the shelves & pushing comp threshold up
      warm.gain.value = on ? 2.2 : 0;
      presence.gain.value = on ? 3 : 0;
      deess.gain.value = on ? -4 : 0;
      comp.threshold.value = on ? -22 : -100;
      makeup.gain.value = on ? 1.35 : 1;
    },
    dispose: () => {
      try { source.disconnect(); } catch { /* noop */ }
      try { ctx.close(); } catch { /* noop */ }
    },
  };
}

/* ────────────────────────────────────────────────────────────
 * Post-recording validator — decodes an audio blob to prove
 * that the recorded container + codec is actually playable
 * on THIS device (catches iOS mp4 corruption early).
 * ──────────────────────────────────────────────────────────── */
export type ValidationResult = {
  ok: boolean;
  mime: string;
  ext: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  bytes: number;
  reason?: string;
};

export async function validateAudioBlob(blob: Blob, declaredMime?: string): Promise<ValidationResult> {
  const mime = declaredMime || blob.type || "application/octet-stream";
  const ext = extForMime(mime);
  const bytes = blob.size;
  try {
    const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const buf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    const result: ValidationResult = {
      ok: true, mime, ext, bytes,
      durationSec: decoded.duration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
    };
    ctx.close().catch(() => { /* noop */ });
    return result;
  } catch (e) {
    return {
      ok: false, mime, ext, bytes,
      durationSec: 0, sampleRate: 0, channels: 0,
      reason: e instanceof Error ? e.message : "decode failed",
    };
  }
}
