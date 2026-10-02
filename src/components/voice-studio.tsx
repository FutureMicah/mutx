import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2, Play, Square, Mic, FileText, Wand2, AlertTriangle, Save, RotateCcw, Download, ShieldAlert, Lock, Undo2, Redo2, KeyRound, History } from "lucide-react";
import { synthesizeVoice, synthesizeFish, transcribeAudio, ACCENT_VOICES, VOICE_PROFILES, STT_LANGUAGES, type VoiceProfile } from "@/lib/api/voice.functions";
import { FishClone } from "@/components/fish-clone";
import { createRecorder, bufToB64 } from "@/lib/recording";
import { friendlyVoiceError } from "@/lib/friendly-error";
import { loadConsent, appendAudit, shortHash, watermarkAudio } from "@/lib/consent";
import { toSRT, toVTT, toJSON, downloadText } from "@/lib/transcript-export";
import { ACCENT_EVENT } from "@/lib/voice-catalog";
import { VersionCompare } from "@/components/version-compare";
import { EMOTION_PRESETS, getEmotion, shapeEmotion, humanizeText } from "@/lib/emotion";
import { isStreamActive, playThroughStream, onStreamChange, streamDeviceId } from "@/lib/stream-bus";




type DiagState = "idle" | "requesting-mic" | "recording" | "encoding" | "uploading" | "done" | "error";
type SttModel = "nova-2" | "nova-2-general" | "nova-2-meeting" | "nova-2-phonecall" | "nova-3" | "enhanced" | "base";
type Word = { word: string; punctuated_word?: string; start: number; end: number; confidence: number; speaker?: number };

type SttPreset = {
  model: SttModel;
  language: string;
  detectLanguage: boolean;
  keywords: string;
  diarize: boolean;
  smartFormat: boolean;
  punctuate: boolean;
  utterances: boolean;
  fillerWords: boolean;
  numerals: boolean;
  profanityFilter: boolean;
};

const PRESETS_KEY = "mutex_stt_presets_v1";
const WORDS_KEY = "mutex_transcript_words_v1"; // per-transcript persisted word arrays
type StoredTranscript = { id: string; voice: string; at: number; language?: string; model?: string; words: Word[]; transcript: string; versions?: Word[][]; cursor?: number };
type Hist = { versions: Word[][]; cursor: number };
const EMPTY_HIST: Hist = { versions: [], cursor: -1 };
/** Words that differ between two versions, for the "what changed" list. */
function diffWords(prev: Word[] | undefined, next: Word[] | undefined) {
  if (!prev || !next) return [];
  const out: Array<{ idx: number; from: string; to: string }> = [];
  for (let i = 0; i < Math.max(prev.length, next.length); i++) {
    const a = prev[i] ? (prev[i].punctuated_word ?? prev[i].word) : "";
    const b = next[i] ? (next[i].punctuated_word ?? next[i].word) : "";
    if (a !== b) out.push({ idx: i, from: a || "∅", to: b || "∅" });
  }
  return out;
}

function loadTranscripts(): StoredTranscript[] {
  try { return JSON.parse(localStorage.getItem(WORDS_KEY) || "[]"); } catch { return []; }
}
function saveTranscripts(list: StoredTranscript[]) {
  try { localStorage.setItem(WORDS_KEY, JSON.stringify(list.slice(0, 40))); } catch { /* quota */ }
}

const DEFAULT_PRESET: SttPreset = {
  model: "nova-2", language: "en", detectLanguage: false, keywords: "",
  diarize: true, smartFormat: true, punctuate: true, utterances: false,
  fillerWords: false, numerals: true, profanityFilter: false,
};

function loadPresets(): Record<string, SttPreset> {
  try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || "{}"); } catch { return {}; }
}
function savePresets(all: Record<string, SttPreset>) {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(all)); } catch { /* quota */ }
}

function confidenceClass(c: number): string {
  if (c >= 0.95) return "text-foreground";
  if (c >= 0.85) return "text-foreground/90 bg-cyan-glow/5";
  if (c >= 0.7)  return "text-amber-300 bg-amber-400/10 underline decoration-dotted decoration-amber-300/60";
  return "text-destructive bg-destructive/15 underline decoration-wavy decoration-destructive/70";
}

