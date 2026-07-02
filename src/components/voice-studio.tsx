import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2, Play, Square, Mic, FileText, Wand2, AlertTriangle } from "lucide-react";
import { synthesizeVoice, transcribeAudio, ACCENT_VOICES, VOICE_PROFILES, type VoiceProfile } from "@/lib/api/voice.functions";
import { createRecorder, bufToB64 } from "@/lib/recording";

type DiagState = "idle" | "requesting-mic" | "recording" | "encoding" | "uploading" | "done" | "error";
type SttModel = "nova-2" | "nova-2-general" | "nova-2-meeting" | "nova-2-phonecall" | "nova-3" | "enhanced" | "base";

export function VoiceStudio({ activeVoiceName }: { activeVoiceName: string }) {
  const synth = useServerFn(synthesizeVoice);
  const stt = useServerFn(transcribeAudio);

  const [text, setText] = useState("Welcome to Mutex. This is my cloned voice — crisp, expressive, real.");
  const [stability, setStability] = useState(0.45);
  const [similarity, setSimilarity] = useState(0.8);
  const [style, setStyle] = useState(0.55);
  const [speed, setSpeed] = useState(1);
  const [speakerBoost, setSpeakerBoost] = useState(true);
  const [accent, setAccent] = useState<string>("default");
  const [modelId, setModelId] = useState<"eleven_multilingual_v2" | "eleven_turbo_v2_5">("eleven_multilingual_v2");
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // STT + diagnostics
  const [recording, setRecording] = useState(false);
  const [sttBusy, setSttBusy] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [sttModel, setSttModel] = useState<SttModel>("nova-2");
  const [sttLang, setSttLang] = useState<string>("en");
  const [detectLang, setDetectLang] = useState(false);
  const [diarize, setDiarize] = useState(true);
  const [smartFormat, setSmartFormat] = useState(true);
  const [punctuate, setPunctuate] = useState(true);
  const [utterances, setUtterances] = useState(false);
  const [fillerWords, setFillerWords] = useState(false);
  const [numerals, setNumerals] = useState(true);
  const [profanityFilter, setProfanityFilter] = useState(false);
  const [keywordsInput, setKeywordsInput] = useState("");
  const [diag, setDiag] = useState<{ state: DiagState; mime?: string; attempts?: string[]; bytes?: number; lastError?: string }>({ state: "idle" });
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const applyProfile = (p: VoiceProfile) => {
    setAccent(p.accent);
    setModelId(p.modelId === "eleven_turbo_v2" ? "eleven_turbo_v2_5" : p.modelId);
    setStability(p.stability);
    setSimilarity(p.similarity);
    setStyle(p.style);
    setSpeed(p.speed);
    setSpeakerBoost(p.speakerBoost);
    setActiveProfileId(p.id);
  };

  const accentsByRegion = useMemo(() => {
    const groups: Record<string, Array<[string, { id: string; label: string; region: string }]>> = {};
    for (const entry of Object.entries(ACCENT_VOICES)) {
      const region = entry[1].region;
      (groups[region] ||= []).push(entry);
    }
    return groups;
  }, []);

  const speak = async () => {
    setErr(null); setBusy(true);
    try {
      const { audioBase64, mime } = await synth({ data: { text, voiceName: activeVoiceName, accent, stability, similarity, style, speakerBoost, speed, modelId } });
      const a = new Audio(`data:${mime};base64,${audioBase64}`);
      audioRef.current?.pause();
      audioRef.current = a;
      a.onended = () => setPlaying(false);
      await a.play();
      setPlaying(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "TTS failed");
    } finally { setBusy(false); }
  };

  const stop = () => { audioRef.current?.pause(); setPlaying(false); };

  const startRec = async () => {
    setErr(null); setTranscript(null); setDetectedLang(null);
    setDiag({ state: "requesting-mic" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const { rec, mime, attempts } = createRecorder(stream);
      setDiag({ state: "recording", mime, attempts });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onerror = (ev) => {
        const message = (ev as unknown as { error?: { message?: string } }).error?.message || "MediaRecorder error";
        setDiag((d) => ({ ...d, state: "error", lastError: message }));
        setErr(message);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        setDiag((d) => ({ ...d, state: "encoding", bytes: blob.size }));
        const buf = await blob.arrayBuffer();
        const b64 = bufToB64(buf);
        setSttBusy(true);
        setDiag((d) => ({ ...d, state: "uploading" }));
        try {
          const keywords = keywordsInput.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 20);
          const out = await stt({ data: {
            audioBase64: b64, mime,
            model: sttModel,
            language: sttLang, detectLanguage: detectLang,
            diarize, smartFormat, punctuate, utterances,
            fillerWords, numerals, profanityFilter,
            keywords: keywords.length ? keywords : undefined,
          } });
          setTranscript(out.transcript || "(no speech detected)");
          setDetectedLang(out.detectedLanguage ?? null);
          setDiag((d) => ({ ...d, state: "done" }));
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Transcription failed";
          setErr(msg);
          setDiag((d) => ({ ...d, state: "error", lastError: msg }));
        } finally { setSttBusy(false); }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Mic access denied";
      setErr(msg);
      setDiag({ state: "error", lastError: msg });
    }
  };

  const stopRec = () => { recRef.current?.stop(); recRef.current = null; setRecording(false); };

  return (
    <div id="voice-studio" className="glass rounded-3xl p-4 sm:p-6 lg:col-span-3 scroll-mt-24">
      <div className="mb-4">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Voice studio</div>
        <h3 className="mt-2 font-display text-xl sm:text-2xl font-semibold">ElevenLabs · Deepgram</h3>
        <p className="mt-1 text-xs text-muted-foreground">Expressive cloned-voice TTS and pro transcription — active voice: <span className="text-foreground">{activeVoiceName}</span>.</p>
      </div>

      {/* One-tap preset profiles */}
      <div className="mb-4 rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/5">
        <div className="mb-2 flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground"><Sparkles className="h-3 w-3" /> One-tap profiles</div>
          {activeProfileId && <button onClick={() => setActiveProfileId(null)} className="text-[10px] text-muted-foreground hover:text-foreground">Clear</button>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VOICE_PROFILES.map((p) => (
            <button
              key={p.id}
              onClick={() => applyProfile(p)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 transition ${activeProfileId === p.id ? "bg-gradient-to-r from-primary to-accent text-background ring-transparent" : "bg-white/[0.04] text-foreground ring-white/10 hover:bg-white/[0.08]"}`}
              title={`${ACCENT_VOICES[p.accent]?.label ?? p.accent} · ${p.modelId}`}
            >
              <span>{p.emoji}</span> {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* TTS */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><Wand2 className="h-3.5 w-3.5" /> Synthesize</div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            className="w-full rounded-lg bg-background/40 px-3 py-2 text-sm outline-none ring-1 ring-white/5 focus:ring-cyan-glow resize-none"
            placeholder="Type something for the cloned voice to say…"
          />

          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <label className="block">
              <div className="mb-1">Accent / character</div>
              <select value={accent} onChange={(e) => { setAccent(e.target.value); setActiveProfileId(null); }} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                {Object.entries(accentsByRegion).map(([region, list]) => (
                  <optgroup key={region} label={region} className="bg-background">
                    {list.map(([k, v]) => (
                      <option key={k} value={k} className="bg-background">{v.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="block">
              <div className="mb-1">Model</div>
              <select value={modelId} onChange={(e) => { setModelId(e.target.value as typeof modelId); setActiveProfileId(null); }} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                <option value="eleven_multilingual_v2" className="bg-background">Multilingual v2 · most human</option>
                <option value="eleven_turbo_v2_5" className="bg-background">Turbo v2.5 · low latency</option>
              </select>
            </label>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-[10px] uppercase tracking-widest text-muted-foreground sm:grid-cols-4">
            <Knob label="Stability" value={stability} onChange={(n) => { setStability(n); setActiveProfileId(null); }} />
            <Knob label="Similarity" value={similarity} onChange={(n) => { setSimilarity(n); setActiveProfileId(null); }} />
            <Knob label="Style" value={style} onChange={(n) => { setStyle(n); setActiveProfileId(null); }} />
            <Knob label="Speed" value={speed} min={0.7} max={1.2} onChange={(n) => { setSpeed(n); setActiveProfileId(null); }} />
          </div>

          <label className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={speakerBoost} onChange={(e) => { setSpeakerBoost(e.target.checked); setActiveProfileId(null); }} className="accent-cyan-glow" />
            Speaker boost (clarity + presence)
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {playing ? (
              <button onClick={stop} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop</button>
            ) : (
              <button onClick={speak} disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Speak as {accent !== "default" ? ACCENT_VOICES[accent].label : activeVoiceName}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">MP3 · 128kbps</span>
          </div>
        </div>

        {/* STT */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><FileText className="h-3.5 w-3.5" /> Transcribe</div>

          {/* Extended STT settings */}
          <div className="mb-3 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <label className="block">
              <div className="mb-1">Model</div>
              <select value={sttModel} onChange={(e) => setSttModel(e.target.value as SttModel)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                <option value="nova-3" className="bg-background">Nova-3 · latest</option>
                <option value="nova-2" className="bg-background">Nova-2 · balanced</option>
                <option value="nova-2-meeting" className="bg-background">Nova-2 · meeting</option>
                <option value="nova-2-phonecall" className="bg-background">Nova-2 · phone call</option>
                <option value="enhanced" className="bg-background">Enhanced</option>
                <option value="base" className="bg-background">Base · fastest</option>
              </select>
            </label>
            <label className="block">
              <div className="mb-1">Language</div>
              <select value={sttLang} onChange={(e) => setSttLang(e.target.value)} disabled={detectLang} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow disabled:opacity-50">
                <option value="en" className="bg-background">English</option>
                <option value="es" className="bg-background">Spanish</option>
                <option value="fr" className="bg-background">French</option>
                <option value="de" className="bg-background">German</option>
                <option value="it" className="bg-background">Italian</option>
                <option value="pt" className="bg-background">Portuguese</option>
                <option value="nl" className="bg-background">Dutch</option>
                <option value="ja" className="bg-background">Japanese</option>
                <option value="ko" className="bg-background">Korean</option>
                <option value="zh" className="bg-background">Chinese</option>
                <option value="hi" className="bg-background">Hindi</option>
                <option value="ru" className="bg-background">Russian</option>
                <option value="ar" className="bg-background">Arabic</option>
                <option value="tr" className="bg-background">Turkish</option>
                <option value="sv" className="bg-background">Swedish</option>
                <option value="pl" className="bg-background">Polish</option>
              </select>
            </label>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-1.5 text-[11px] text-muted-foreground sm:grid-cols-3">
            <Toggle label="Auto-detect" checked={detectLang} onChange={setDetectLang} />
            <Toggle label="Diarize" checked={diarize} onChange={setDiarize} />
            <Toggle label="Smart format" checked={smartFormat} onChange={setSmartFormat} />
            <Toggle label="Punctuate" checked={punctuate} onChange={setPunctuate} />
            <Toggle label="Utterances" checked={utterances} onChange={setUtterances} />
            <Toggle label="Numerals" checked={numerals} onChange={setNumerals} />
            <Toggle label="Filler words" checked={fillerWords} onChange={setFillerWords} />
            <Toggle label="Profanity filter" checked={profanityFilter} onChange={setProfanityFilter} />
          </div>

          <label className="mb-3 block text-[10px] uppercase tracking-widest text-muted-foreground">
            <div className="mb-1">Boost keywords (comma-separated)</div>
            <input value={keywordsInput} onChange={(e) => setKeywordsInput(e.target.value)} placeholder="e.g. Mutex, ElevenLabs, Deepgram" className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <button onClick={stopRec} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop &amp; transcribe</button>
            ) : (
              <button onClick={startRec} disabled={sttBusy} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-glow to-primary px-4 py-2 text-xs font-semibold text-background disabled:opacity-60">
                {sttBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />} {sttBusy ? "Transcribing…" : "Record clip"}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">Deepgram · {sttModel}</span>
            {detectedLang && <span className="rounded-full bg-cyan-glow/10 px-2 py-0.5 text-[10px] font-mono text-cyan-glow">detected: {detectedLang}</span>}
          </div>
          <div className="mt-3 min-h-[88px] rounded-lg bg-background/40 px-3 py-2 text-sm ring-1 ring-white/5">
            {transcript ? <p className="whitespace-pre-wrap">{transcript}</p> : <p className="text-xs text-muted-foreground">Transcripts appear here. Tap record, speak, hit stop.</p>}
          </div>

          {/* Diagnostics panel */}
          <div className="mt-3 rounded-lg bg-background/40 p-3 text-[11px] ring-1 ring-white/5">
            <div className="mb-1 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
              <AlertTriangle className="h-3 w-3" /> Recorder diagnostics
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[10.5px]">
              <dt className="text-muted-foreground">state</dt><dd>{diag.state}</dd>
              <dt className="text-muted-foreground">mime</dt><dd className="truncate">{diag.mime ?? "—"}</dd>
              <dt className="text-muted-foreground">size</dt><dd>{diag.bytes ? `${diag.bytes} B` : "—"}</dd>
              <dt className="text-muted-foreground">tried</dt><dd className="truncate">{diag.attempts?.join("  →  ") ?? "—"}</dd>
              <dt className="text-muted-foreground">error</dt><dd className="text-destructive break-words">{diag.lastError ?? "—"}</dd>
            </dl>
          </div>
        </div>
      </div>

      {err && <p className="mt-3 text-xs text-destructive break-words">Error: {err}</p>}
    </div>
  );
}

function Knob({ label, value, onChange, min = 0, max = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between">
        <span>{label}</span>
        <span className="font-mono text-[10px] normal-case text-foreground">{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-cyan-glow" />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (b: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/[0.03] px-2 py-1.5 ring-1 ring-white/5 hover:bg-white/[0.06]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-cyan-glow" />
      <span className="truncate">{label}</span>
    </label>
  );
}
