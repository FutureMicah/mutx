// Saved cloned voices (provider voice IDs) + helpers to turn any audio/video into a clean WAV sample.
const KEY = "mutex_cloned_voices_v1";
export type ClonedVoice = { name: string; voiceId: string; seconds: number; createdAt: number };

export function loadCloned(): ClonedVoice[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
export function saveCloned(list: ClonedVoice[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* noop */ }
}

/** Decode audio or video (mp4/mov/webm/mp3/wav…) → mono 22.05 kHz WAV, trimmed to maxSec. */
export async function toCleanWav(blob: Blob, maxSec = 180): Promise<{ wav: Blob; seconds: number }> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close().catch(() => {});
  const sr = 22050;
  const seconds = Math.min(decoded.duration, maxSec);
  const off = new OfflineAudioContext(1, Math.ceil(seconds * sr), sr);
  const src = off.createBufferSource(); src.buffer = decoded;
  const hp = off.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 80; // remove rumble
  src.connect(hp).connect(off.destination); src.start();
  const r = await off.startRendering();
  const d = r.getChannelData(0);
  let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const g = peak > 0 ? 0.9 / peak : 1; // normalise
  const ab = new ArrayBuffer(44 + d.length * 2), v = new DataView(ab);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + d.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) { const s = Math.max(-1, Math.min(1, d[i] * g)); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return { wav: new Blob([ab], { type: "audio/wav" }), seconds: decoded.duration };
}