export function VoiceStudio({ activeVoiceName }: { activeVoiceName: string }) {
  const synth = useServerFn(synthesizeVoice);
  const fishSynth = useServerFn(synthesizeFish);
  const stt = useServerFn(transcribeAudio);

  const [text, setText] = useState("Welcome to Mutex. This is my cloned voice — crisp, expressive, real.");
  const [stability, setStability] = useState(0.45);
  const [similarity, setSimilarity] = useState(0.8);
  const [style, setStyle] = useState(0.55);
  const [speed, setSpeed] = useState(1);
  const [speakerBoost, setSpeakerBoost] = useState(true);
  const [accent, setAccent] = useState<string>("default");
  // Locking the seed keeps the delivery/tone identical on every play.
  const [lockTone, setLockTone] = useState(true);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000));

  const [modelId, setModelId] = useState<"eleven_multilingual_v2" | "eleven_turbo_v2_5">("eleven_multilingual_v2");
  // Engine choice: ElevenLabs or Fish Audio (s2-pro understands inline [excited] style tags).
  const [engine, setEngine] = useState<"eleven" | "fish">("eleven");
  const [fishModel, setFishModel] = useState<"s2-pro" | "s1">("s2-pro");
  const [fishRefId, setFishRefId] = useState("");
  // Emotion / feeling controls (Fish Audio)
  const [emotion, setEmotion] = useState("natural");
  const [intensity, setIntensity] = useState(1);
  const [humanize, setHumanize] = useState(true);
  const [streamOut, setStreamOut] = useState(false);
  const [streamReady, setStreamReady] = useState(false);
  // Follow the Live pipeline panel: if the stream bus goes away, stop claiming it.
  useEffect(() => {
    const sync = () => { setStreamReady(isStreamActive()); if (!isStreamActive()) setStreamOut(false); };
    sync();
    return onStreamChange(sync);
  }, []);


  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState<"idle" | "synthesizing" | "watermarking" | "playing">("idle");
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playLockRef = useRef(false);
  const renderCacheRef = useRef<{ key: string; src: string } | null>(null);


  // Per-voice STT preset — persisted per activeVoiceName
  const [presets, setPresets] = useState<Record<string, SttPreset>>({});
  useEffect(() => { setPresets(loadPresets()); }, []);
  const currentPreset: SttPreset = presets[activeVoiceName] ?? DEFAULT_PRESET;

  // STT state (derived from currentPreset on voice change)
  const [recording, setRecording] = useState(false);
  const [sttBusy, setSttBusy] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [selectedWordIdx, setSelectedWordIdx] = useState<number | null>(null);
  const [overallConfidence, setOverallConfidence] = useState<number | null>(null);
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [sttModel, setSttModel] = useState<SttModel>(DEFAULT_PRESET.model);
  const [sttLang, setSttLang] = useState<string>(DEFAULT_PRESET.language);
  const [detectLang, setDetectLang] = useState(false);
  const [diarize, setDiarize] = useState(true);
  const [smartFormat, setSmartFormat] = useState(true);
  const [punctuate, setPunctuate] = useState(true);
  const [utterances, setUtterances] = useState(false);
  const [fillerWords, setFillerWords] = useState(false);
  const [numerals, setNumerals] = useState(true);
  const [profanityFilter, setProfanityFilter] = useState(false);
  const [keywordsInput, setKeywordsInput] = useState("");
  const [presetSavedAt, setPresetSavedAt] = useState<number | null>(null);
  const [diag, setDiag] = useState<{ state: DiagState; mime?: string; attempts?: string[]; bytes?: number; lastError?: string }>({ state: "idle" });
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  // Persisted transcripts (word-level, editable, re-renders without re-transcribing)
  const [transcripts, setTranscripts] = useState<StoredTranscript[]>([]);
  const [activeTranscriptId, setActiveTranscriptId] = useState<string | null>(null);
  const [hist, setHist] = useState<Hist>(EMPTY_HIST);
  useEffect(() => { setTranscripts(loadTranscripts()); }, []);

  // Voice library picks broadcast an accent — adopt it here.
  useEffect(() => {
    const onPick = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (key && ACCENT_VOICES[key]) { setAccent(key); setActiveProfileId(null); }
    };
    window.addEventListener(ACCENT_EVENT, onPick);
    return () => window.removeEventListener(ACCENT_EVENT, onPick);
  }, []);


  // Consent + safety
  const [consent, setConsent] = useState(() => loadConsent());
  useEffect(() => {
    const iv = window.setInterval(() => setConsent(loadConsent()), 1500);
    return () => clearInterval(iv);
  }, []);


  // Load preset whenever voice changes
  useEffect(() => {
    const p = presets[activeVoiceName] ?? DEFAULT_PRESET;
    setSttModel(p.model); setSttLang(p.language); setDetectLang(p.detectLanguage);
    setKeywordsInput(p.keywords); setDiarize(p.diarize); setSmartFormat(p.smartFormat);
    setPunctuate(p.punctuate); setUtterances(p.utterances);
    setFillerWords(p.fillerWords); setNumerals(p.numerals); setProfanityFilter(p.profanityFilter);
    setPresetSavedAt(null);
  }, [activeVoiceName, presets]);

  const applyProfile = (p: VoiceProfile) => {
    setAccent(p.accent);
    setModelId(p.modelId === "eleven_turbo_v2" ? "eleven_turbo_v2_5" : p.modelId);
    setStability(p.stability); setSimilarity(p.similarity); setStyle(p.style);
    setSpeed(p.speed); setSpeakerBoost(p.speakerBoost); setActiveProfileId(p.id);
  };

  const savePresetForVoice = () => {
    const next = { ...loadPresets(), [activeVoiceName]: {
      model: sttModel, language: sttLang, detectLanguage: detectLang, keywords: keywordsInput,
      diarize, smartFormat, punctuate, utterances, fillerWords, numerals, profanityFilter,
    } };
    savePresets(next); setPresets(next); setPresetSavedAt(Date.now());
  };
  const resetPresetForVoice = () => {
    const next = { ...loadPresets() };
    delete next[activeVoiceName];
    savePresets(next); setPresets(next);
  };

  const accentsByRegion = useMemo(() => {
    const groups: Record<string, Array<[string, { id: string; label: string; region: string }]>> = {};
    for (const entry of Object.entries(ACCENT_VOICES)) {
      (groups[entry[1].region] ||= []).push(entry);
    }
    return groups;
  }, []);

  const lowConfidenceCount = useMemo(() => words.filter((w) => w.confidence < 0.85).length, [words]);
  const isDirtyVsPreset = useMemo(() => {
    const p = currentPreset;
    return p.model !== sttModel || p.language !== sttLang || p.detectLanguage !== detectLang
      || p.keywords !== keywordsInput || p.diarize !== diarize || p.smartFormat !== smartFormat
      || p.punctuate !== punctuate || p.utterances !== utterances || p.fillerWords !== fillerWords
      || p.numerals !== numerals || p.profanityFilter !== profanityFilter;
  }, [currentPreset, sttModel, sttLang, detectLang, keywordsInput, diarize, smartFormat, punctuate, utterances, fillerWords, numerals, profanityFilter]);

  const speak = async () => {
    // Guard against rapid double-clicks / Enter-key spam.
    if (playLockRef.current) return;
    playLockRef.current = true;
    setErr(null);
    if (!consent.granted) {
      setErr("Cloning consent required — grant it in the Consent & safety panel.");
      playLockRef.current = false;
      return;
    }
    setBusy(true);
    setPhase("synthesizing");
    setProgress(0);
    try {
      // When the tone is locked, identical settings + seed reuse the exact same
      // rendered audio, so the delivery cannot drift between plays.
      const shaped = shapeEmotion(emotion, intensity);
      const spoken = humanize ? humanizeText(text) : text;
      const cacheKey = lockTone
        ? JSON.stringify([engine, fishModel, fishRefId, spoken, activeVoiceName, accent, stability, similarity, style, speakerBoost, speed, modelId, seed, consent.watermark, emotion, intensity])
        : null;
      let src = cacheKey && renderCacheRef.current?.key === cacheKey ? renderCacheRef.current.src : null;

      if (src) {
        setPhase("playing");
      } else {
        const { audioBase64, mime } = engine === "fish"
          ? await fishSynth({ data: {
              text: spoken, model: fishModel, format: "mp3" as const,
              ...(shaped.tag ? { emotionTag: shaped.tag } : {}),
              temperature: shaped.temperature, topP: shaped.topP,
              speed: Number((shaped.speed * speed).toFixed(3)), volume: shaped.volume,
              ...(fishRefId.trim() ? { referenceId: fishRefId.trim() } : {}),
              ...(lockTone ? { seed } : {}),
            } })
          : await synth({ data: { text: spoken, voiceName: activeVoiceName, accent, stability, similarity, style, speakerBoost, speed, modelId, ...(lockTone ? { seed } : {}) } });

        src = `data:${mime};base64,${audioBase64}`;
        if (consent.watermark) {
          setPhase("watermarking");
          const bin = atob(audioBase64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const wm = await watermarkAudio(new Blob([arr], { type: mime }));
          src = URL.createObjectURL(wm);
        }
        if (cacheKey) {
          if (renderCacheRef.current?.src.startsWith("blob:") && renderCacheRef.current.src !== src) URL.revokeObjectURL(renderCacheRef.current.src);
          renderCacheRef.current = { key: cacheKey, src };
        }
        appendAudit({
          kind: "tts", voice: activeVoiceName, accent: accent !== "default" ? accent : undefined,
          modelId: engine === "fish" ? fishModel : modelId, chars: text.length, watermark: consent.watermark, hash: shortHash(text),
        });
      }

      // With live stream output on, the clone is routed into the virtual device
      // (OBS / Discord / WhatsApp) instead of just the local speakers.
      const a = (streamOut && isStreamActive() ? playThroughStream(src) : null) ?? new Audio(src);

      audioRef.current?.pause(); audioRef.current = a;
      a.ontimeupdate = () => { if (a.duration) setProgress(a.currentTime / a.duration); };
      a.onended = () => { setPlaying(false); setPhase("idle"); setProgress(1); };
      a.onerror = () => { setPlaying(false); setPhase("idle"); setErr("Playback failed"); };
      setPhase("playing");
      await a.play();
      setPlaying(true);
    } catch (e) {
      setErr(friendlyVoiceError(e, "TTS failed"));
      setPhase("idle");
    }
    finally { setBusy(false); playLockRef.current = false; }
  };
  const stop = () => { audioRef.current?.pause(); setPlaying(false); setPhase("idle"); setProgress(0); };


  const persistCurrent = (nextWords: Word[], nextTranscript: string, id: string, lang?: string, model?: string, history?: Hist) => {
    const list = loadTranscripts();
    const existing = list.findIndex((t) => t.id === id);
    const record: StoredTranscript = {
      id, voice: activeVoiceName, at: Date.now(), language: lang, model,
      words: nextWords, transcript: nextTranscript,
      versions: history?.versions, cursor: history?.cursor,
    };
    if (existing >= 0) list[existing] = record; else list.unshift(record);
    saveTranscripts(list); setTranscripts(list);
  };


  const startRec = async () => {
    setErr(null); setTranscript(null); setWords([]); setSelectedWordIdx(null); setDetectedLang(null); setOverallConfidence(null); setActiveTranscriptId(null);
    setDiag({ state: "requesting-mic" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const { rec, mime, attempts } = createRecorder(stream);
      setDiag({ state: "recording", mime, attempts });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onerror = (ev) => {
        const message = (ev as unknown as { error?: { message?: string } }).error?.message || "MediaRecorder error";
        setDiag((d) => ({ ...d, state: "error", lastError: message })); setErr(message);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        setDiag((d) => ({ ...d, state: "encoding", bytes: blob.size }));
        const buf = await blob.arrayBuffer();
        const b64 = bufToB64(buf);
        setSttBusy(true); setDiag((d) => ({ ...d, state: "uploading" }));
        try {
          const keywords = keywordsInput.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 20);
          const out = await stt({ data: {
            audioBase64: b64, mime, model: sttModel, language: sttLang, detectLanguage: detectLang,
            diarize, smartFormat, punctuate, utterances, fillerWords, numerals, profanityFilter,
            keywords: keywords.length ? keywords : undefined,
          } });
          const nextWords = (out.words as Word[]) ?? [];
          const nextTranscript = out.transcript || "(no speech detected)";
          setTranscript(nextTranscript);
          setWords(nextWords);
          setOverallConfidence(typeof out.confidence === "number" ? out.confidence : null);
          setDetectedLang(out.detectedLanguage ?? null);
          setDiag((d) => ({ ...d, state: "done" }));
          const id = crypto.randomUUID();
          setActiveTranscriptId(id);
          const h0: Hist = { versions: [nextWords], cursor: 0 };
          setHist(h0);
          persistCurrent(nextWords, nextTranscript, id, out.detectedLanguage ?? sttLang, sttModel, h0);

          appendAudit({ kind: "record", voice: activeVoiceName, modelId: sttModel, chars: nextTranscript.length, hash: shortHash(nextTranscript) });
        } catch (e) {
          const msg = friendlyVoiceError(e, "Transcription failed");
          setErr(msg); setDiag((d) => ({ ...d, state: "error", lastError: msg }));
        } finally { setSttBusy(false); }
      };
      rec.start(); recRef.current = rec; setRecording(true);
    } catch (e) {
      const msg = friendlyVoiceError(e, "Mic access denied");
      setErr(msg); setDiag({ state: "error", lastError: msg });
    }
  };
  const stopRec = () => { recRef.current?.stop(); recRef.current = null; setRecording(false); };

  const commit = (updated: Word[], pushVersion: boolean, nextHist?: Hist) => {
    const joined = updated.map((w) => w.punctuated_word ?? w.word).join(" ");
    setWords(updated); setTranscript(joined);
    const h = nextHist ?? (pushVersion
      ? { versions: [...hist.versions.slice(0, hist.cursor + 1), updated].slice(-30), cursor: Math.min(hist.cursor + 1, 29) }
      : hist);
    setHist(h);
    if (activeTranscriptId) persistCurrent(updated, joined, activeTranscriptId, sttLang, sttModel, h);
  };

  const editWord = (idx: number, next: string) => {
    const updated = words.map((w, i) => i === idx ? { ...w, punctuated_word: next, word: next, confidence: 1 } : w);
    commit(updated, true);
  };

  const undo = () => {
    if (hist.cursor <= 0) return;
    const c = hist.cursor - 1;
    commit(hist.versions[c], false, { ...hist, cursor: c });
  };
  const redo = () => {
    if (hist.cursor >= hist.versions.length - 1) return;
    const c = hist.cursor + 1;
    commit(hist.versions[c], false, { ...hist, cursor: c });
  };
  /** Restore an earlier version as a new head, so the restore itself is undoable. */
  const restoreVersion = (index: number) => {
    const v = hist.versions[index];
    if (!v || index === hist.cursor) return;
    commit(v, true);
  };

  const changesInCurrent = useMemo(

    () => diffWords(hist.versions[hist.cursor - 1], hist.versions[hist.cursor]),
    [hist],
  );

  const loadStored = (t: StoredTranscript) => {
    setActiveTranscriptId(t.id);
    setWords(t.words); setTranscript(t.transcript);
    setDetectedLang(t.language ?? null);
    setOverallConfidence(null); setSelectedWordIdx(null);
    setHist(t.versions?.length ? { versions: t.versions, cursor: t.cursor ?? t.versions.length - 1 } : { versions: [t.words], cursor: 0 });
  };

  const deleteStored = (id: string) => {
    const list = loadTranscripts().filter((t) => t.id !== id);
    saveTranscripts(list); setTranscripts(list);
    if (activeTranscriptId === id) { setActiveTranscriptId(null); setWords([]); setTranscript(null); }
  };

  const exportAs = (fmt: "srt" | "vtt" | "json") => {
    if (words.length === 0) return;
    const base = `${activeVoiceName}-transcript-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    if (fmt === "srt")  downloadText(`${base}.srt`, toSRT(words), "application/x-subrip");
    if (fmt === "vtt")  downloadText(`${base}.vtt`, toVTT(words), "text/vtt");
    if (fmt === "json") downloadText(`${base}.json`, toJSON(words, { voice: activeVoiceName, model: sttModel, language: detectedLang ?? sttLang, exportedAt: Date.now() }), "application/json");
  };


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
            <button key={p.id} onClick={() => applyProfile(p)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 transition ${activeProfileId === p.id ? "bg-gradient-to-r from-primary to-accent text-background ring-transparent" : "bg-white/[0.04] text-foreground ring-white/10 hover:bg-white/[0.08]"}`}
              title={`${ACCENT_VOICES[p.accent]?.label ?? p.accent} · ${p.modelId}`}>
              <span>{p.emoji}</span> {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* TTS */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><Wand2 className="h-3.5 w-3.5" /> Synthesize</div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
            className="w-full rounded-lg bg-background/40 px-3 py-2 text-sm outline-none ring-1 ring-white/5 focus:ring-cyan-glow resize-none"
            placeholder="Type something for the cloned voice to say…" />
          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <label className="block">
              <div className="mb-1">Accent / character</div>
              <select value={accent} onChange={(e) => { setAccent(e.target.value); setActiveProfileId(null); }} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                {Object.entries(accentsByRegion).map(([region, list]) => (
                  <optgroup key={region} label={region} className="bg-background">
                    {list.map(([k, v]) => (<option key={k} value={k} className="bg-background">{v.label}</option>))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="block">
              <div className="mb-1">Engine</div>
              <select value={engine} onChange={(e) => { setEngine(e.target.value as typeof engine); setActiveProfileId(null); }} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                <option value="eleven" className="bg-background">ElevenLabs · accents & knobs</option>
                <option value="fish" className="bg-background">Fish Audio · emotion tags</option>
              </select>
            </label>
            {engine === "fish" ? (
              <>
                <label className="block">
                  <div className="mb-1">Fish model</div>
                  <select value={fishModel} onChange={(e) => setFishModel(e.target.value as typeof fishModel)} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                    <option value="s2-pro" className="bg-background">s2-pro · most expressive</option>
                    <option value="s1" className="bg-background">s1 · faster</option>
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <div className="mb-1">Fish voice reference id (optional)</div>
                  <input value={fishRefId} onChange={(e) => setFishRefId(e.target.value)} placeholder="e.g. 7f92f8afb8ec43bf81429cc1c9199cb1" className="w-full rounded-lg bg-background/60 px-2 py-1.5 font-mono text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow" />
                  <div className="mt-1 text-[10px] normal-case text-muted-foreground">Add tags inline: [excited] [laughing] [whispering] [sad] [shouting].</div>
                </label>
                <FishClone activeId={fishRefId} onCloned={(id) => setFishRefId(id)} />
                <div className="sm:col-span-3">
                  <div className="mb-1.5">Feeling</div>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOTION_PRESETS.map((p) => (
                      <button key={p.id} type="button" onClick={() => setEmotion(p.id)} title={p.hint}
                        className={`rounded-full px-2.5 py-1 text-[11px] normal-case transition ${emotion === p.id ? "bg-gradient-to-r from-primary to-accent text-background font-semibold" : "bg-white/[0.06] text-muted-foreground hover:bg-white/[0.12]"}`}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] normal-case text-muted-foreground">
                    <label className="flex min-w-[190px] flex-1 items-center gap-2">
                      <span className="uppercase tracking-widest">Intensity</span>
                      <input type="range" min={0} max={1.5} step={0.05} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="flex-1 accent-cyan-glow" />
                      <span className="w-8 tabular-nums text-foreground">{Math.round(intensity * 100)}%</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={humanize} onChange={(e) => setHumanize(e.target.checked)} className="accent-cyan-glow" /> Humanize phrasing
                    </label>
                    <label className={`flex items-center gap-1.5 ${streamReady ? "" : "opacity-50"}`} title={streamReady ? "Play into your OBS virtual device" : "Enable live stream output in the Live pipeline panel"}>
                      <input type="checkbox" disabled={!streamReady} checked={streamOut} onChange={(e) => setStreamOut(e.target.checked)} className="accent-cyan-glow" /> Send to live stream
                    </label>
                  </div>
                  <div className="mt-1 text-[10px] normal-case text-muted-foreground">
                    {getEmotion(emotion).hint} · inline tags still work: [excited] [laughing] [whispering].
                    {streamOut && streamReady ? ` Routing to device ${streamDeviceId().slice(0, 6)}…` : ""}
                  </div>
                </div>
              </>

            ) : (
            <label className="block">
              <div className="mb-1">Model</div>
              <select value={modelId} onChange={(e) => { setModelId(e.target.value as typeof modelId); setActiveProfileId(null); }} className="w-full rounded-lg bg-background/60 px-2 py-1.5 text-xs normal-case text-foreground ring-1 ring-white/10 focus:ring-cyan-glow">
                <option value="eleven_multilingual_v2" className="bg-background">Multilingual v2 · most human</option>
                <option value="eleven_turbo_v2_5" className="bg-background">Turbo v2.5 · low latency</option>
              </select>
            </label>
            )}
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
          {/* Tone lock — same seed ⇒ same delivery on every play */}
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2 text-[11px]">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
              <input type="checkbox" checked={lockTone} onChange={(e) => setLockTone(e.target.checked)} className="accent-cyan-glow" />
              <KeyRound className="h-3 w-3" /> Lock tone (fixed seed)
            </label>
            <input type="number" min={0} value={seed} disabled={!lockTone}
                   onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                   className="w-24 rounded bg-background/60 px-2 py-0.5 font-mono text-[10px] text-foreground ring-1 ring-white/10 focus:ring-cyan-glow disabled:opacity-40" />
            <button onClick={() => setSeed(Math.floor(Math.random() * 1_000_000))} disabled={!lockTone}
                    className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] hover:bg-white/20 disabled:opacity-40">new seed</button>
            <span className="w-full text-[10px] text-muted-foreground">
              {lockTone
                ? "Delivery stays identical across plays — the render is reused until you change the seed, text or knobs."
                : "Unlocked: the model re-samples each play, so tone varies."}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {playing ? (
              <button onClick={stop} className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-background"><Square className="h-3.5 w-3.5" /> Stop</button>
            ) : (
              <button onClick={speak} disabled={busy || !text.trim() || !consent.granted}
                aria-busy={busy}
                title={!consent.granted ? "Grant cloning consent to enable" : busy ? "Already working — one render at a time" : undefined}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-background disabled:cursor-not-allowed disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : consent.granted ? <Play className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {busy
                  ? phase === "watermarking" ? "Watermarking…" : "Synthesizing…"
                  : `Speak as ${accent !== "default" ? ACCENT_VOICES[accent].label : activeVoiceName}`}
              </button>
            )}
            <span className="text-[10px] text-muted-foreground">MP3 · 128kbps{consent.watermark ? " · watermarked" : ""}</span>
            {lockTone && renderCacheRef.current && !busy && (
              <span className="rounded-full bg-cyan-glow/10 px-2 py-0.5 font-mono text-[9.5px] text-cyan-glow">tone cached · seed {seed}</span>
            )}
          </div>

          {/* Loading / playback progress */}
          {(busy || playing) && (
            <div className="mt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className={`h-full rounded-full ${busy ? "w-1/3 animate-pulse bg-gradient-to-r from-primary to-accent" : "bg-gradient-to-r from-cyan-glow to-primary"}`}
                  style={busy ? undefined : { width: `${Math.round(progress * 100)}%`, transition: "width 120ms linear" }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between font-mono text-[9.5px] text-muted-foreground">
                <span>{busy ? (phase === "watermarking" ? "applying watermark" : "rendering audio") : "playing"}</span>
                <span>{busy ? "…" : `${Math.round(progress * 100)}%`}</span>
              </div>
            </div>
          )}

          {!consent.granted && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[10.5px] text-amber-300 ring-1 ring-amber-400/30">
              <ShieldAlert className="h-3 w-3" /> Cloning is locked. Grant consent in the Consent &amp; safety panel above.
            </div>
          )}
        </div>


        {/* STT */}
        <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/5">
          <div className="mb-2 flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"><FileText className="h-3.5 w-3.5" /> Transcribe</div>
            <div className="flex items-center gap-1">
              <button onClick={savePresetForVoice}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ring-1 ${isDirtyVsPreset ? "bg-cyan-glow/15 text-cyan-glow ring-cyan-glow/30 hover:bg-cyan-glow/25" : "bg-white/[0.04] text-muted-foreground ring-white/10"}`}
                title={`Save current Deepgram settings as ${activeVoiceName}'s preset`}>
                <Save className="h-3 w-3" /> Save preset
              </button>
              {presets[activeVoiceName] && (
                <button onClick={resetPresetForVoice} className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-muted-foreground ring-1 ring-white/10 hover:bg-white/[0.08]" title="Reset preset">
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <div className="mb-2 text-[10px] text-muted-foreground">
            Preset · <span className="text-foreground">{activeVoiceName}</span>
            {presets[activeVoiceName] ? <span className="ml-1 text-cyan-glow">saved</span> : <span className="ml-1 opacity-60">(defaults)</span>}
            {presetSavedAt && <span className="ml-1 text-cyan-glow">✓ updated</span>}
          </div>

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
                {STT_LANGUAGES.map((l) => (<option key={l.code} value={l.code} className="bg-background">{l.label}</option>))}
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
            {overallConfidence !== null && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${overallConfidence >= 0.9 ? "bg-cyan-glow/10 text-cyan-glow" : overallConfidence >= 0.75 ? "bg-amber-400/15 text-amber-300" : "bg-destructive/20 text-destructive"}`}>
                conf: {(overallConfidence * 100).toFixed(0)}%
              </span>
            )}
            {lowConfidenceCount > 0 && (
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                {lowConfidenceCount} low-conf word{lowConfidenceCount === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {/* Transcript with per-word confidence overlays */}
          <div className="mt-3 min-h-[88px] rounded-lg bg-background/40 px-3 py-2 text-sm ring-1 ring-white/5">
            {words.length > 0 ? (
              <div className="flex flex-wrap gap-x-1 gap-y-1 leading-relaxed">
                {words.map((w, i) => {
                  const label = w.punctuated_word || w.word;
                  const isSel = selectedWordIdx === i;
                  return (
                    <span key={i} className="inline-block">
                      <button
                        onClick={() => setSelectedWordIdx(isSel ? null : i)}
                        title={`t=${w.start.toFixed(2)}s–${w.end.toFixed(2)}s · conf ${(w.confidence * 100).toFixed(0)}%${w.speaker !== undefined ? ` · spk ${w.speaker}` : ""}`}
                        className={`rounded px-0.5 transition ${confidenceClass(w.confidence)} ${isSel ? "ring-1 ring-cyan-glow" : ""}`}>
                        {label}
                      </button>
                      {isSel && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded bg-background/80 px-1 py-0.5 text-[10px] ring-1 ring-cyan-glow/40">
                          <input
                            defaultValue={label}
                            onKeyDown={(e) => { if (e.key === "Enter") { editWord(i, (e.target as HTMLInputElement).value); setSelectedWordIdx(null); } }}
                            className="w-20 bg-transparent text-[11px] outline-none"
                            autoFocus
                          />
                          <span className="text-muted-foreground">↵</span>
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            ) : transcript ? (
              <p className="whitespace-pre-wrap">{transcript}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Transcripts appear here with per-word confidence overlays. Low-confidence words are highlighted so you can tap to correct them inline.</p>
            )}
          </div>

          {/* Legend */}
          {words.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded bg-foreground/60" /> ≥95%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded bg-cyan-glow/40" /> 85–95%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded bg-amber-400/60" /> 70–85%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded bg-destructive/70" /> &lt;70%</span>
              <span className="ml-auto">Tap a word to correct</span>
            </div>
          )}

          {/* Export toolbar — one-click SRT/VTT/JSON */}
          {words.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Export</span>
              <button onClick={() => exportAs("srt")}  className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-foreground ring-1 ring-white/10 hover:bg-white/[0.1]"><Download className="h-3 w-3" /> .srt</button>
              <button onClick={() => exportAs("vtt")}  className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-foreground ring-1 ring-white/10 hover:bg-white/[0.1]"><Download className="h-3 w-3" /> .vtt</button>
              <button onClick={() => exportAs("json")} className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-foreground ring-1 ring-white/10 hover:bg-white/[0.1]"><Download className="h-3 w-3" /> .json</button>
              {activeTranscriptId && <span className="ml-1 rounded-full bg-cyan-glow/10 px-2 py-0.5 font-mono text-[9px] text-cyan-glow">edits auto-saved</span>}
            </div>
          )}

          {/* Version history for inline word corrections — undo / redo / what changed */}
          {hist.versions.length > 0 && (
            <div className="mt-3 rounded-lg bg-background/40 p-2 ring-1 ring-white/5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><History className="h-3 w-3" /> Edit history</span>
                <span className="flex items-center gap-1 normal-case">
                  <button onClick={undo} disabled={hist.cursor <= 0}
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12] disabled:opacity-40"><Undo2 className="h-3 w-3" /> undo</button>
                  <button onClick={redo} disabled={hist.cursor >= hist.versions.length - 1}
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-foreground hover:bg-white/[0.12] disabled:opacity-40"><Redo2 className="h-3 w-3" /> redo</button>
                  <span className="ml-1 font-mono">v{hist.cursor + 1}/{hist.versions.length}</span>
                </span>
              </div>
              <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto font-mono text-[10px]">
                {changesInCurrent.length === 0 && <li className="text-muted-foreground">Original transcription — no corrections in this version.</li>}
                {changesInCurrent.map((c) => (
                  <li key={c.idx} className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">#{c.idx + 1}</span>
                    <span className="text-destructive line-through">{c.from}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="text-cyan-glow">{c.to}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-1 flex flex-wrap gap-1">
                {hist.versions.map((v, i) => (
                  <button key={i} onClick={() => commit(v, false, { ...hist, cursor: i })}
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${i === hist.cursor ? "bg-cyan-glow/15 text-cyan-glow" : "bg-white/[0.05] text-muted-foreground hover:bg-white/[0.1]"}`}>
                    v{i + 1}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Side-by-side version diff + one-click restore */}
          {hist.versions.length > 1 && (
            <VersionCompare
              versions={hist.versions}
              cursor={hist.cursor}
              onRestore={restoreVersion}
              onUndoRestore={undo}
              onRedoRestore={redo}
              canUndo={hist.cursor > 0}
              canRedo={hist.cursor < hist.versions.length - 1}
            />
          )}




          {/* Saved transcripts — re-render instantly without re-transcribing */}
          {transcripts.length > 0 && (
            <div className="mt-3 rounded-lg bg-background/40 p-2 ring-1 ring-white/5">
              <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
                <span>Saved transcripts</span>
                <span className="font-mono normal-case">{transcripts.length}</span>
              </div>
              <ul className="max-h-32 space-y-0.5 overflow-y-auto">
                {transcripts.map((t) => (
                  <li key={t.id} className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-[10.5px] ${activeTranscriptId === t.id ? "bg-cyan-glow/10 text-cyan-glow" : "hover:bg-white/[0.04]"}`}>
                    <button onClick={() => loadStored(t)} className="min-w-0 flex-1 text-left">
                      <span className="font-mono text-[10px] text-muted-foreground">{new Date(t.at).toLocaleTimeString()}</span>{" "}
                      <span className="truncate">{t.voice} · {t.words.length}w · {(t.transcript || "").slice(0, 60)}</span>
                    </button>
                    <button onClick={() => deleteStored(t.id)} className="text-[10px] text-muted-foreground hover:text-destructive">×</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
