import type { City, Condition, Day, Hour, Now } from "./types";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const SEASONAL = "https://seasonal-api.open-meteo.com/v1/seasonal";
export const TOTAL_DAYS = 30;

/** Коды WMO 4677 в условия приложения. */
export function fromWmo(code: number): Condition {
  if (code === 0) return "clear";
  if (code === 1) return "partly-cloudy";
  if (code === 2) return "cloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 55) return "drizzle";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "freezing-rain";
  if (code === 61 || code === 80) return "light-rain";
  if (code === 63) return "rain";
  if (code === 65) return "heavy-rain";
  if (code === 81 || code === 82) return "showers";
  if (code === 71 || code === 77 || code === 85) return "light-snow";
  if (code === 73) return "snow";
  if (code === 75 || code === 86) return "heavy-snow";
  if (code === 95) return "thunder-rain";
  if (code === 96 || code === 99) return "thunder-hail";
  return "overcast";
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

interface ForecastResponse {
  utc_offset_seconds: number;
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    weather_code: number;
    surface_pressure: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number | null;
  };
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    weather_code: (number | null)[];
    precipitation: (number | null)[];
    precipitation_probability: (number | null)[];
    is_day: (number | null)[];
  };
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    sunrise: (string | null)[];
    sunset: (string | null)[];
    uv_index_max: (number | null)[];
    precipitation_sum: (number | null)[];
    precipitation_probability_max: (number | null)[];
    wind_speed_10m_max: (number | null)[];
    wind_direction_10m_dominant: (number | null)[];
  };
}

export async function fetchOpenMeteo(
  city: City,
  signal?: AbortSignal,
): Promise<{ utcOffset: number; now: Now; days: Day[] }> {
  const query = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    hourly: "temperature_2m,weather_code,precipitation,precipitation_probability,is_day",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant",
    forecast_days: "16",
    timezone: "auto",
    wind_speed_unit: "ms",
  });
  const r = await getJson<ForecastResponse>(`${FORECAST}?${query}`, signal);

  const hoursByDate = new Map<string, Hour[]>();
  r.hourly.time.forEach((time, i) => {
    const temp = r.hourly.temperature_2m[i];
    const code = r.hourly.weather_code[i];
    if (temp == null || code == null) return;
    const date = time.slice(0, 10);
    const list = hoursByDate.get(date) ?? [];
    list.push({
      time,
      temp,
      condition: fromWmo(code),
      precipMm: r.hourly.precipitation[i] ?? 0,
      probability: r.hourly.precipitation_probability[i] ?? null,
      isDay: r.hourly.is_day[i] === 1,
    });
    hoursByDate.set(date, list);
  });

  const days: Day[] = [];
  r.daily.time.forEach((date, i) => {
    const tmax = r.daily.temperature_2m_max[i];
    const tmin = r.daily.temperature_2m_min[i];
    const code = r.daily.weather_code[i];
    if (tmax == null || tmin == null || code == null) return;
    days.push({
      date,
      tmin,
      tmax,
      condition: fromWmo(code),
      precipMm: r.daily.precipitation_sum[i],
      probability: r.daily.precipitation_probability_max[i],
      windMs: r.daily.wind_speed_10m_max[i] ?? 0,
      windDeg: r.daily.wind_direction_10m_dominant[i],
      sunrise: r.daily.sunrise[i],
      sunset: r.daily.sunset[i],
      uv: r.daily.uv_index_max[i],
      source: "open-meteo",
      spread: null,
      hours: hoursByDate.get(date) ?? [],
    });
  });

  return {
    utcOffset: r.utc_offset_seconds,
    now: {
      temp: r.current.temperature_2m,
      feels: r.current.apparent_temperature,
      condition: fromWmo(r.current.weather_code),
      isDay: r.current.is_day === 1,
      humidity: r.current.relative_humidity_2m,
      pressureHpa: r.current.surface_pressure,
      windMs: r.current.wind_speed_10m,
      gustMs: r.current.wind_gusts_10m,
      windDeg: r.current.wind_direction_10m,
    },
    days,
  };
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

