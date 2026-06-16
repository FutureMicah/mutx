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
export const ACCENT_VOICES: Record<string, { id: string; label: string }> = {
  default:   { id: "",                    label: "Use preset" },
  american:  { id: "EXAVITQu4vr4xnSDxMaL", label: "American · Sarah" },
  british:   { id: "JBFqnCBsd6RMkjVDRZzb", label: "British · George" },
  irish:     { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Irish · Liam" },
  australian:{ id: "IKne3meq5aSn9XLyUdCD", label: "Australian · Charlie" },
  scottish:  { id: "N2lVS1w4EtoT3dr4eOWO", label: "Scottish · Callum" },
  british_f: { id: "Xb7hH8MSUJpSbSDYk0k2", label: "British F · Alice" },
  warm_f:    { id: "pFZP5JQG7iQjIQuC4Bku", label: "Warm F · Lily" },
  jessica:   { id: "cgSgspJ2msm6clMCkdW9", label: "Expressive F · Jessica" },
  brian:     { id: "nPczCjzI2devNBz1zQrb", label: "Deep M · Brian" },
  bill:      { id: "pqHfZKP75CvOlQylNhV4", label: "Old M · Bill" },
  river:     { id: "SAz9YHcvj6GT2YYXdXww", label: "Neutral · River" },
};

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
    }),
  )
  .handler(async ({ data }) => {
    const key = DEEPGRAM_KEY();
    if (!key) throw new Error("Deepgram API key missing");
    const bytes = Buffer.from(data.audioBase64, "base64");
    const params = new URLSearchParams({
      model: "nova-2",
      smart_format: "true",
      punctuate: "true",
      diarize: "true",
    });
    if (data.language) params.set("language", data.language);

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
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string; confidence?: number }> }> };
    };
    const alt = json.results?.channels?.[0]?.alternatives?.[0];
    return { transcript: alt?.transcript ?? "", confidence: alt?.confidence ?? 0 };
  });
