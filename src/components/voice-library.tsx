import { useMemo, useState } from "react";
import { Search, Library, Droplet, Check } from "lucide-react";
import { VOICE_CATALOG, CATALOG_REGIONS, CATALOG_LANGS, pickAccent } from "@/lib/voice-catalog";

/** Searchable voice library — filter by text, accent region, language, watermark support. */
export function VoiceLibrary() {
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("all");
  const [lang, setLang] = useState("all");
  const [wmOnly, setWmOnly] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return VOICE_CATALOG.filter((v) => {
      if (region !== "all" && v.region !== region) return false;
      if (lang !== "all" && v.lang !== lang) return false;
      if (wmOnly && !v.watermark) return false;
      if (!needle) return true;
      return `${v.label} ${v.key} ${v.region} ${v.langLabel}`.toLowerCase().includes(needle);
    });
  }, [q, region, lang, wmOnly]);

  const choose = (key: string) => { setPicked(key); pickAccent(key); };

  return (
    <div className="glass rounded-3xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            <Library className="h-3.5 w-3.5" /> Voice library
          </div>
          <h3 className="mt-2 font-display text-lg font-semibold">{results.length} of {VOICE_CATALOG.length} voices</h3>
        </div>
        <label className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accent, language, name…"
                 className="w-full rounded-full bg-background/60 pl-8 pr-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-cyan-glow" />
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground sm:grid-cols-3">
        <label className="block">
          <div className="mb-1">Accent region</div>
          <select value={region} onChange={(e) => setRegion(e.target.value)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
            <option value="all" className="bg-background">All regions</option>
            {CATALOG_REGIONS.map((r) => <option key={r} value={r} className="bg-background">{r}</option>)}
          </select>
        </label>
        <label className="block">
          <div className="mb-1">Language</div>
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
            <option value="all" className="bg-background">All languages</option>
            {CATALOG_LANGS.map(([code, label]) => <option key={code} value={code} className="bg-background">{label}</option>)}
          </select>
        </label>
        <label className="flex cursor-pointer items-end gap-2 pb-1.5 text-[11px] normal-case tracking-normal">
          <input type="checkbox" checked={wmOnly} onChange={(e) => setWmOnly(e.target.checked)} className="accent-cyan-glow" />
          <span className="inline-flex items-center gap-1"><Droplet className="h-3 w-3" /> Watermark-capable only</span>
        </label>
      </div>

      <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto pr-1">
        {results.length === 0 && <li className="px-1 py-3 text-xs text-muted-foreground">No voices match those filters.</li>}
        {results.map((v) => (
          <li key={v.key}>
            <button onClick={() => choose(v.key)}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs ring-1 transition ${picked === v.key ? "bg-cyan-glow/10 text-cyan-glow ring-cyan-glow/40" : "bg-white/[0.02] ring-white/5 hover:bg-white/[0.06]"}`}>
              <span className="min-w-0 flex-1 truncate font-medium">{v.label}</span>
              <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] text-muted-foreground">{v.langLabel}</span>
              <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9.5px] text-muted-foreground">{v.region}</span>
              {v.watermark && <Droplet className="h-3 w-3 shrink-0 text-cyan-glow/70" />}
              {picked === v.key && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] text-muted-foreground">Picking a voice sets it as the Voice Studio accent instantly.</p>
    </div>
  );
}
