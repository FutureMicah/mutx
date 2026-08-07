import { useMemo, useState } from "react";
import { GitCompare, RotateCcw, ArrowLeftRight } from "lucide-react";

export type CompareWord = { word: string; punctuated_word?: string; start: number; end: number; confidence: number };

const label = (w?: CompareWord) => (w ? (w.punctuated_word ?? w.word) : "");

/** Side-by-side transcript version diff with highlighted word changes
 *  and one-click restore for either side. */
export function VersionCompare({
  versions,
  cursor,
  onRestore,
}: {
  versions: CompareWord[][];
  cursor: number;
  onRestore: (index: number) => void;
}) {
  const [left, setLeft] = useState(Math.max(0, cursor - 1));
  const [right, setRight] = useState(cursor);

  const l = versions[Math.min(left, versions.length - 1)] ?? [];
  const r = versions[Math.min(right, versions.length - 1)] ?? [];

  const changed = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < Math.max(l.length, r.length); i++) {
      if (label(l[i]) !== label(r[i])) set.add(i);
    }
    return set;
  }, [l, r]);

  if (versions.length === 0) return null;

  const swap = () => { setLeft(right); setRight(left); };

  return (
    <div className="mt-3 rounded-lg bg-background/40 p-2 ring-1 ring-white/5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><GitCompare className="h-3 w-3" /> Compare versions</span>
        <span className="inline-flex items-center gap-2 normal-case">
          <span className={`font-mono ${changed.size ? "text-amber-300" : "text-cyan-glow"}`}>{changed.size} word{changed.size === 1 ? "" : "s"} changed</span>
          <button onClick={swap} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12]"><ArrowLeftRight className="h-3 w-3" /> swap</button>
        </span>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Side title="Version A" versions={versions} index={left} setIndex={setLeft} words={l} other={r} changed={changed} tone="from" onRestore={onRestore} cursor={cursor} />
        <Side title="Version B" versions={versions} index={right} setIndex={setRight} words={r} other={l} changed={changed} tone="to" onRestore={onRestore} cursor={cursor} />
      </div>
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
