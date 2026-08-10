import { useEffect, useMemo, useRef, useState } from "react";
import { GitCompare, RotateCcw, ArrowLeftRight, AlertTriangle, Undo2, Redo2, X } from "lucide-react";

export type CompareWord = { word: string; punctuated_word?: string; start: number; end: number; confidence: number };

const label = (w?: CompareWord) => (w ? (w.punctuated_word ?? w.word) : "");

/** Side-by-side transcript version diff with highlighted word changes,
 *  a confirmation step before restoring, and an immediate rollback window. */
export function VersionCompare({
  versions,
  cursor,
  onRestore,
  onUndoRestore,
  onRedoRestore,
  canUndo = false,
  canRedo = false,
}: {
  versions: CompareWord[][];
  cursor: number;
  onRestore: (index: number) => void;
  onUndoRestore?: () => void;
  onRedoRestore?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}) {
  const [left, setLeft] = useState(Math.max(0, cursor - 1));
  const [right, setRight] = useState(cursor);
  const [confirmIdx, setConfirmIdx] = useState<number | null>(null);
  const [rollback, setRollback] = useState<{ from: number; at: number } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const tickRef = useRef<number | null>(null);

  const l = versions[Math.min(left, versions.length - 1)] ?? [];
  const r = versions[Math.min(right, versions.length - 1)] ?? [];

  const changed = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < Math.max(l.length, r.length); i++) {
      if (label(l[i]) !== label(r[i])) set.add(i);
    }
    return set;
  }, [l, r]);

  // 15s rollback window countdown after a restore
  useEffect(() => {
    if (!rollback) return;
    setSecondsLeft(15);
    tickRef.current = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) { setRollback(null); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [rollback]);

  if (versions.length === 0) return null;

  const swap = () => { setLeft(right); setRight(left); };

  const doRestore = (index: number) => {
    onRestore(index);
    setConfirmIdx(null);
    setRollback({ from: index, at: Date.now() });
  };

  const confirmWords = confirmIdx !== null ? (versions[confirmIdx] ?? []) : [];
  const confirmDiff = confirmIdx !== null
    ? confirmWords.reduce((n, w, i) => (label(w) !== label(versions[cursor]?.[i]) ? n + 1 : n), 0)
    : 0;

  return (
    <div className="relative mt-3 rounded-lg bg-background/40 p-2 ring-1 ring-white/5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><GitCompare className="h-3 w-3" /> Compare versions</span>
        <span className="inline-flex items-center gap-2 normal-case">
          <span className={`font-mono ${changed.size ? "text-amber-300" : "text-cyan-glow"}`}>{changed.size} word{changed.size === 1 ? "" : "s"} changed</span>
          <button onClick={swap} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12]"><ArrowLeftRight className="h-3 w-3" /> swap</button>
          <button onClick={onUndoRestore} disabled={!canUndo || !onUndoRestore} title="Undo (step back one version)"
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12] disabled:opacity-40"><Undo2 className="h-3 w-3" /> undo</button>
          <button onClick={onRedoRestore} disabled={!canRedo || !onRedoRestore} title="Redo (step forward one version)"
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12] disabled:opacity-40"><Redo2 className="h-3 w-3" /> redo</button>
        </span>
      </div>

      {/* Immediate rollback window after a restore */}
      {rollback && (
        <div role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-cyan-glow/10 px-2.5 py-1.5 text-[10.5px] text-cyan-glow ring-1 ring-cyan-glow/30">
          <span>Restored v{rollback.from + 1}.</span>
          <button onClick={() => { onUndoRestore?.(); setRollback(null); }} disabled={!onUndoRestore}
            className="inline-flex items-center gap-1 rounded-full bg-cyan-glow/20 px-2 py-0.5 font-semibold hover:bg-cyan-glow/30 disabled:opacity-40">
            <Undo2 className="h-3 w-3" /> Roll back
          </button>
          <span className="font-mono text-muted-foreground">{secondsLeft}s</span>
          <button onClick={() => setRollback(null)} aria-label="Dismiss" className="ml-auto rounded-full bg-white/10 p-1 hover:bg-white/20"><X className="h-3 w-3" /></button>
        </div>
      )}

      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Side title="Version A" versions={versions} index={left} setIndex={setLeft} words={l} other={r} changed={changed} tone="from" onRestore={setConfirmIdx} cursor={cursor} />
        <Side title="Version B" versions={versions} index={right} setIndex={setRight} words={r} other={l} changed={changed} tone="to" onRestore={setConfirmIdx} cursor={cursor} />
      </div>

      {/* Confirmation dialog */}
      {confirmIdx !== null && (
        <div className="absolute inset-0 z-30 grid place-items-center rounded-lg bg-background/80 p-3 backdrop-blur">
          <div role="dialog" aria-modal="true" aria-label="Confirm restore" className="w-full max-w-sm rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-[2px] h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0 text-[11.5px]">
                <p className="font-semibold text-foreground">Restore v{confirmIdx + 1}?</p>
                <p className="mt-0.5 text-muted-foreground">
                  This adds v{confirmIdx + 1} as a new version on top of v{cursor + 1} — {confirmDiff} word{confirmDiff === 1 ? "" : "s"} will change.
                  Nothing is deleted, and you can undo or roll back straight after.
                </p>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2 text-[11px]">
              <button onClick={() => setConfirmIdx(null)} className="rounded-full bg-white/[0.06] px-3 py-1 text-foreground hover:bg-white/[0.12]">Cancel</button>
              <button onClick={() => doRestore(confirmIdx)} className="inline-flex items-center gap-1 rounded-full bg-cyan-glow/20 px-3 py-1 font-semibold text-cyan-glow ring-1 ring-cyan-glow/30 hover:bg-cyan-glow/30">
                <RotateCcw className="h-3 w-3" /> Restore
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Side({
  title, versions, index, setIndex, words, other, changed, tone, onRestore, cursor,
}: {
  title: string;
  versions: CompareWord[][];
  index: number;
  setIndex: (n: number) => void;
  words: CompareWord[];
  other: CompareWord[];
  changed: Set<number>;
  tone: "from" | "to";
  onRestore: (index: number) => void;
  cursor: number;
}) {
  const hl = tone === "from"
    ? "bg-destructive/15 text-destructive line-through decoration-destructive/60"
    : "bg-cyan-glow/15 text-cyan-glow";

  return (
    <div className="rounded-lg bg-white/[0.02] p-2 ring-1 ring-white/5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[9.5px] uppercase tracking-widest text-muted-foreground">{title}</span>
          <select
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground ring-1 ring-white/10 focus:ring-cyan-glow"
          >
            {versions.map((_, i) => (
              <option key={i} value={i} className="bg-background">v{i + 1}{i === cursor ? " (current)" : ""}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() => onRestore(index)}
          disabled={index === cursor}
          className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-foreground hover:bg-white/[0.12] disabled:opacity-40"
          title={index === cursor ? "Already the current version" : `Restore v${index + 1}`}
        >
          <RotateCcw className="h-3 w-3" /> Restore this version
        </button>
      </div>

      <div className="mt-1.5 max-h-32 overflow-y-auto text-[11.5px] leading-relaxed">
        {words.length === 0 ? (
          <p className="text-[10px] text-muted-foreground">Empty version.</p>
        ) : (
          <div className="flex flex-wrap gap-x-1 gap-y-0.5">
            {words.map((w, i) => (
              <span
                key={i}
                title={changed.has(i) ? `was: ${label(other[i]) || "∅"}` : `conf ${(w.confidence * 100).toFixed(0)}%`}
                className={`rounded px-0.5 ${changed.has(i) ? hl : "text-foreground/80"}`}
              >
                {label(w)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
