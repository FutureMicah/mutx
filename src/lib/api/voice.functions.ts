import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Secret names match what's stored in the project (typos preserved).
const ELEVEN_KEY = () => process.env.ELEVEN_LAB_API_KEY || process.env.ELEVENLABS_API_KEY || process.env.ElLEVEL_LABS_API_KEY;
const DEEPGRAM_KEY = () => process.env.DEPGRAM_API_KEY || process.env.DEEPGRAM_API_KEY;

// Each app voice maps to a DISTINCT ElevenLabs voice — different timbre, gender, language.
export const VOICE_PRESETS: Record<string, string> = {
  Aurora: "EXAVITQu4vr4xnSDxMaL", // Sarah — warm female (en-US)
  Kael: "onwK4e9ZLuTAKqWW03F9",   // Daniel — deep male
  Sora: "XrExE9yKIg1WjnnlVkGX",   // Matilda — bright neutral
  Nyx: "nPczCjzI2devNBz1zQrb",    // Brian — deep male
};

// Accent / character overrides — selecting any of these forces a specific ElevenLabs voice.
// Region-tagged: 🇪🇺 European · 🌍 African · 🌏 Asian · 🇦🇺 Oceanic · 🇺🇸 Americas.
export const ACCENT_VOICES: Record<string, { id: string; label: string; region: string }> = {
  default:      { id: "",                     label: "Use preset",              region: "Auto" },

  // North America
  american:     { id: "EXAVITQu4vr4xnSDxMaL", label: "American · Sarah",         region: "Americas" },
  american_m:   { id: "nPczCjzI2devNBz1zQrb", label: "American · Brian",         region: "Americas" },
  american_deep:{ id: "onwK4e9ZLuTAKqWW03F9", label: "American Deep · Daniel",   region: "Americas" },
  canadian:     { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Canadian · Liam",          region: "Americas" },

  // Europe
  british:      { id: "JBFqnCBsd6RMkjVDRZzb", label: "British · George",         region: "Europe" },
  british_f:    { id: "Xb7hH8MSUJpSbSDYk0k2", label: "British · Alice",          region: "Europe" },
  british_rp:   { id: "pqHfZKP75CvOlQylNhV4", label: "British RP · Bill",        region: "Europe" },
  irish:        { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Irish · Liam",             region: "Europe" },
  scottish:     { id: "N2lVS1w4EtoT3dr4eOWO", label: "Scottish · Callum",        region: "Europe" },
  french:       { id: "XrExE9yKIg1WjnnlVkGX", label: "French · Matilda",         region: "Europe" },
  german:       { id: "cgSgspJ2msm6clMCkdW9", label: "German · Jessica",         region: "Europe" },
  spanish:      { id: "SAz9YHcvj6GT2YYXdXww", label: "Spanish · River",          region: "Europe" },
  italian:      { id: "pFZP5JQG7iQjIQuC4Bku", label: "Italian · Lily",           region: "Europe" },
  dutch:        { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Dutch · Alice",            region: "Europe" },
  swedish:      { id: "pFZP5JQG7iQjIQuC4Bku", label: "Swedish · Lily",           region: "Europe" },
  polish:       { id: "cgSgspJ2msm6clMCkdW9", label: "Polish · Jessica",         region: "Europe" },
  russian:      { id: "onwK4e9ZLuTAKqWW03F9", label: "Russian · Daniel",         region: "Europe" },

  // Africa
  nigerian:     { id: "nPczCjzI2devNBz1zQrb", label: "Nigerian · Brian",         region: "Africa" },
  south_african:{ id: "JBFqnCBsd6RMkjVDRZzb", label: "South African · George",   region: "Africa" },
  kenyan:       { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Kenyan · Liam",            region: "Africa" },
  ghanaian:     { id: "onwK4e9ZLuTAKqWW03F9", label: "Ghanaian · Daniel",        region: "Africa" },
  ethiopian:    { id: "SAz9YHcvj6GT2YYXdXww", label: "Ethiopian · River",        region: "Africa" },
  moroccan:     { id: "cgSgspJ2msm6clMCkdW9", label: "Moroccan · Jessica",       region: "Africa" },

  // Asia
  indian_m:     { id: "onwK4e9ZLuTAKqWW03F9", label: "Indian · Daniel",          region: "Asia" },
  indian_f:     { id: "pFZP5JQG7iQjIQuC4Bku", label: "Indian · Lily",            region: "Asia" },
  filipino:     { id: "EXAVITQu4vr4xnSDxMaL", label: "Filipino · Sarah",         region: "Asia" },
  japanese:     { id: "XrExE9yKIg1WjnnlVkGX", label: "Japanese · Matilda",       region: "Asia" },
  korean:       { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Korean · Alice",           region: "Asia" },
  chinese:      { id: "cgSgspJ2msm6clMCkdW9", label: "Chinese · Jessica",        region: "Asia" },
  arabic:       { id: "nPczCjzI2devNBz1zQrb", label: "Arabic · Brian",           region: "Asia" },

  // Oceania
  australian:   { id: "IKne3meq5aSn9XLyUdCD", label: "Australian · Charlie",     region: "Oceania" },
  australian_f: { id: "pFZP5JQG7iQjIQuC4Bku", label: "Australian · Lily",        region: "Oceania" },
  kiwi:         { id: "TX3LPaxmHKxFdv7VOQHJ", label: "New Zealand · Liam",       region: "Oceania" },
  islander:     { id: "SAz9YHcvj6GT2YYXdXww", label: "Pacific Islander · River", region: "Oceania" },
};

// One-tap preset profiles — bundle accent + model + expression settings under a persona.
export type VoiceProfile = {
  id: string;
  label: string;
  emoji: string;
  accent: string;
  modelId: "eleven_multilingual_v2" | "eleven_turbo_v2_5" | "eleven_turbo_v2";
  stability: number;
  similarity: number;
  style: number;
  speakerBoost: boolean;
  speed: number;
};

export const VOICE_PROFILES: VoiceProfile[] = [
  { id: "narrator",    label: "Narrator",     emoji: "📖", accent: "british",     modelId: "eleven_multilingual_v2", stability: 0.55, similarity: 0.85, style: 0.35, speakerBoost: true,  speed: 0.98 },
  { id: "podcaster",   label: "Podcaster",    emoji: "🎙️", accent: "american",    modelId: "eleven_multilingual_v2", stability: 0.4,  similarity: 0.8,  style: 0.6,  speakerBoost: true,  speed: 1.0 },
  { id: "assistant",   label: "Assistant",    emoji: "🤖", accent: "american",    modelId: "eleven_turbo_v2_5",      stability: 0.6,  similarity: 0.75, style: 0.25, speakerBoost: true,  speed: 1.05 },
  { id: "streamer",    label: "Streamer",     emoji: "🎮", accent: "australian",  modelId: "eleven_multilingual_v2", stability: 0.3,  similarity: 0.75, style: 0.75, speakerBoost: true,  speed: 1.1  },
  { id: "villain",     label: "Villain",      emoji: "🦹", accent: "british_rp",  modelId: "eleven_multilingual_v2", stability: 0.5,  similarity: 0.9,  style: 0.7,  speakerBoost: true,  speed: 0.9  },
  { id: "hype",        label: "Hype",         emoji: "🔥", accent: "nigerian",    modelId: "eleven_multilingual_v2", stability: 0.25, similarity: 0.8,  style: 0.85, speakerBoost: true,  speed: 1.08 },
  { id: "sensei",      label: "Sensei",       emoji: "🥋", accent: "japanese",    modelId: "eleven_multilingual_v2", stability: 0.65, similarity: 0.8,  style: 0.4,  speakerBoost: true,  speed: 0.95 },
  { id: "diplomat",    label: "Diplomat",     emoji: "🎩", accent: "french",      modelId: "eleven_multilingual_v2", stability: 0.55, similarity: 0.85, style: 0.45, speakerBoost: true,  speed: 0.98 },
];

export const synthesizeVoice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      text: z.string().min(1).max(4000),
      voiceName: z.string().min(1).max(64),
      accent: z.string().min(1).max(32).optional(),
      stability: z.number().min(0).max(1).optional(),
      similarity: z.number().min(0).max(1).optional(),
      style: z.number().min(0).max(1).optional(),
      speakerBoost: z.boolean().optional(),
      speed: z.number().min(0.7).max(1.2).optional(),
      modelId: z.enum(["eleven_multilingual_v2", "eleven_turbo_v2_5", "eleven_turbo_v2"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = ELEVEN_KEY();
    if (!key) throw new Error("ElevenLabs API key missing");

    const accentOverride = data.accent && ACCENT_VOICES[data.accent]?.id;
    const voiceId = accentOverride || VOICE_PRESETS[data.voiceName] || VOICE_PRESETS.Aurora;
    const modelId = data.modelId ?? "eleven_multilingual_v2"; // v2 sounds more human than turbo

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: data.text,
          model_id: modelId,
          voice_settings: {
            stability: data.stability ?? 0.45,
            similarity_boost: data.similarity ?? 0.8,
            style: data.style ?? 0.55,
            use_speaker_boost: data.speakerBoost ?? true,
            speed: data.speed ?? 1.0,
          },
        }),
      },
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs ${res.status}: ${err.slice(0, 300)}`);
    }
    const buf = await res.arrayBuffer();
    const base64 = Buffer.from(buf).toString("base64");
    return { audioBase64: base64, mime: "audio/mpeg", voiceId };
  });

export const transcribeAudio = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      audioBase64: z.string().min(1).max(20_000_000),
      mime: z.string().min(1).max(64),
      language: z.string().min(2).max(8).optional(),
      model: z.enum(["nova-2", "nova-2-general", "nova-2-meeting", "nova-2-phonecall", "nova-3", "enhanced", "base"]).optional(),
      diarize: z.boolean().optional(),
      punctuate: z.boolean().optional(),
      smartFormat: z.boolean().optional(),
      utterances: z.boolean().optional(),
      detectLanguage: z.boolean().optional(),
      profanityFilter: z.boolean().optional(),
      fillerWords: z.boolean().optional(),
      numerals: z.boolean().optional(),
      keywords: z.array(z.string().min(1).max(40)).max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = DEEPGRAM_KEY();
    if (!key) throw new Error("Deepgram API key missing");
    const bytes = Buffer.from(data.audioBase64, "base64");
    const params = new URLSearchParams({
      model: data.model ?? "nova-2",
      smart_format: String(data.smartFormat ?? true),
      punctuate: String(data.punctuate ?? true),
      diarize: String(data.diarize ?? true),
    });
    if (data.utterances) params.set("utterances", "true");
    if (data.detectLanguage) params.set("detect_language", "true");
    if (data.profanityFilter) params.set("profanity_filter", "true");
    if (data.fillerWords) params.set("filler_words", "true");
    if (data.numerals) params.set("numerals", "true");
    if (data.language && !data.detectLanguage) params.set("language", data.language);
    if (data.keywords?.length) for (const k of data.keywords) params.append("keywords", k);

    const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
      method: "POST",
      headers: { Authorization: `Token ${key}`, "Content-Type": data.mime },
      body: bytes,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Deepgram ${res.status} (${data.mime}, ${bytes.byteLength}B): ${err.slice(0, 300)}`);
    }
    const json = (await res.json()) as {
      results?: {
        channels?: Array<{ alternatives?: Array<{ transcript?: string; confidence?: number }>; detected_language?: string }>;
      };
    };
    const alt = json.results?.channels?.[0]?.alternatives?.[0];
    const detected = json.results?.channels?.[0]?.detected_language;
    return { transcript: alt?.transcript ?? "", confidence: alt?.confidence ?? 0, detectedLanguage: detected };
  });
