import type { Precip } from "../lib/types";

export type Phase = "night" | "dawn" | "day" | "dusk";
export type RGB = [number, number, number];
/** Верх, середина и горизонт неба */
export type SkyColors = [RGB, RGB, RGB];

export interface SceneSpec {
  phase: Phase;
  /** Облачность 0..1 */
  cover: number;
  fog: boolean;
  precip: Precip;
  /** Горизонтальный ветер, м/с; плюс — слева направо */
  wind: number;
  /** Положение солнца от восхода (0) до заката (1) */
  sun: number;
  /** Фаза луны: 0 новолуние, 0.5 полнолуние */
  moon: number;
}

const hex = (value: string): RGB => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
];
const sky = (top: string, middle: string, horizon: string): SkyColors => [
  hex(top),
  hex(middle),
  hex(horizon),
];

// Середина неба подобрана так, чтобы белый текст на ней читался (контраст от 4.5).
const DAY = {
  fair: sky("#154c93", "#2a6cb6", "#8cc2e8"),
  overcast: sky("#40525f", "#586b7b", "#98a7b3"),
  rain: sky("#293742", "#435460", "#74848f"),
  storm: sky("#1d2530", "#343f4d", "#646f7e"),
  snow: sky("#42566a", "#5a6e82", "#94a5b5"),
};
const NIGHT = {
  fair: sky("#050b1b", "#0f2142", "#2c4a78"),
  overcast: sky("#0e141b", "#1c2631", "#36434f"),
  rain: sky("#080d13", "#141d26", "#2a3742"),
  storm: sky("#07090f", "#121823", "#2b3140"),
  snow: sky("#121a25", "#253140", "#48586a"),
};
const DAWN = sky("#223f70", "#5f6796", "#f0b28c");
const DUSK = sky("#1b2f59", "#64537d", "#ec9264");

export const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

export function skyColors(scene: SceneSpec): SkyColors {
  const { precip, cover, phase } = scene;
  let mood: keyof typeof DAY = "fair";
  if (precip.thunder || precip.kind === "hail") mood = "storm";
  else if (precip.kind === "rain") mood = "rain";
  else if (precip.kind === "snow" || precip.kind === "sleet") mood = "snow";
  else if (cover >= 0.75) mood = "overcast";

  if (phase === "day") return DAY[mood];
  if (phase === "night") return NIGHT[mood];
  if (mood === "fair") return phase === "dawn" ? DAWN : DUSK;
  // Пасмурные сумерки: между днём и ночью, без цветной зари.
  return DAY[mood].map((color, i) => mix(color, NIGHT[mood][i], 0.55)) as SkyColors;
}
