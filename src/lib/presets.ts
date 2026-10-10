export type VoicePreset = {
  id: string;
  name: string;
  mode: string;
  voice: string;
  emotion: number;
  outPitch: number;
  cleanAudio: boolean;
};

const KEY = "mutex_presets_v1";

export function loadPresets(): VoicePreset[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as VoicePreset[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function savePresets(presets: VoicePreset[]) {
  localStorage.setItem(KEY, JSON.stringify(presets));
}
