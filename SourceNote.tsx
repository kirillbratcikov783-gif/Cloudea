import { RefreshCw } from "lucide-react";
import { fill } from "../i18n";
import { localNow } from "../lib/format";
import type { City, Forecast } from "../lib/types";
import { useApp } from "../state";
import { cn } from "../utils/cn";

const LINK = "font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-accent";

export function SourceNote({
  city,
  forecast,
  loading,
  onRefresh,
}: {
  city: City;
  forecast: Forecast;
  loading: boolean;
  onRefresh: () => void;
}) {
  const { t, f } = useApp();
  const lastOf = (source: string) => forecast.days.filter((day) => day.source === source).at(-1);
  const lastYandex = lastOf("yandex");
  const date = (value: string) => f.date(value, { day: "numeric", month: "long" });
  const browserOffset = -new Date(forecast.fetchedAt).getTimezoneOffset() * 60;
  const updated = f.time(localNow(browserOffset, forecast.fetchedAt));

  const openMeteo = (
    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className={LINK}>
      Open-Meteo
    </a>
  );
  const yandex = (
    <a
      href={`https://yandex.ru/pogoda/?lat=${city.lat}&lon=${city.lon}`}
      target="_blank"
      rel="noreferrer"
      className={LINK}
    >
      {t.yandex}
    </a>
  );

  return (
    <footer className="space-y-2 border-t border-line pt-5 text-[0.9375rem] leading-relaxed text-muted">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <p>
          {fill(t.sourceIs, { s: "" })}
          {forecast.source === "yandex" ? (
            <>
              {yandex}, {openMeteo}
            </>
          ) : (
            openMeteo
          )}{" "}
          (ECMWF)
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label={t.refresh}
          title={t.refresh}
          className="flex min-h-11 items-center gap-2 transition-colors hover:text-accent"
        >
          <RefreshCw size={17} aria-hidden className={cn(loading && "spinning")} />
          {fill(t.updated, { t: updated })}
        </button>
      </div>
      {lastYandex && <p>{fill(t.yxMix, { d: date(lastYandex.date) })}</p>}
      {forecast.yandexFailed && <p className="text-warm">{t.yxFallback}</p>}
      {forecast.trendFailed && (
        <p className="text-warm">{fill(t.trendFailed, { d: date(forecast.days.at(-1)!.date) })}</p>
      )}
    </footer>
  );
}
