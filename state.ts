import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { detectLang, LANGUAGES, type Dictionary, type Lang } from "./i18n";
import { loadForecast } from "./lib/forecast";
import { createFormatter, type Formatter, type Settings } from "./lib/format";
import { fetchLabel, guessCity, type Label } from "./lib/geo";
import { fetchCurrentTemps } from "./lib/openMeteo";
import { load, save } from "./lib/storage";
import type { City, Forecast } from "./lib/types";

const REFRESH_MS = 10 * 60_000;
const MAX_CITIES = 12;

export interface AppContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  t: Dictionary;
  f: Formatter;
  labelOf: (city: City) => Label;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppContext");
  return value;
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => {
    const lang = detectLang();
    // Привычные единицы при первом визите; дальше решает пользователь.
    const metresPerSecond = ["ru", "uk", "kk", "zh"].includes(lang);
    const millimetres = ["ru", "uk", "kk"].includes(lang);
    return {
      lang,
      temp: navigator.language === "en-US" ? "f" : "c",
      wind: metresPerSecond ? "ms" : "kmh",
      pressure: millimetres ? "mmhg" : "hpa",
      theme: "auto",
      effects: true,
      yandexProxy: import.meta.env.VITE_YANDEX_PROXY_URL ?? "",
      ...load<Partial<Settings>>("weather:settings", {}),
    };
  });
  useEffect(() => save("weather:settings", settings), [settings]);
  const update = useCallback(
    (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch })),
    [],
  );
  const t = LANGUAGES[settings.lang].dict;
  const f = useMemo(() => createFormatter(settings), [settings]);
  return { settings, update, t, f };
}

export function useCities(lang: Lang) {
  const [cities, setCities] = useState<City[]>(() => load("weather:cities", []));
  const [activeId, setActiveId] = useState<string>(() => load("weather:active", ""));
  const active = cities.find((city) => city.id === activeId) ?? cities[0] ?? null;

  useEffect(() => save("weather:cities", cities), [cities]);
  useEffect(() => save("weather:active", activeId), [activeId]);

  const empty = cities.length === 0;
  useEffect(() => {
    if (!empty) return;
    let cancelled = false;
    guessCity(lang).then((city) => {
      if (!cancelled) setCities((list) => (list.length ? list : [city]));
    });
    return () => {
      cancelled = true;
    };
    // Язык важен только в момент первого визита.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty]);

  const select = useCallback((city: City) => {
    setCities((list) =>
      list.some((item) => item.id === city.id) ? list : [city, ...list].slice(0, MAX_CITIES),
    );
    setActiveId(city.id);
  }, []);
  const remove = useCallback(
    (id: string) => setCities((list) => (list.length > 1 ? list.filter((c) => c.id !== id) : list)),
    [],
  );
  return { cities, active, select, remove };
}

/** Названия городов на языке интерфейса, с кешем между визитами. */
export function useLabels(lang: Lang) {
  const [labels, setLabels] = useState<Record<string, Label>>(() => load("weather:labels", {}));
  const requested = useRef(new Set<string>());
  useEffect(() => save("weather:labels", labels), [labels]);

  const ensure = useCallback(
    (cities: City[]) => {
      for (const city of cities) {
        const key = `${lang}:${city.id}`;
        if (requested.current.has(key)) continue;
        requested.current.add(key);
        if (load<Record<string, Label>>("weather:labels", {})[key]) continue;
        fetchLabel(city, lang)
          .then((label) => setLabels((current) => ({ ...current, [key]: label })))
          .catch(() => requested.current.delete(key));
      }
    },
    [lang],
  );
  const labelOf = useCallback(
    (city: City): Label => labels[`${lang}:${city.id}`] ?? { name: city.name, region: city.region },
    [labels, lang],
  );
  return { labelOf, ensure };
}

const cache = new Map<string, Forecast>();

export function useForecast(city: City | null, proxyUrl: string) {
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const handled = useRef(0);
  const key = city ? `${city.id}|${proxyUrl}` : "";

  useEffect(() => {
    if (!city) return;
    const forced = attempt !== handled.current;
    handled.current = attempt;

    const stored = load<{ key: string; forecast: Forecast } | null>("weather:last", null);
    const known = cache.get(key) ?? (stored?.key === key ? stored.forecast : null);
    setForecast(known);
    setFailed(false);
    if (known && !forced && Date.now() - known.fetchedAt < REFRESH_MS) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    loadForecast(city, proxyUrl, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        cache.set(key, next);
        save("weather:last", { key, forecast: next });
        setForecast(next);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
    return () => controller.abort();
    // Город и прокси уже входят в key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  const fetchedAt = forecast?.fetchedAt ?? 0;
  useEffect(() => {
    const check = () => {
      if (!document.hidden && fetchedAt && Date.now() - fetchedAt >= REFRESH_MS) refresh();
    };
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", refresh);
    };
  }, [fetchedAt, refresh]);

  // Прогноз другого города не показываем ни на один кадр.
  const current = forecast && city && forecast.cityId === city.id ? forecast : null;
  return { forecast: current, loading, failed, refresh };
}

/** Температура в сохранённых городах для переключателя. */
export function useCityTemps(cities: City[], fetchedAt: number) {
  const [temps, setTemps] = useState<Record<string, number>>({});
  const ids = cities.map((city) => city.id).join(",");
  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    fetchCurrentTemps(cities, controller.signal)
      .then((next) => setTemps((current) => ({ ...current, ...next })))
      .catch(() => {
        // Без температуры в переключателе остаются только названия.
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, fetchedAt]);
  return temps;
}

/** Перерисовка раз в 20 секунд, чтобы местное время и сумерки не отставали. */
export function useClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const sync = () => setMatches(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);
  return matches;
}
