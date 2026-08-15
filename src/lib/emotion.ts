// Emotion / delivery presets for Fish Audio. Each preset combines an inline
// performance tag (Fish s2-pro honours these) with sampling + prosody settings
// that make the read feel human rather than flat and robotic.

export type EmotionPreset = {
  id: string;
  label: string;
  tag: string;          // inline tag prefixed to the text
  temperature: number;  // higher = more expressive variation
  topP: number;
  speed: number;        // prosody speed multiplier
  volume: number;       // prosody volume in dB
  hint: string;
};

export const EMOTION_PRESETS: EmotionPreset[] = [
  { id: "natural",   label: "Natural",     tag: "",             temperature: 0.75, topP: 0.75, speed: 1,    volume: 0,  hint: "Conversational, breathy pauses kept" },
  { id: "warm",      label: "Warm",        tag: "[warm]",       temperature: 0.8,  topP: 0.8,  speed: 0.96, volume: 0,  hint: "Soft, friendly, close-mic" },
  { id: "excited",   label: "Excited",     tag: "[excited]",    temperature: 0.95, topP: 0.9,  speed: 1.08, volume: 2,  hint: "Bright, energetic, rising ends" },
  { id: "happy",     label: "Happy",       tag: "[happy]",      temperature: 0.9,  topP: 0.85, speed: 1.04, volume: 1,  hint: "Smiling delivery" },
  { id: "sad",       label: "Sad",         tag: "[sad]",        temperature: 0.7,  topP: 0.7,  speed: 0.9,  volume: -2, hint: "Slower, heavier, falling ends" },
  { id: "angry",     label: "Angry",       tag: "[angry]",      temperature: 0.85, topP: 0.85, speed: 1.06, volume: 3,  hint: "Tense, clipped, forward" },
  { id: "whisper",   label: "Whisper",     tag: "[whispering]", temperature: 0.7,  topP: 0.7,  speed: 0.94, volume: -6, hint: "Intimate, near-silent" },
  { id: "shout",     label: "Shout",       tag: "[shouting]",   temperature: 0.9,  topP: 0.9,  speed: 1.1,  volume: 5,  hint: "Projected, crowd-level" },
  { id: "laughing",  label: "Laughing",    tag: "[laughing]",   temperature: 1,    topP: 0.9,  speed: 1.02, volume: 1,  hint: "Amused, breaks into laughter" },
  { id: "serious",   label: "Serious",     tag: "[serious]",    temperature: 0.65, topP: 0.7,  speed: 0.97, volume: 0,  hint: "Measured, authoritative" },
  { id: "narrator",  label: "Narrator",    tag: "[narrating]",  temperature: 0.7,  topP: 0.75, speed: 0.95, volume: 0,  hint: "Documentary cadence" },
  { id: "asmr",      label: "ASMR calm",   tag: "[soft, calm]", temperature: 0.68, topP: 0.7,  speed: 0.9,  volume: -4, hint: "Very slow and gentle" },
];

export const getEmotion = (id: string) =>
  EMOTION_PRESETS.find((e) => e.id === id) ?? EMOTION_PRESETS[0];

/** Blend a preset toward/away from neutral. intensity 0 = flat, 1 = preset, 1.5 = pushed. */
export function shapeEmotion(id: string, intensity: number) {
  const p = getEmotion(id);
  const k = Math.max(0, Math.min(1.5, intensity));
  const mix = (base: number, target: number) => base + (target - base) * k;
  return {
    tag: k < 0.15 ? "" : p.tag,
    temperature: Number(mix(0.7, p.temperature).toFixed(2)),
    topP: Number(mix(0.7, p.topP).toFixed(2)),
    speed: Number(mix(1, p.speed).toFixed(3)),
    volume: Number(mix(0, p.volume).toFixed(1)),
  };
}

/** Light punctuation shaping: gives the model breathing room so reads land human. */
export function humanizeText(text: string) {
  return text
    .replace(/\s+/g, " ")
    .replace(/([,;:])(\S)/g, "$1 $2")
    .replace(/\s*—\s*/g, " — ")
    .replace(/([.!?])(\s|$)/g, "$1$2")
    .trim();
}
