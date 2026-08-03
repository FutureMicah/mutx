// Cloning consent + audit log — all client-local, so users can inspect what was
// generated with which voice/settings and when. Persists to localStorage.

const CONSENT_KEY = "mutex_clone_consent_v1";
const AUDIT_KEY = "mutex_clone_audit_v1";
const AUDIT_LIMIT = 200;

export type ConsentState = {
  granted: boolean;
  grantedAt?: number;
  name?: string;
  watermark: boolean;
};

export type AuditEntry = {
  id: string;
  at: number;
  kind: "tts" | "record" | "revoke";
  voice: string;
  accent?: string;
  modelId?: string;
  chars?: number;
  watermark?: boolean;
  hash?: string;
  note?: string;
};

export function loadConsent(): ConsentState {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* noop */ }
  return { granted: false, watermark: true };
}
export function saveConsent(s: ConsentState) {
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify(s)); } catch { /* noop */ }
}
export function revokeConsent() {
  saveConsent({ granted: false, watermark: true });
  appendAudit({ kind: "revoke", voice: "-", note: "Consent revoked" });
}

export function loadAudit(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    return raw ? (JSON.parse(raw) as AuditEntry[]) : [];
  } catch { return []; }
}
export function appendAudit(entry: Omit<AuditEntry, "id" | "at"> & { at?: number }) {
  const list = loadAudit();
  list.unshift({ id: crypto.randomUUID(), at: entry.at ?? Date.now(), ...entry });
  try { localStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, AUDIT_LIMIT))); } catch { /* noop */ }
}
export function clearAudit() {
  try { localStorage.removeItem(AUDIT_KEY); } catch { /* noop */ }
}

/** Audit log → JSON (full fidelity, includes current consent state). */
export function auditToJSON(): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), consent: loadConsent(), events: loadAudit() }, null, 2);
}

/** Audit log → CSV with timestamp, voice, model, watermark and content hash. */
export function auditToCSV(): string {
  const cols = ["timestamp", "kind", "voice", "accent", "model", "chars", "watermark", "hash", "note"] as const;
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = loadAudit().map((e) => [
    new Date(e.at).toISOString(), e.kind, e.voice, e.accent, e.modelId,
    e.chars, e.watermark ? "yes" : "no", e.hash, e.note,
  ].map(esc).join(","));
  return [cols.join(","), ...rows].join("\n");
}


/** Cheap non-crypto hash so the audit log can fingerprint text without storing it verbatim. */
export function shortHash(input: string): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) { h ^= input.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ("00000000" + (h >>> 0).toString(16)).slice(-8);
}

/** Adds an inaudible 18kHz sine "watermark" chirp to a generated audio blob.
 *  Purely client-side, decode → mix → re-encode as WAV for maximum compat. */
export async function watermarkAudio(mp3Blob: Blob, tag = "mutex"): Promise<Blob> {
  try {
    const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const decoded = await ctx.decodeAudioData(await mp3Blob.arrayBuffer());
    const off = new OfflineAudioContext(decoded.numberOfChannels, decoded.length, decoded.sampleRate);
    const src = off.createBufferSource(); src.buffer = decoded;
    const osc = off.createOscillator(); osc.frequency.value = 18500;
    const gain = off.createGain(); gain.gain.value = 0.004; // ~ -48 dBFS: inaudible
    src.connect(off.destination); osc.connect(gain); gain.connect(off.destination);
    src.start(); osc.start();
    const rendered = await off.startRendering();
    ctx.close().catch(() => {});
    return encodeWav(rendered, tag);
  } catch {
    return mp3Blob; // fall back silently if the browser can't decode/mix
  }
}

function encodeWav(buffer: AudioBuffer, _tag: string): Blob {
  const numCh = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const len = buffer.length * numCh * 2 + 44;
  const ab = new ArrayBuffer(len);
  const view = new DataView(ab);
  const writeStr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF"); view.setUint32(4, len - 8, true); writeStr(8, "WAVE");
  writeStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true); view.setUint32(24, sr, true);
  view.setUint32(28, sr * numCh * 2, true); view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true); writeStr(36, "data"); view.setUint32(40, len - 44, true);
  let off = 44;
  const chans: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) chans.push(buffer.getChannelData(c));
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}
