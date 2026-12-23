export type Condition =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "overcast"
  | "fog"
  | "drizzle"
  | "light-rain"
  | "rain"
  | "heavy-rain"
  | "showers"
  | "freezing-rain"
  | "sleet"
  | "light-snow"
  | "snow"
  | "heavy-snow"
  | "hail"
  | "thunderstorm"
  | "thunder-rain"
  | "thunder-hail";

export type PrecipKind = "none" | "rain" | "sleet" | "snow" | "hail";

export interface Precip {
  kind: PrecipKind;
  /** 0 — нет, 1 — слабые, 2 — обычные, 3 — сильные */
  level: 0 | 1 | 2 | 3;
  thunder: boolean;
}

export interface City {
  id: string;
  lat: number;
  lon: number;
  /** Название на языке, на котором город нашли; переводы лежат в кеше подписей. */
  name: string;
  region: string;
}

export interface Hour {
  /** Местное время города, YYYY-MM-DDTHH:mm */
  time: string;
  temp: number;
  condition: Condition;
  precipMm: number;
  probability: number | null;
  isDay: boolean;
}

export type DaySource = "yandex" | "open-meteo" | "trend";

export interface Day {
  date: string;
  tmin: number;
  tmax: number;
  condition: Condition;
  precipMm: number | null;
  probability: number | null;
  windMs: number;
  windDeg: number | null;
  sunrise: string | null;
  sunset: string | null;
  uv: number | null;
  source: DaySource;
  /** 10-й и 90-й процентили ансамбля, только для тенденции */
  spread: [number, number] | null;
  hours: Hour[];
}

export interface Now {
  temp: number;
  feels: number;
  condition: Condition;
  isDay: boolean;
  humidity: number;
  pressureHpa: number;
  windMs: number;
  gustMs: number | null;
  windDeg: number;
}

export interface Forecast {
  cityId: string;
  utcOffset: number;
  now: Now;
  days: Day[];
  source: "yandex" | "open-meteo";
  yandexFailed: boolean;
  trendFailed: boolean;
  fetchedAt: number;
}

const PRECIP: Partial<Record<Condition, Precip>> = {
  drizzle: { kind: "rain", level: 1, thunder: false },
  "light-rain": { kind: "rain", level: 1, thunder: false },
  rain: { kind: "rain", level: 2, thunder: false },
  "heavy-rain": { kind: "rain", level: 3, thunder: false },
  showers: { kind: "rain", level: 3, thunder: false },
  "freezing-rain": { kind: "rain", level: 2, thunder: false },
  sleet: { kind: "sleet", level: 2, thunder: false },
  "light-snow": { kind: "snow", level: 1, thunder: false },
  snow: { kind: "snow", level: 2, thunder: false },
  "heavy-snow": { kind: "snow", level: 3, thunder: false },
  hail: { kind: "hail", level: 2, thunder: false },
  thunderstorm: { kind: "none", level: 0, thunder: true },
  "thunder-rain": { kind: "rain", level: 3, thunder: true },
  "thunder-hail": { kind: "hail", level: 3, thunder: true },
};

export function precipOf(condition: Condition): Precip {
  return PRECIP[condition] ?? { kind: "none", level: 0, thunder: false };
}

/** Доля неба, закрытая облаками, от 0 до 1. */
export function coverOf(condition: Condition): number {
  switch (condition) {
    case "clear":
      return 0;
    case "partly-cloudy":
      return 0.3;
    case "cloudy":
      return 0.6;
    case "fog":
      return 0.8;
    default:
      return 1;
  }
}
