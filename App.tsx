import { useEffect, useMemo, useRef, useState } from "react";
import { CityDialog } from "./components/CityDialog";
import { Hero } from "./components/Hero";
import { Hourly } from "./components/Hourly";
import { Month } from "./components/Month";
import { SettingsDialog } from "./components/SettingsDialog";
import { Sky } from "./components/Sky";
import { SourceNote } from "./components/SourceNote";
import { TenDays } from "./components/TenDays";
import { TopBar } from "./components/TopBar";
import { fill } from "./i18n";
import { localNow } from "./lib/format";
import type { City, Condition } from "./lib/types";
import { makeScene } from "./scene/makeScene";
import {
  AppContext,
  useCities,
  useCityTemps,
  useClock,
  useForecast,
  useLabels,
  useSettings,
} from "./state";
import { cn } from "./utils/cn";

type Range = 10 | 30;

export default function App() {
  const { settings, update, t, f } = useSettings();
  const { cities, active, select, remove } = useCities(settings.lang);
  const { labelOf, ensure } = useLabels(settings.lang);
  const { forecast, loading, failed, refresh } = useForecast(active, settings.yandexProxy);
  const savedTemps = useCityTemps(cities, forecast?.fetchedAt ?? 0);
  const clock = useClock();

  const [range, setRange] = useState<Range>(10);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<Condition | null>(null);
  const [dialog, setDialog] = useState<"city" | "settings" | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => ensure(cities), [ensure, cities]);

  const localTime = forecast ? localNow(forecast.utcOffset, clock) : null;
  const today = localTime?.slice(0, 10) ?? "";
  const days = useMemo(
    () => (forecast ? forecast.days.filter((day) => day.date >= today) : []),
    [forecast, today],
  );
  const day = days.find((item) => item.date === selected) ?? null;

  const hours = useMemo(() => {
    if (day) return day.hours;
    const current = `${localTime?.slice(0, 13)}:00`;
    return days
      .flatMap((item) => item.hours)
      .filter((hour) => hour.time >= current)
      .slice(0, 24);
  }, [day, days, localTime]);

  const scene = useMemo(
    () =>
      forecast && localTime ? makeScene(forecast, day, localTime, preview, settings.effects) : null,
    [forecast, day, localTime, preview, settings.effects],
  );

  // В переключателе и на главном экране у активного города должна быть одна температура.
  const temps = useMemo(
    () => (forecast ? { ...savedTemps, [forecast.cityId]: forecast.now.temp } : savedTemps),
    [savedTemps, forecast],
  );

  const cityName = active ? labelOf(active).name : null;
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.title =
      cityName && forecast ? `${cityName}: ${f.temp(forecast.now.temp)}. ${t.title}` : t.title;
  }, [settings.lang, cityName, forecast, f, t]);

  const dark = settings.theme === "auto" ? forecast?.now.isDay === false : settings.theme === "dark";
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement;
      if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || dialog) return;
      event.preventDefault();
      setDialog("city");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  const chooseCity = (city: City) => {
    select(city);
    setSelected(null);
    setPreview(null);
  };
  const scrollToHero = () => {
    const hero = heroRef.current;
    if (!hero || hero.getBoundingClientRect().bottom > window.innerHeight * 0.45) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  };
  const chooseDay = (date: string) => {
    setSelected((current) => (current === date ? null : date));
    setPreview(null);
    scrollToHero();
  };

  const context = useMemo(
    () => ({ settings, update, t, f, labelOf }),
    [settings, update, t, f, labelOf],
  );
  const listProps = { today, selected: day?.date ?? null, onSelect: chooseDay };

  return (
    <AppContext.Provider value={context}>
      <section
        ref={heroRef}
        className="on-sky relative isolate flex min-h-[max(36rem,70svh)] flex-col overflow-hidden bg-[#2b3a48]"
      >
        <Sky scene={scene} />
        <div className="mx-auto flex w-full max-w-[84rem] flex-1 flex-col px-5 sm:px-8">
          <TopBar
            cities={cities}
            activeId={active?.id ?? null}
            temps={temps}
            onSelect={chooseCity}
            onSearch={() => setDialog("city")}
            onSettings={() => setDialog("settings")}
          />
          <Hero
            city={active}
            forecast={forecast}
            failed={failed}
            day={day}
            localTime={localTime}
            preview={preview}
            onStopPreview={() => setPreview(null)}
            onBackToNow={() => setSelected(null)}
            onSearch={() => setDialog("city")}
          />
        </div>
      </section>

      <main className="mx-auto w-full max-w-[84rem] space-y-14 px-5 pt-7 pb-14 sm:px-8 sm:pt-9">
        {failed && (
          <div role="alert" className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <p className="max-w-[60ch]">
              {forecast
                ? fill(t.stale, { t: f.time(localNow(forecast.utcOffset, forecast.fetchedAt)) })
                : t.loadFailed}
            </p>
            <button
              type="button"
              onClick={refresh}
              className="min-h-11 rounded-xl bg-accent px-5 font-medium text-on-accent transition-opacity hover:opacity-90"
            >
              {t.retry}
            </button>
          </div>
        )}

        {forecast && active && days.length > 0 ? (
          <>
            <section aria-label={range === 10 ? t.days10 : t.days30}>
              <div className="mb-6 inline-flex rounded-full bg-tint p-1" role="group">
                {([10, 30] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={range === value}
                    onClick={() => setRange(value)}
                    className={cn(
                      "min-h-11 rounded-full px-6 font-medium transition-colors",
                      range === value ? "bg-accent text-on-accent" : "text-muted hover:text-ink",
                    )}
                  >
                    {value === 10 ? t.days10 : t.days30}
                  </button>
                ))}
              </div>
              {range === 10 ? (
                <TenDays days={days.slice(0, 10)} {...listProps} />
              ) : (
                <Month days={days} {...listProps} />
              )}
            </section>
            <Hourly hours={hours} day={day ?? days[0]} isNow={!day} />
            <SourceNote city={active} forecast={forecast} loading={loading} onRefresh={refresh} />
          </>
        ) : (
          !failed && (
            <div aria-busy className="space-y-6">
              <div className="loading-block h-13 w-56 rounded-full bg-tint" />
              <div className="loading-block h-80 rounded-2xl bg-tint" />
            </div>
          )
        )}
      </main>

      <CityDialog
        open={dialog === "city"}
        onClose={() => setDialog(null)}
        cities={cities}
        activeId={active?.id ?? null}
        temps={temps}
        onSelect={chooseCity}
        onRemove={remove}
        ensureLabels={ensure}
      />
      <SettingsDialog
        open={dialog === "settings"}
        onClose={() => setDialog(null)}
        city={active}
        onPreview={(condition) => {
          setSelected(null);
          setPreview(condition);
          window.scrollTo({ top: 0 });
        }}
      />
    </AppContext.Provider>
  );
}
