import { useEffect, useMemo, useState } from "react";
import { ScrollText, Search, X, Filter } from "lucide-react";
import { loadAudit, type AuditEntry } from "@/lib/consent";

type WmFilter = "any" | "on" | "off";

/** In-app audit log viewer — search + filter by time range, voice, model,
 *  watermark state and content hash. No exporting required. */
export function AuditViewer() {
  const [all, setAll] = useState<AuditEntry[]>([]);
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [voice, setVoice] = useState("all");
  const [model, setModel] = useState("all");
  const [kind, setKind] = useState("all");
  const [wm, setWm] = useState<WmFilter>("any");
  const [hash, setHash] = useState("");

  useEffect(() => {
    const refresh = () => setAll(loadAudit());
    refresh();
    const iv = window.setInterval(refresh, 2000);
    window.addEventListener("storage", refresh);
    return () => { clearInterval(iv); window.removeEventListener("storage", refresh); };
  }, []);

  const voices = useMemo(() => Array.from(new Set(all.map((e) => e.voice).filter(Boolean))), [all]);
  const models = useMemo(() => Array.from(new Set(all.map((e) => e.modelId).filter(Boolean))) as string[], [all]);

  const rows = useMemo(() => {
    const fromMs = from ? new Date(from).getTime() : null;
    const toMs = to ? new Date(to).getTime() : null;
    const needle = q.trim().toLowerCase();
    const hashNeedle = hash.trim().toLowerCase();
    return all.filter((e) => {
      if (fromMs !== null && e.at < fromMs) return false;
      if (toMs !== null && e.at > toMs) return false;
      if (voice !== "all" && e.voice !== voice) return false;
      if (model !== "all" && e.modelId !== model) return false;
      if (kind !== "all" && e.kind !== kind) return false;
      if (wm === "on" && !e.watermark) return false;
      if (wm === "off" && e.watermark) return false;
      if (hashNeedle && !(e.hash ?? "").toLowerCase().includes(hashNeedle)) return false;
      if (needle) {
        const hay = [e.voice, e.accent, e.modelId, e.hash, e.note, e.kind, String(e.chars)].join(" ").toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [all, q, from, to, voice, model, kind, wm, hash]);

  const clear = () => { setQ(""); setFrom(""); setTo(""); setVoice("all"); setModel("all"); setKind("all"); setWm("any"); setHash(""); };
  const active = q || from || to || hash || voice !== "all" || model !== "all" || kind !== "all" || wm !== "any";

  return (
    <div className="glass rounded-3xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            <ScrollText className="h-3.5 w-3.5" /> Audit log viewer
          </div>
          <h3 className="mt-2 font-display text-lg font-semibold">Review usage in-app</h3>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">{rows.length} / {all.length} events</span>
      </div>

      {/* Filters */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search voice, model, note…"
                 className="w-full rounded-lg bg-background/60 pl-8 pr-2 py-2 text-xs text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        </label>
        <input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="Content hash…"
               className="w-full rounded-lg bg-background/60 px-2 py-2 font-mono text-xs text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        <label className="block text-[9.5px] uppercase tracking-widest text-muted-foreground">
          From
          <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)}
                 className="mt-0.5 w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        </label>
        <label className="block text-[9.5px] uppercase tracking-widest text-muted-foreground">
          To
          <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)}
                 className="mt-0.5 w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
        </label>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Filter className="h-3 w-3" /> filters</span>
        <select value={voice} onChange={(e) => setVoice(e.target.value)} className="rounded-lg bg-background/60 px-2 py-1 text-[11px] normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
          <option value="all" className="bg-background">All voices</option>
          {voices.map((v) => <option key={v} value={v} className="bg-background">{v}</option>)}
        </select>
        <select value={model} onChange={(e) => setModel(e.target.value)} className="rounded-lg bg-background/60 px-2 py-1 text-[11px] normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
          <option value="all" className="bg-background">All models</option>
          {models.map((m) => <option key={m} value={m} className="bg-background">{m}</option>)}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-lg bg-background/60 px-2 py-1 text-[11px] normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
          <option value="all" className="bg-background">All kinds</option>
          <option value="tts" className="bg-background">tts</option>
          <option value="record" className="bg-background">record</option>
          <option value="revoke" className="bg-background">revoke</option>
        </select>
        <div className="flex gap-1 rounded-full bg-white/[0.04] p-0.5">
          {(["any", "on", "off"] as const).map((w) => (
            <button key={w} onClick={() => setWm(w)}
              className={`rounded-full px-2 py-0.5 text-[10px] ${wm === w ? "bg-gradient-to-r from-primary to-accent text-background" : "text-muted-foreground hover:text-foreground"}`}>
              wm {w}
            </button>
          ))}
        </div>
        {active && (
          <button onClick={clear} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] normal-case text-foreground hover:bg-white/[0.12]">
            <X className="h-3 w-3" /> clear
          </button>
        )}
      </div>

      {/* Results */}
      <div className="mt-3 overflow-x-auto rounded-lg bg-background/40 ring-1 ring-white/5">
        <table className="w-full min-w-[620px] text-left font-mono text-[10.5px]">
          <thead className="text-[9.5px] uppercase tracking-widest text-muted-foreground">
            <tr className="border-b border-white/5">
              <th className="px-2 py-2">Timestamp</th>
              <th className="px-2 py-2">Kind</th>
              <th className="px-2 py-2">Voice</th>
              <th className="px-2 py-2">Model</th>
              <th className="px-2 py-2">Chars</th>
              <th className="px-2 py-2">WM</th>
              <th className="px-2 py-2">Hash</th>
              <th className="px-2 py-2">Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={8} className="px-2 py-4 text-center text-muted-foreground">No events match these filters.</td></tr>
            )}
            {rows.slice(0, 200).map((e) => (
              <tr key={e.id} className="border-b border-white/[0.03] last:border-0 hover:bg-white/[0.03]">
                <td className="whitespace-nowrap px-2 py-1.5 text-muted-foreground">{new Date(e.at).toLocaleString()}</td>
                <td className="px-2 py-1.5">
                  <span className={`rounded px-1 ${e.kind === "revoke" ? "bg-destructive/20 text-destructive" : "bg-cyan-glow/10 text-cyan-glow"}`}>{e.kind}</span>
                </td>
                <td className="px-2 py-1.5">{e.voice}{e.accent ? <span className="text-muted-foreground">/{e.accent}</span> : null}</td>
                <td className="px-2 py-1.5 text-muted-foreground">{e.modelId ?? "—"}</td>
                <td className="px-2 py-1.5">{e.chars ?? "—"}</td>
                <td className="px-2 py-1.5">{e.watermark ? <span className="text-cyan-glow">on</span> : <span className="text-muted-foreground">off</span>}</td>
                <td className="px-2 py-1.5">{e.hash ? <button onClick={() => setHash(e.hash!)} className="text-foreground underline decoration-dotted hover:text-cyan-glow" title="Filter by this hash">#{e.hash}</button> : "—"}</td>
                <td className="max-w-[180px] truncate px-2 py-1.5 text-muted-foreground">{e.note ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 200 && <p className="mt-1 text-[10px] text-muted-foreground">Showing the 200 most recent matches — narrow the range to see older events.</p>}
    </div>
  );
}
