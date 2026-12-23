import { getJson } from "./openMeteo";
import type { City, Condition, Day, Hour, Now } from "./types";

/** Перечисление Condition из схемы GraphQL API Яндекс Погоды v3. */
const CONDITIONS: Record<string, Condition> = {
  CLEAR: "clear",
  PARTLY_CLOUDY: "partly-cloudy",
  CLOUDY: "cloudy",
  OVERCAST: "overcast",
  LIGHT_RAIN: "light-rain",
  RAIN: "rain",
  HEAVY_RAIN: "heavy-rain",
  SHOWERS: "showers",
  SLEET: "sleet",
  LIGHT_SNOW: "light-snow",
  SNOW: "snow",
  SNOWFALL: "heavy-snow",
  HAIL: "hail",
  THUNDERSTORM: "thunderstorm",
  THUNDERSTORM_WITH_RAIN: "thunder-rain",
  THUNDERSTORM_WITH_HAIL: "thunder-hail",
};
const HPA_PER_MMHG = 1.33322;

interface Part {
  minTemperature: number;
  maxTemperature: number;
  condition: string;
  prec: number;
  precProbability: number | null;
  windSpeed: number;
  windAngle: number;
}

interface YandexResponse {
  data?: {
    weatherByPoint?: {
      now: {
        temperature: number;
        feelsLike: number;
        condition: string;
        daytime: "DAY" | "NIGHT";
        humidity: number;
        pressure: number;
        windSpeed: number;
        windGust: number | null;
        windAngle: number;
      };
      forecast: {
        days: {
          time: string;
          sunriseTime: string | null;
          sunsetTime: string | null;
          parts: Record<"night" | "morning" | "day" | "evening", Part | null>;
          hours: {
            time: string;
            temperature: number;
            condition: string;
            prec: number;
            precProbability: number | null;
          }[];
        }[];
      };
    };
  };
}

const conditionOf = (code: string): Condition => CONDITIONS[code] ?? "overcast";
const percent = (share: number | null) => (share == null ? null : Math.round(share * 100));
/** Яндекс присылает ISO-время с поясом города, поэтому местное время — первые 16 символов. */
const local = (iso: string | null) => (iso ? iso.slice(0, 16) : null);

export async function fetchYandex(
  proxyUrl: string,
  city: City,
  signal?: AbortSignal,
): Promise<{ now: Now; days: Day[] }> {
  const url = new URL(proxyUrl);
  url.searchParams.set("lat", String(city.lat));
  url.searchParams.set("lon", String(city.lon));
  const r = await getJson<YandexResponse>(url.toString(), signal);
  const weather = r.data?.weatherByPoint;
  if (!weather?.now || !weather.forecast?.days?.length) throw new Error("Empty Yandex response");

  const days: Day[] = [];
  for (const day of weather.forecast.days) {
    const { night, morning, day: noon, evening } = day.parts;
    const parts = [night, morning, noon, evening].filter((p): p is Part => p != null);
    if (parts.length === 0) continue;
    const main = noon ?? evening ?? parts[0];
    const windiest = parts.reduce((a, b) => (b.windSpeed > a.windSpeed ? b : a));
    const chances = parts.map((p) => percent(p.precProbability)).filter((p) => p != null);
    const sunrise = local(day.sunriseTime);
    const sunset = local(day.sunsetTime);
    const hours: Hour[] = day.hours.map((hour) => {
      const time = hour.time.slice(0, 16);
      return {
        time,
        temp: hour.temperature,
        condition: conditionOf(hour.condition),
        precipMm: hour.prec,
        probability: percent(hour.precProbability),
        isDay: sunrise && sunset ? time >= sunrise && time < sunset : true,
      };
    });
    days.push({
      date: day.time.slice(0, 10),
      tmin: Math.min(...parts.map((p) => p.minTemperature)),
      tmax: Math.max(...parts.map((p) => p.maxTemperature)),
      condition: conditionOf(main.condition),
      precipMm: parts.reduce((sum, p) => sum + p.prec, 0),
      probability: chances.length ? Math.max(...chances) : null,
      windMs: windiest.windSpeed,
      windDeg: windiest.windAngle,
      sunrise,
      sunset,
      uv: null,
      source: "yandex",
      spread: null,
      hours,
    });
  }

  const { now } = weather;
  return {
    now: {
      temp: now.temperature,
      feels: now.feelsLike,
      condition: conditionOf(now.condition),
      isDay: now.daytime === "DAY",
      humidity: now.humidity,
      pressureHpa: now.pressure * HPA_PER_MMHG,
      windMs: now.windSpeed,
      gustMs: now.windGust,
      windDeg: now.windAngle,
    },
    days,
  };
}
