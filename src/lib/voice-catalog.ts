// Searchable voice-library catalog — derives language + watermark metadata from
// the ElevenLabs accent map so the UI can filter by accent, language and region.
import { ACCENT_VOICES, STT_LANGUAGES } from "@/lib/api/voice.functions";

const LANG_BY_KEY: Array<[RegExp, string]> = [
  [/^(american|canadian|southern|newyork|ny)/, "en-US"],
  [/^(british|scottish|irish|welsh)/, "en-GB"],
  [/^(australian|kiwi|newzealand)/, "en-AU"],
  [/^(indian)/, "en-IN"],
  [/^(mexican|argentine|spanish|castilian|colombian|chilean)/, "es"],
  [/^(brazil|portuguese)/, "pt"],
  [/^(french|quebec)/, "fr"],
  [/^(german|austrian|swiss)/, "de"],
  [/^(italian)/, "it"],
  [/^(dutch|flemish)/, "nl"],
  [/^(swedish)/, "sv"], [/^(norwegian)/, "no"], [/^(danish)/, "da"], [/^(finnish)/, "fi"],
  [/^(icelandic)/, "is"], [/^(polish)/, "pl"], [/^(czech)/, "cs"], [/^(slovak)/, "sk"],
  [/^(hungarian)/, "hu"], [/^(romanian)/, "ro"], [/^(bulgarian)/, "bg"],
  [/^(serbian|croatian|bosnian)/, "sr"], [/^(greek)/, "el"], [/^(ukrainian)/, "uk"],
  [/^(russian)/, "ru"], [/^(turkish)/, "tr"], [/^(hebrew)/, "he"], [/^(persian)/, "fa"],
  [/^(arabic|egyptian|gulf|levant)/, "ar"], [/^(nigerian|yoruba|igbo|hausa)/, "en-NG"],
  [/^(swahili)/, "sw"], [/^(zulu|afrikaans|south_african)/, "en-ZA"], [/^(amharic)/, "am"],
  [/^(japanese)/, "ja"], [/^(korean)/, "ko"], [/^(chinese|mandarin|cantonese)/, "zh"],
  [/^(vietnamese)/, "vi"], [/^(thai)/, "th"], [/^(indonesian)/, "id"], [/^(malay)/, "ms"],
  [/^(filipino|tagalog)/, "fil"], [/^(bengali)/, "bn"], [/^(urdu)/, "ur"],
  [/^(tamil)/, "ta"], [/^(punjabi)/, "pa"], [/^(nepali)/, "ne"], [/^(sinhala)/, "si"],
  [/^(burmese)/, "my"], [/^(khmer)/, "km"], [/^(mongolian)/, "mn"], [/^(kazakh)/, "kk"],
  [/^(samoan|fijian|tongan|maori)/, "en-OC"],
];

const LANG_LABELS: Record<string, string> = {
  ...Object.fromEntries(STT_LANGUAGES.map((l) => [l.code, l.label])),
  "en-NG": "English (Nigeria)",
  "en-ZA": "English (South Africa)",
  "en-OC": "English (Pacific)",
  is: "Icelandic", sk: "Slovak", sr: "Serbian / Croatian", fa: "Persian",
  sw: "Swahili", am: "Amharic", fil: "Filipino", bn: "Bengali", ur: "Urdu",
  ta: "Tamil", pa: "Punjabi", ne: "Nepali", si: "Sinhala", my: "Burmese",
  km: "Khmer", mn: "Mongolian", kk: "Kazakh", auto: "Auto",
};

export type CatalogVoice = {
  key: string;
  label: string;
  region: string;
  voiceId: string;
  lang: string;
  langLabel: string;
  /** Client-side 18 kHz watermarking needs a real synthesized MP3 to post-process. */
  watermark: boolean;
};

export function langOf(key: string): string {
  for (const [re, code] of LANG_BY_KEY) if (re.test(key)) return code;
  return "auto";
}

export const VOICE_CATALOG: CatalogVoice[] = Object.entries(ACCENT_VOICES).map(([key, v]) => {
  const lang = key === "default" ? "auto" : langOf(key);
  return {
    key,
    label: v.label,
    region: v.region,
    voiceId: v.id,
    lang,
    langLabel: LANG_LABELS[lang] ?? lang,
    watermark: v.id !== "",
  };
});

export const CATALOG_REGIONS = Array.from(new Set(VOICE_CATALOG.map((v) => v.region))).sort();
export const CATALOG_LANGS = Array.from(
  new Map(VOICE_CATALOG.map((v) => [v.lang, v.langLabel])).entries(),
).sort((a, b) => a[1].localeCompare(b[1]));

/** Broadcast an accent pick so the Voice Studio can adopt it without prop drilling. */
export const ACCENT_EVENT = "mutex:accent-pick";
export function pickAccent(key: string) {
  window.dispatchEvent(new CustomEvent(ACCENT_EVENT, { detail: key }));
}
