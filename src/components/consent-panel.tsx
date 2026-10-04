import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ShieldCheck, ShieldAlert, X, ScrollText, Trash2, Droplet, Download } from "lucide-react";
import { loadConsent, saveConsent, loadAudit, clearAudit, revokeConsent, auditToCSV, auditToJSON, type ConsentState, type AuditEntry } from "@/lib/consent";
import { downloadText } from "@/lib/transcript-export";


/** Consent gate + audit log. Renders as a docked card on the dashboard.
 *  A modal opens when consent is required (first use or after revoke). */
export function ConsentPanel({ onChange }: { onChange?: (s: ConsentState) => void }) {
  const [state, setState] = useState<ConsentState>({ granted: false, watermark: true });
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [nameInput, setNameInput] = useState("");

  const refreshAudit = () => setAudit(loadAudit());
  useEffect(() => {
    const s = loadConsent(); setState(s); setNameInput(s.name ?? "");
    refreshAudit();
    const onStorage = () => { setState(loadConsent()); refreshAudit(); };
    window.addEventListener("storage", onStorage);
    const iv = window.setInterval(refreshAudit, 2000); // pick up in-tab changes
    return () => { window.removeEventListener("storage", onStorage); clearInterval(iv); };
  }, []);

  const grant = () => {
    const next: ConsentState = { granted: true, grantedAt: Date.now(), name: nameInput.trim() || "user", watermark: state.watermark };
    saveConsent(next); setState(next); setOpen(false); onChange?.(next);
  };
  const toggleWatermark = () => {
    const next = { ...state, watermark: !state.watermark };
    saveConsent(next); setState(next); onChange?.(next);
  };
  const revoke = () => {
    revokeConsent();
    const next: ConsentState = { granted: false, watermark: true };
    setState(next); refreshAudit(); onChange?.(next);
  };

  return (
    <div className="glass rounded-3xl p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            {state.granted ? <ShieldCheck className="h-4 w-4 text-cyan-glow" /> : <ShieldAlert className="h-4 w-4 text-amber-300" />}
            Consent &amp; safety
          </div>
          <h3 className="mt-2 font-display text-lg font-semibold truncate">
            {state.granted ? `Cloning enabled${state.name ? ` · ${state.name}` : ""}` : "Cloning locked"}
          </h3>
        </div>
        <button onClick={() => setOpen(true)} className="shrink-0 rounded-full glass px-3 py-1.5 text-[11px] hover:bg-white/10">Review</button>
      </div>

      <div className="mt-3 space-y-2 text-[11px]">
        <label className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Droplet className="h-3.5 w-3.5" /> Inaudible watermark
          </span>
          <button onClick={toggleWatermark} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${state.watermark ? "bg-cyan-glow/15 text-cyan-glow" : "bg-white/10 text-muted-foreground"}`}>
            {state.watermark ? "on" : "off"}
          </button>
        </label>
        <div className="rounded-lg bg-white/[0.03] px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground"><ScrollText className="h-3.5 w-3.5" /> Audit log</span>
            <span className="font-mono text-[10px] text-foreground">{audit.length} events</span>
          </div>
          <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto font-mono text-[10px]">
            {audit.length === 0 && <li className="text-muted-foreground">No activity yet.</li>}
            {audit.slice(0, 20).map((e) => (
              <li key={e.id} className="flex items-start gap-1.5">
                <span className="text-muted-foreground">{new Date(e.at).toLocaleTimeString()}</span>
                <span className={`shrink-0 rounded px-1 ${e.kind === "revoke" ? "bg-destructive/20 text-destructive" : "bg-cyan-glow/10 text-cyan-glow"}`}>{e.kind}</span>
                <span className="truncate">{e.voice}{e.accent ? `/${e.accent}` : ""}{e.chars ? ` · ${e.chars}c` : ""}{e.watermark ? " · wm" : ""}{e.hash ? ` · #${e.hash}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {state.granted ? (
            <button onClick={revoke} className="inline-flex items-center gap-1 rounded-full bg-destructive/20 px-2.5 py-1 text-[10px] font-semibold text-destructive">
              <X className="h-3 w-3" /> Revoke consent
            </button>
          ) : (
            <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-primary to-accent px-2.5 py-1 text-[10px] font-semibold text-background">
              Grant cloning consent
            </button>
          )}
          <button onClick={() => { clearAudit(); refreshAudit(); }} className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground">
            <Trash2 className="h-3 w-3" /> Clear log
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Export audit log</span>
          <button onClick={() => downloadText(`mutex-audit-${stamp()}.json`, auditToJSON(), "application/json")}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium ring-1 ring-white/10 hover:bg-white/[0.1]">
            <Download className="h-3 w-3" /> .json
          </button>
          <button onClick={() => downloadText(`mutex-audit-${stamp()}.csv`, auditToCSV(), "text/csv")}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium ring-1 ring-white/10 hover:bg-white/[0.1]">
            <Download className="h-3 w-3" /> .csv
          </button>
          <span className="text-[10px] text-muted-foreground">{audit.length} events</span>
        </div>

      </div>

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-background/80 p-4 backdrop-blur" role="dialog" aria-modal="true">
          <div className="flex min-h-full items-center justify-center py-6">
          <div className="glass w-full max-w-md rounded-3xl p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Cloning consent</div>
                <h4 className="mt-1 font-display text-xl font-semibold">Confirm you own this voice</h4>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <ul className="mt-4 space-y-2 text-[12px] text-muted-foreground">
              <li>• I consent to Mutex synthesizing speech that mimics my voice.</li>
              <li>• I will not clone any voice I am not authorized to use.</li>
              <li>• I understand every generation is logged with a fingerprint.</li>
              <li>• I can revoke consent at any time — future generations will be blocked.</li>
            </ul>
            <label className="mt-4 block text-[10px] uppercase tracking-widest text-muted-foreground">
              <span className="mb-1 block">Your name (for the audit log)</span>
              <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="e.g. Ada Lovelace"
                     className="w-full rounded-lg bg-background/60 px-3 py-2 text-sm text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
            </label>
            <label className="mt-3 flex items-center gap-2 text-[12px]">
              <input type="checkbox" checked={state.watermark} onChange={toggleWatermark} className="accent-cyan-glow" />
              Add an inaudible 18 kHz watermark to every generation
            </label>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button onClick={() => setOpen(false)} className="rounded-full glass px-4 py-2 text-xs hover:bg-white/10">Cancel</button>
              <button onClick={grant} className="rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background">I consent — enable cloning</button>
            </div>
          </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}
