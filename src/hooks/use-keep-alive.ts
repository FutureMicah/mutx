import { useEffect, useRef, useState } from "react";

type WakeLockSentinel = { released: boolean; release: () => Promise<void>; addEventListener: (t: string, fn: () => void) => void };

/**
 * Keeps the browser tab + screen alive during long sessions (like Awesome Screenshot).
 * - Screen Wake Lock: prevents screen sleep (Chrome/Edge/Safari)
 * - Silent audio loop: prevents background tab throttling
 * - Visibility re-acquire: re-grabs lock when user comes back
 */
export function useKeepAlive(enabled: boolean) {
  const [active, setActive] = useState(false);
  const [supported, setSupported] = useState(true);
  const lockRef = useRef<WakeLockSentinel | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    setSupported("wakeLock" in navigator);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const acquire = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<WakeLockSentinel> } };
        if (nav.wakeLock) {
          const lock = await nav.wakeLock.request("screen");
          lockRef.current = lock;
          lock.addEventListener("release", () => setActive(false));
          setActive(true);
        }
      } catch {
        setActive(false);
      }

      // Silent audio loop — keeps the tab from being throttled by the browser
      try {
        if (!audioRef.current) {
          const Ctx: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new Ctx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.0001; // inaudible
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          audioRef.current = { ctx, osc, gain };
        }
      } catch { /* ignore */ }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible" && !lockRef.current?.released) acquire();
    };

    acquire();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lockRef.current?.release().catch(() => {});
      lockRef.current = null;
      const a = audioRef.current;
      if (a) {
        try { a.osc.stop(); } catch { /* noop */ }
        a.ctx.close().catch(() => {});
        audioRef.current = null;
      }
      setActive(false);
    };
  }, [enabled]);

  return { active, supported };
}