/** Доля членов ансамбля с осадками, при которой день считается «с осадками». */
const WET_SHARE = 0.45;

/**
 * Тенденция ECMWF EC46: 51 расчёт одной модели. Берём медианы, а вероятность
 * осадков считаем как долю расчётов, где выпало не меньше 1 мм.
 */
export async function fetchTrend(city: City, signal?: AbortSignal): Promise<Day[]> {
  const query = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,cloud_cover_mean,wind_speed_10m_max",
    forecast_days: String(TOTAL_DAYS),
    timezone: "auto",
    wind_speed_unit: "ms",
  });
  const r = await getJson<{ daily: Record<string, (number | null)[]> & { time: string[] } }>(
    `${SEASONAL}?${query}`,
    signal,
  );
  const daily = r.daily as unknown as Record<string, (number | null)[]>;
  const time = r.daily.time as unknown as string[];

  const keysOf = (name: string) =>
    Object.keys(daily).filter((key) => key === name || key.startsWith(`${name}_member`));
  const maxKeys = keysOf("temperature_2m_max");
  const minKeys = keysOf("temperature_2m_min");
  const precipKeys = keysOf("precipitation_sum");
  const cloudKeys = keysOf("cloud_cover_mean");
  const windKeys = keysOf("wind_speed_10m_max");
  const at = (keys: string[], i: number) =>
    keys.map((key) => daily[key][i]).filter((v): v is number => v != null);

  const days: Day[] = [];
  time.forEach((date, i) => {
    const max = at(maxKeys, i);
    const min = at(minKeys, i);
    if (max.length === 0 || min.length === 0) return;

    let members = 0;
    let snowShare = 0;
    const wet: number[] = [];
    for (const key of precipKeys) {
      const mm = daily[key][i];
      if (mm == null) continue;
      members += 1;
      if (mm < 1) continue;
      wet.push(mm);
      // 1 мм воды в модели соответствует 0,7 см снега.
      const snowCm = daily[key.replace("precipitation_sum", "snowfall_sum")]?.[i] ?? 0;
      snowShare += Math.min(1, snowCm / (mm * 0.7));
    }
    const share = members ? wet.length / members : 0;
    const snow = wet.length ? snowShare / wet.length : 0;
    const cloud = quantile(at(cloudKeys, i), 0.5);

    let condition: Condition;
    if (share >= WET_SHARE) {
      const strong = quantile(wet, 0.5) >= 5;
      if (snow > 0.7) condition = strong ? "snow" : "light-snow";
      else if (snow < 0.3) condition = strong ? "rain" : "light-rain";
      else condition = "sleet";
    } else if (cloud < 25) condition = "clear";
    else if (cloud < 50) condition = "partly-cloudy";
    else if (cloud < 85) condition = "cloudy";
    else condition = "overcast";

    days.push({
      date,
      tmin: quantile(min, 0.5),
      tmax: quantile(max, 0.5),
      condition,
      precipMm: null,
      probability: Math.round(share * 100),
      windMs: quantile(at(windKeys, i), 0.5),
      windDeg: null,
      sunrise: null,
      sunset: null,
      uv: null,
      source: "trend",
      spread: [quantile(min, 0.1), quantile(max, 0.9)],
      hours: [],
    });
  });
  return days;
}

/** Текущая температура сразу для нескольких городов, одним запросом. */
export async function fetchCurrentTemps(
  cities: City[],
  signal?: AbortSignal,
): Promise<Record<string, number>> {
  if (cities.length === 0) return {};
  const query = new URLSearchParams({
    latitude: cities.map((c) => c.lat).join(","),
    longitude: cities.map((c) => c.lon).join(","),
    current: "temperature_2m",
  });
  type Item = { current: { temperature_2m: number } };
  const r = await getJson<Item | Item[]>(`${FORECAST}?${query}`, signal);
  const list = Array.isArray(r) ? r : [r];
  return Object.fromEntries(cities.map((c, i) => [c.id, list[i]?.current.temperature_2m]));
}
