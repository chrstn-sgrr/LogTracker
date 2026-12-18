export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  /** Space-separated RGB channels for the NativeWind CSS variable. */
  rgb: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "lime", name: "Lime", hex: "#a3e635", rgb: "163 230 53" },
  { id: "amber", name: "Amber", hex: "#fbbf24", rgb: "251 191 36" },
  { id: "orange", name: "Orange", hex: "#fb923c", rgb: "251 146 60" },
  { id: "rose", name: "Rose", hex: "#fb7185", rgb: "251 113 133" },
  { id: "violet", name: "Violet", hex: "#a78bfa", rgb: "167 139 250" },
  { id: "sky", name: "Sky", hex: "#38bdf8", rgb: "56 189 248" },
];

export const DEFAULT_ACCENT_ID = "lime";

export function getAccentPreset(id: string): AccentPreset {
  return ACCENT_PRESETS.find((p) => p.id === id) ?? ACCENT_PRESETS[0];
}
