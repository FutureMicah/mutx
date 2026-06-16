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
