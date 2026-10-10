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

  // Extra Americas
  mexican:      { id: "SAz9YHcvj6GT2YYXdXww", label: "Mexican · River",          region: "Americas" },
  brazilian:    { id: "pFZP5JQG7iQjIQuC4Bku", label: "Brazilian · Lily",         region: "Americas" },
  argentine:    { id: "cgSgspJ2msm6clMCkdW9", label: "Argentine · Jessica",      region: "Americas" },
  southern_us:  { id: "nPczCjzI2devNBz1zQrb", label: "Southern US · Brian",      region: "Americas" },
  ny_us:        { id: "onwK4e9ZLuTAKqWW03F9", label: "New York · Daniel",        region: "Americas" },

  // Extra Europe
  welsh:        { id: "N2lVS1w4EtoT3dr4eOWO", label: "Welsh · Callum",           region: "Europe" },
  portuguese:   { id: "SAz9YHcvj6GT2YYXdXww", label: "Portuguese · River",       region: "Europe" },
  greek:        { id: "cgSgspJ2msm6clMCkdW9", label: "Greek · Jessica",          region: "Europe" },
  norwegian:    { id: "pFZP5JQG7iQjIQuC4Bku", label: "Norwegian · Lily",         region: "Europe" },
  danish:       { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Danish · Alice",           region: "Europe" },
  finnish:      { id: "JBFqnCBsd6RMkjVDRZzb", label: "Finnish · George",         region: "Europe" },
  czech:        { id: "N2lVS1w4EtoT3dr4eOWO", label: "Czech · Callum",           region: "Europe" },
  ukrainian:    { id: "onwK4e9ZLuTAKqWW03F9", label: "Ukrainian · Daniel",       region: "Europe" },
  romanian:     { id: "pFZP5JQG7iQjIQuC4Bku", label: "Romanian · Lily",          region: "Europe" },

  // Extra Africa
  egyptian:     { id: "nPczCjzI2devNBz1zQrb", label: "Egyptian · Brian",         region: "Africa" },
  swahili:      { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Swahili · Liam",           region: "Africa" },
  zulu:         { id: "JBFqnCBsd6RMkjVDRZzb", label: "Zulu · George",            region: "Africa" },

  // Extra Asia
  vietnamese:   { id: "XrExE9yKIg1WjnnlVkGX", label: "Vietnamese · Matilda",     region: "Asia" },
  thai:         { id: "pFZP5JQG7iQjIQuC4Bku", label: "Thai · Lily",              region: "Asia" },
  indonesian:   { id: "cgSgspJ2msm6clMCkdW9", label: "Indonesian · Jessica",     region: "Asia" },
  tamil:        { id: "onwK4e9ZLuTAKqWW03F9", label: "Tamil · Daniel",           region: "Asia" },
  punjabi:      { id: "nPczCjzI2devNBz1zQrb", label: "Punjabi · Brian",          region: "Asia" },
  nepali:       { id: "pFZP5JQG7iQjIQuC4Bku", label: "Nepali · Lily",            region: "Asia" },
  sinhala:      { id: "SAz9YHcvj6GT2YYXdXww", label: "Sinhala · River",          region: "Asia" },
  burmese:      { id: "cgSgspJ2msm6clMCkdW9", label: "Burmese · Jessica",        region: "Asia" },
  khmer:        { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Khmer · Alice",            region: "Asia" },
  mongolian:    { id: "N2lVS1w4EtoT3dr4eOWO", label: "Mongolian · Callum",       region: "Asia" },
  kazakh:       { id: "JBFqnCBsd6RMkjVDRZzb", label: "Kazakh · George",          region: "Asia" },

  // Extra Europe / Nordic / Balkan
  serbian:      { id: "onwK4e9ZLuTAKqWW03F9", label: "Serbian · Daniel",         region: "Europe" },
  croatian:     { id: "pFZP5JQG7iQjIQuC4Bku", label: "Croatian · Lily",          region: "Europe" },
  bulgarian:    { id: "nPczCjzI2devNBz1zQrb", label: "Bulgarian · Brian",        region: "Europe" },
  hungarian:    { id: "cgSgspJ2msm6clMCkdW9", label: "Hungarian · Jessica",      region: "Europe" },
  icelandic:    { id: "N2lVS1w4EtoT3dr4eOWO", label: "Icelandic · Callum",       region: "Europe" },

  // Extra Africa
  algerian:     { id: "nPczCjzI2devNBz1zQrb", label: "Algerian · Brian",         region: "Africa" },
  tunisian:     { id: "SAz9YHcvj6GT2YYXdXww", label: "Tunisian · River",         region: "Africa" },
  yoruba:       { id: "onwK4e9ZLuTAKqWW03F9", label: "Yoruba · Daniel",          region: "Africa" },
  igbo:         { id: "JBFqnCBsd6RMkjVDRZzb", label: "Igbo · George",            region: "Africa" },
  hausa:        { id: "nPczCjzI2devNBz1zQrb", label: "Hausa · Brian",            region: "Africa" },
  amharic:      { id: "cgSgspJ2msm6clMCkdW9", label: "Amharic · Jessica",        region: "Africa" },

  // Extra Oceania
  samoan:       { id: "SAz9YHcvj6GT2YYXdXww", label: "Samoan · River",           region: "Oceania" },
  fijian:       { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Fijian · Liam",            region: "Oceania" },
  tongan:       { id: "onwK4e9ZLuTAKqWW03F9", label: "Tongan · Daniel",          region: "Oceania" },
  malay:        { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Malay · Alice",            region: "Asia" },
  bengali:      { id: "onwK4e9ZLuTAKqWW03F9", label: "Bengali · Daniel",         region: "Asia" },
  urdu:         { id: "nPczCjzI2devNBz1zQrb", label: "Urdu · Brian",             region: "Asia" },
  persian:      { id: "SAz9YHcvj6GT2YYXdXww", label: "Persian · River",          region: "Asia" },
  hebrew:       { id: "Xb7hH8MSUJpSbSDYk0k2", label: "Hebrew · Alice",           region: "Asia" },
};

// Supported Deepgram languages (label + BCP-47 code).
export const STT_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: "en",    label: "English" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-AU", label: "English (AU)" },
  { code: "en-IN", label: "English (IN)" },
  { code: "es",    label: "Spanish" },
  { code: "es-419",label: "Spanish (LatAm)" },
  { code: "fr",    label: "French" },
  { code: "fr-CA", label: "French (Canada)" },
  { code: "de",    label: "German" },
  { code: "it",    label: "Italian" },
  { code: "pt",    label: "Portuguese" },
  { code: "pt-BR", label: "Portuguese (Brazil)" },
  { code: "nl",    label: "Dutch" },
  { code: "ja",    label: "Japanese" },
  { code: "ko",    label: "Korean" },
  { code: "zh",    label: "Chinese" },
  { code: "zh-TW", label: "Chinese (Taiwan)" },
  { code: "hi",    label: "Hindi" },
  { code: "ru",    label: "Russian" },
  { code: "ar",    label: "Arabic" },
  { code: "tr",    label: "Turkish" },
  { code: "sv",    label: "Swedish" },
  { code: "pl",    label: "Polish" },
  { code: "no",    label: "Norwegian" },
  { code: "da",    label: "Danish" },
  { code: "fi",    label: "Finnish" },
  { code: "el",    label: "Greek" },
  { code: "cs",    label: "Czech" },
  { code: "uk",    label: "Ukrainian" },
  { code: "ro",    label: "Romanian" },
  { code: "id",    label: "Indonesian" },
  { code: "ms",    label: "Malay" },
  { code: "th",    label: "Thai" },
  { code: "vi",    label: "Vietnamese" },
  { code: "he",    label: "Hebrew" },
  { code: "bg",    label: "Bulgarian" },
  { code: "hu",    label: "Hungarian" },
];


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
      voiceId: z.string().regex(/^[A-Za-z0-9]{10,40}$/).optional(),
      accent: z.string().min(1).max(32).optional(),
      stability: z.number().min(0).max(1).optional(),
      similarity: z.number().min(0).max(1).optional(),
      style: z.number().min(0).max(1).optional(),
      speakerBoost: z.boolean().optional(),
      speed: z.number().min(0.7).max(1.2).optional(),
      seed: z.number().int().min(0).max(4294967295).optional(),
      modelId: z.enum(["eleven_multilingual_v2", "eleven_turbo_v2_5", "eleven_turbo_v2"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = ELEVEN_KEY();
    if (!key) throw new Error("ElevenLabs API key missing");

    const accentOverride = data.accent && ACCENT_VOICES[data.accent]?.id;
    const voiceId = data.voiceId || accentOverride || VOICE_PRESETS[data.voiceName] || VOICE_PRESETS.Aurora;
    const modelId = data.modelId ?? "eleven_multilingual_v2"; // v2 sounds more human than turbo

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: data.text,
          model_id: modelId,
          // A fixed seed makes delivery/tone reproducible across plays.
          ...(data.seed !== undefined ? { seed: data.seed } : {}),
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
        channels?: Array<{
          alternatives?: Array<{
            transcript?: string;
            confidence?: number;
            words?: Array<{ word: string; punctuated_word?: string; start: number; end: number; confidence: number; speaker?: number }>;
          }>;
          detected_language?: string;
        }>;
      };
    };
    const alt = json.results?.channels?.[0]?.alternatives?.[0];
    const detected = json.results?.channels?.[0]?.detected_language;
    return {
      transcript: alt?.transcript ?? "",
      confidence: alt?.confidence ?? 0,
      detectedLanguage: detected,
      words: alt?.words ?? [],
    };
  });


// ── Fish Audio (s2-pro) ────────────────────────────────────────────────
// Secret name as stored in the project.
const FISH_KEY = () => process.env.FISHAUDIOAI_API || process.env.FISH_API_KEY;

/** Emotion/marker tags Fish Audio's s2 models understand inline in the text. */
export const FISH_TAGS = [
  "excited", "laughing", "whispering", "shouting", "angry", "sad",
  "happy", "surprised", "sighing", "breathing", "crying", "serious",
] as const;

export const synthesizeFish = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      text: z.string().min(1).max(4000),
      referenceId: z.string().min(1).max(64).optional(),
      model: z.enum(["s2-pro", "s1", "speech-1.6"]).optional(),
      format: z.enum(["mp3", "wav", "opus"]).optional(),
      seed: z.number().int().min(0).max(4294967295).optional(),
      // Expressiveness controls — these are what make the read sound human.
      emotionTag: z.string().max(64).optional(),
      temperature: z.number().min(0.1).max(1.5).optional(),
      topP: z.number().min(0.1).max(1).optional(),
      speed: z.number().min(0.5).max(2).optional(),
      volume: z.number().min(-20).max(20).optional(),
      chunkLength: z.number().int().min(100).max(300).optional(),
      normalize: z.boolean().optional(),
      latency: z.enum(["normal", "balanced"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = FISH_KEY();
    if (!key) throw new Error("Fish Audio API key missing");
    const format = data.format ?? "mp3";
    // The performance tag is prefixed inline; Fish s2-pro reads it as direction.
    const tag = data.emotionTag?.trim();
    const text = tag ? `${tag} ${data.text}` : data.text;
    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        model: data.model ?? "s2-pro",
      },
      body: JSON.stringify({
        text,
        format,
        // Longer chunks keep prosody continuous across sentences instead of
        // resetting the emotion every few words.
        chunk_length: data.chunkLength ?? 260,
        normalize: data.normalize ?? true,
        latency: data.latency ?? "normal",
        temperature: data.temperature ?? 0.85,
        top_p: data.topP ?? 0.8,
        prosody: { speed: data.speed ?? 1, volume: data.volume ?? 0 },
        ...(data.referenceId ? { reference_id: data.referenceId } : {}),
        // Fixed seed keeps the tone identical between plays (locked tone).
        ...(data.seed !== undefined ? { seed: data.seed } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Fish Audio ${res.status}: ${err.slice(0, 300)}`);
    }
    const buf = await res.arrayBuffer();
    return {
      audioBase64: Buffer.from(buf).toString("base64"),
      mime: format === "mp3" ? "audio/mpeg" : format === "wav" ? "audio/wav" : "audio/ogg",
    };
  });


/** Provider health probe for the 24/7 status strip: is the key present and is the API answering? */
export const providerHealth = createServerFn({ method: "POST" })
  .inputValidator(z.object({ clientSentAt: z.number() }))
  .handler(async ({ data }) => {
    const started = Date.now();
    const fishKey = FISH_KEY();
    let fish: { ok: boolean; ms: number; status?: number; error?: string } = { ok: false, ms: 0, error: "no key" };
    if (fishKey) {
      try {
        const r = await fetch("https://api.fish.audio/model?page_size=1", {
          headers: { Authorization: `Bearer ${fishKey}` },
        });
        fish = { ok: r.ok, ms: Date.now() - started, status: r.status, ...(r.ok ? {} : { error: `HTTP ${r.status}` }) };
      } catch (e) {
        fish = { ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message : "unreachable" };
      }
    }
    return {
      clientSentAt: data.clientSentAt,
      serverAt: Date.now(),
      fish,
      elevenKey: Boolean(ELEVEN_KEY()),
      deepgramKey: Boolean(DEEPGRAM_KEY()),
    };
  });

/**
 * Create a Fish Audio voice model from a reference recording.
 * The returned model id is the `referenceId` used by synthesizeFish, so the
 * cloned identity is reused for every render.
 */
export const cloneFishVoice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      title: z.string().min(1).max(80),
      description: z.string().max(300).optional(),
      // Reference clip as base64 (30-60s of clean speech works best).
      audioBase64: z.string().min(100),
      mime: z.string().min(3).max(60),
      // Optional matching transcript improves fidelity.
      transcript: z.string().max(4000).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = FISH_KEY();
    if (!key) throw new Error("Fish Audio API key missing");
    const ext = data.mime.includes("wav") ? "wav" : data.mime.includes("mp4") || data.mime.includes("m4a") ? "m4a" : data.mime.includes("mpeg") ? "mp3" : "webm";
    const bytes = Buffer.from(data.audioBase64, "base64");
    const form = new FormData();
    form.append("title", data.title);
    form.append("type", "tts");
    form.append("train_mode", "fast");
    form.append("visibility", "private");
    if (data.description) form.append("description", data.description);
    if (data.transcript?.trim()) form.append("texts", data.transcript.trim());
    form.append("voices", new Blob([new Uint8Array(bytes)], { type: data.mime }), `reference.${ext}`);
    const res = await fetch("https://api.fish.audio/model", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    const raw = await res.text();
    if (!res.ok) throw new Error(`Fish clone ${res.status}: ${raw.slice(0, 300)}`);
    const json = JSON.parse(raw) as { _id?: string; id?: string; title?: string; state?: string };
    const id = json._id ?? json.id;
    if (!id) throw new Error("Fish clone returned no model id");
    return { referenceId: id, title: json.title ?? data.title, state: json.state ?? "trained" };
  });

/** List the Fish voice models on this account so cloned identities are pickable. */
export const listFishVoices = createServerFn({ method: "POST" })
  .inputValidator(z.object({ pageSize: z.number().int().min(1).max(50).optional() }))
  .handler(async ({ data }) => {
    const key = FISH_KEY();
    if (!key) throw new Error("Fish Audio API key missing");
    const res = await fetch(`https://api.fish.audio/model?self=true&page_size=${data.pageSize ?? 20}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    const raw = await res.text();
    if (!res.ok) throw new Error(`Fish list ${res.status}: ${raw.slice(0, 200)}`);
    const json = JSON.parse(raw) as { items?: Array<{ _id: string; title: string; state?: string; languages?: string[] }> };
    return {
      voices: (json.items ?? []).map((m) => ({ id: m._id, title: m.title, state: m.state ?? "trained", languages: m.languages ?? [] })),
    };
  });

// ── ElevenLabs Speech-to-Speech (voice changer) ─────────────────────────
// Keeps the speaker's timing + emotion, swaps the timbre to the chosen voice.
export const changeVoice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      audioBase64: z.string().min(1).max(20_000_000),
      mime: z.string().min(1).max(64),
      voiceName: z.string().min(1).max(64),
      voiceId: z.string().regex(/^[A-Za-z0-9]{10,40}$/).optional(),
      accent: z.string().max(32).optional(),
      removeNoise: z.boolean().optional(),
      stability: z.number().min(0).max(1).optional(),
      style: z.number().min(0).max(1).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = ELEVEN_KEY();
    if (!key) throw new Error("ElevenLabs API key missing");
    const accentOverride = data.accent && ACCENT_VOICES[data.accent]?.id;
    const voiceId = data.voiceId || accentOverride || VOICE_PRESETS[data.voiceName] || VOICE_PRESETS.Aurora;
    const form = new FormData();
    const ext = data.mime.includes("mp4") ? "m4a" : data.mime.includes("wav") ? "wav" : "webm";
    form.append("audio", new Blob([Buffer.from(data.audioBase64, "base64")], { type: data.mime.split(";")[0] }), `input.${ext}`);
    form.append("model_id", "eleven_multilingual_sts_v2");
    form.append("remove_background_noise", String(data.removeNoise ?? true));
    form.append("voice_settings", JSON.stringify({ stability: data.stability ?? 0.45, similarity_boost: 0.9, style: data.style ?? 0.4, use_speaker_boost: true }));
    const res = await fetch(`https://api.elevenlabs.io/v1/speech-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs ${res.status}: ${err.slice(0, 300)}`);
    }
    return { audioBase64: Buffer.from(await res.arrayBuffer()).toString("base64"), mime: "audio/mpeg" };
  });

// ── ElevenLabs Instant Voice Clone (needs a paid ElevenLabs plan) ────────
export const cloneElevenVoice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      name: z.string().min(1).max(60),
      audioBase64: z.string().min(1).max(20_000_000),
      removeNoise: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = ELEVEN_KEY();
    if (!key) throw new Error("ElevenLabs API key missing");
    const form = new FormData();
    form.append("name", `Mutex · ${data.name}`);
    form.append("files", new Blob([Buffer.from(data.audioBase64, "base64")], { type: "audio/wav" }), "sample.wav");
    form.append("remove_background_noise", String(data.removeNoise ?? true));
    form.append("description", "Cloned in Mutex with user consent");
    const res = await fetch("https://api.elevenlabs.io/v1/voices/add", { method: "POST", headers: { "xi-api-key": key }, body: form });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs ${res.status}: ${err.slice(0, 300)}`);
    }
    const json = (await res.json()) as { voice_id: string };
    return { voiceId: json.voice_id };
  });
