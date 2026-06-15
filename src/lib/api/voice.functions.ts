import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Note: secret names match what's stored in the project (typos preserved).
const ELEVEN_KEY = () => process.env.ELEVEN_LAB_API_KEY || process.env.ELEVENLABS_API_KEY || process.env.ElLEVEL_LABS_API_KEY;
const DEEPGRAM_KEY = () => process.env.DEPGRAM_API_KEY || process.env.DEEPGRAM_API_KEY;

const VOICE_PRESETS: Record<string, string> = {
  Aurora: "EXAVITQu4vr4xnSDxMaL", // Sarah
  Kael: "JBFqnCBsd6RMkjVDRZzb",   // George
  Sora: "XrExE9yKIg1WjnnlVkGX",   // Matilda
  Nyx: "nPczCjzI2devNBz1zQrb",    // Brian
};

export const synthesizeVoice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      text: z.string().min(1).max(4000),
      voiceName: z.string().min(1).max(64),
      stability: z.number().min(0).max(1).optional(),
      similarity: z.number().min(0).max(1).optional(),
      speed: z.number().min(0.7).max(1.2).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = ELEVEN_KEY();
    if (!key) throw new Error("ElevenLabs API key missing");
    const voiceId = VOICE_PRESETS[data.voiceName] ?? VOICE_PRESETS.Aurora;

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: data.text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: data.stability ?? 0.5,
            similarity_boost: data.similarity ?? 0.75,
            style: 0.4,
            use_speaker_boost: true,
            speed: data.speed ?? 1.0,
          },
        }),
      },
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs ${res.status}: ${err.slice(0, 200)}`);
    }
    const buf = await res.arrayBuffer();
    const base64 = Buffer.from(buf).toString("base64");
    return { audioBase64: base64, mime: "audio/mpeg" };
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
      throw new Error(`Deepgram ${res.status}: ${err.slice(0, 200)}`);
    }
    const json = (await res.json()) as {
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string; confidence?: number }> }> };
    };
    const alt = json.results?.channels?.[0]?.alternatives?.[0];
    return { transcript: alt?.transcript ?? "", confidence: alt?.confidence ?? 0 };
  });
