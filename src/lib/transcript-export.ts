// Transcript export helpers — SRT / VTT / JSON from Deepgram word-level output.
export type ExportWord = {
  word: string;
  punctuated_word?: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: number;
};

function fmtTs(sec: number, sep: "," | "."): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(ms).padStart(3, "0")}`;
}

/** Group words into cue lines — new cue on speaker change, >0.7s gap, or every ~10 words. */
export function groupIntoCues(words: ExportWord[]): Array<{ start: number; end: number; text: string; speaker?: number }> {
  const cues: Array<{ start: number; end: number; text: string; speaker?: number }> = [];
  let cur: { start: number; end: number; tokens: string[]; speaker?: number } | null = null;
  for (const w of words) {
    const tok = w.punctuated_word || w.word;
    const speakerChanged = cur && cur.speaker !== w.speaker;
    const gap = cur ? w.start - cur.end : 0;
    const tooLong = cur ? cur.tokens.length >= 10 : false;
    if (!cur || speakerChanged || gap > 0.7 || tooLong) {
      if (cur) cues.push({ start: cur.start, end: cur.end, text: cur.tokens.join(" "), speaker: cur.speaker });
      cur = { start: w.start, end: w.end, tokens: [tok], speaker: w.speaker };
    } else {
      cur.tokens.push(tok); cur.end = w.end;
    }
  }
  if (cur) cues.push({ start: cur.start, end: cur.end, text: cur.tokens.join(" "), speaker: cur.speaker });
  return cues;
}

export function toSRT(words: ExportWord[]): string {
  const cues = groupIntoCues(words);
  return cues.map((c, i) => {
    const label = c.speaker !== undefined ? `[S${c.speaker}] ` : "";
    return `${i + 1}\n${fmtTs(c.start, ",")} --> ${fmtTs(c.end, ",")}\n${label}${c.text}\n`;
  }).join("\n");
}

export function toVTT(words: ExportWord[]): string {
  const cues = groupIntoCues(words);
  const body = cues.map((c) => {
    const label = c.speaker !== undefined ? `<v Speaker ${c.speaker}>` : "";
    return `${fmtTs(c.start, ".")} --> ${fmtTs(c.end, ".")}\n${label}${c.text}\n`;
  }).join("\n");
  return `WEBVTT\n\n${body}`;
}

export function toJSON(words: ExportWord[], meta?: Record<string, unknown>): string {
  return JSON.stringify({ meta: meta ?? {}, cues: groupIntoCues(words), words }, null, 2);
}

export function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
