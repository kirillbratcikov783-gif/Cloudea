import { fetchOpenMeteo, fetchTrend, TOTAL_DAYS } from "./openMeteo";
import { fetchYandex } from "./yandex";
import type { City, Day, Forecast } from "./types";

/** Меньше стольких часов у Яндекса в дне — берём более подробные часы Open-Meteo. */
const MIN_HOURS = 20;

/**
 * Собирает 30 дней: Яндекс (до 10 дней, если подключён), затем прогноз
 * Open-Meteo до 16-го дня, затем тенденция ECMWF.
 */
export async function loadForecast(
  city: City,
  proxyUrl: string,
  signal?: AbortSignal,
): Promise<Forecast> {
  const [base, trend, yandex] = await Promise.allSettled([
    fetchOpenMeteo(city, signal),
    fetchTrend(city, signal),
    proxyUrl ? fetchYandex(proxyUrl, city, signal) : Promise.resolve(null),
  ]);
  if (base.status === "rejected") throw base.reason;

  const byDate = new Map<string, Day>();
  if (trend.status === "fulfilled") {
    for (const day of trend.value) byDate.set(day.date, day);
  }
  for (const day of base.value.days) byDate.set(day.date, day);

  const yandexData = yandex.status === "fulfilled" ? yandex.value : null;
  if (yandexData) {
    for (const day of yandexData.days) {
      const fallback = byDate.get(day.date);
      if (!fallback) continue;
      byDate.set(day.date, {
        ...day,
        uv: fallback.uv,
        sunrise: day.sunrise ?? fallback.sunrise,
        sunset: day.sunset ?? fallback.sunset,
        hours: day.hours.length >= MIN_HOURS ? day.hours : fallback.hours,
      });
    }
  }

  const today = base.value.days[0].date;
  const days = [...byDate.values()]
    .filter((day) => day.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, TOTAL_DAYS);

  return {
    cityId: city.id,
    utcOffset: base.value.utcOffset,
    now: yandexData?.now ?? base.value.now,
    days,
    source: yandexData ? "yandex" : "open-meteo",
    yandexFailed: Boolean(proxyUrl) && !yandexData,
    trendFailed: trend.status === "rejected",
    fetchedAt: Date.now(),
  };
}
