import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, SkipForward, SkipBack, Sparkles, X, GripVertical } from "lucide-react";

type Action = {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  tone?: "primary" | "danger" | "default";
};

/**
 * iOS-style floating "AssistiveTouch" FAB. Draggable, snaps to the nearest
 * screen edge, expands into a radial menu of quick actions.
 */
export function AssistiveTouch({ actions }: { actions: Action[] }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 20, y: 400 };
    try {
      const raw = localStorage.getItem("mutex_fab_pos");
      if (raw) return JSON.parse(raw);
    } catch { /* noop */ }
    return { x: window.innerWidth - 76, y: window.innerHeight - 160 };
  });
  const draggingRef = useRef(false);
  const offsetRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);

  useEffect(() => {
    try { localStorage.setItem("mutex_fab_pos", JSON.stringify(pos)); } catch { /* noop */ }
  }, [pos]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      movedRef.current = true;
      const x = Math.max(8, Math.min(window.innerWidth - 64, e.clientX - offsetRef.current.x));
      const y = Math.max(8, Math.min(window.innerHeight - 64, e.clientY - offsetRef.current.y));
      setPos({ x, y });
    };
    const onUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      // snap to nearest horizontal edge
      setPos((p) => {
        const snapX = p.x + 28 < window.innerWidth / 2 ? 12 : window.innerWidth - 68;
        return { x: snapX, y: p.y };
      });
      setTimeout(() => { movedRef.current = false; }, 0);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    movedRef.current = false;
    offsetRef.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
  };

  const onClick = () => {
    if (movedRef.current) return; // drag, not tap
    setOpen((o) => !o);
  };

  const leftSide = pos.x + 28 < (typeof window !== "undefined" ? window.innerWidth : 800) / 2;

  return (
    <>
      {/* dim backdrop when open */}
      {open && <div className="fixed inset-0 z-40 bg-background/30 backdrop-blur-[2px]" onClick={() => setOpen(false)} />}

      {/* Action menu */}
      {open && (
        <div
          className="fixed z-50 flex flex-col gap-2"
          style={{
            left: leftSide ? pos.x + 64 : undefined,
            right: leftSide ? undefined : (typeof window !== "undefined" ? window.innerWidth : 800) - pos.x + 4,
            top: Math.max(12, pos.y - 80),
          }}
        >
          {actions.map((a) => (
            <button
              key={a.id}
              onClick={() => { a.onClick(); setOpen(false); }}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold shadow-lg ring-1 ring-white/10 ${
                a.tone === "primary" ? "bg-gradient-to-r from-primary to-accent text-background"
                : a.tone === "danger" ? "bg-destructive text-background"
                : "bg-background/80 text-foreground backdrop-blur"
              }`}
            >
              <span className="grid h-5 w-5 place-items-center">{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Floating handle */}
      <button
        onPointerDown={onPointerDown}
        onClick={onClick}
        className="fixed z-50 grid h-14 w-14 select-none place-items-center rounded-full bg-gradient-to-br from-primary to-accent text-background shadow-[0_8px_30px_rgba(0,0,0,0.5),0_0_30px_rgba(59,130,246,0.4)] ring-2 ring-white/20 touch-none"
        style={{ left: pos.x, top: pos.y }}
        aria-label="Quick actions"
      >
        {open ? <X className="h-5 w-5" /> : <GripVertical className="h-5 w-5" />}
      </button>
    </>
  );
}

// Default actions builder for convenience
export function makeDefaultFabActions(opts: {
  muted: boolean;
  toggleMute: () => void;
  nextVoice: () => void;
  prevVoice: () => void;
  openStudio: () => void;
}): Action[] {
  return [
    { id: "mic", label: opts.muted ? "Unmute" : "Mute", icon: opts.muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />, onClick: opts.toggleMute, tone: opts.muted ? "danger" : "primary" },
    { id: "next", label: "Next voice", icon: <SkipForward className="h-3.5 w-3.5" />, onClick: opts.nextVoice },
    { id: "prev", label: "Prev voice", icon: <SkipBack className="h-3.5 w-3.5" />, onClick: opts.prevVoice },
    { id: "studio", label: "Voice studio", icon: <Sparkles className="h-3.5 w-3.5" />, onClick: opts.openStudio, tone: "primary" },
  ];
}
