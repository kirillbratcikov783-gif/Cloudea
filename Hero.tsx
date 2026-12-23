import { ArrowLeft, ChevronDown } from "lucide-react";
import { fill } from "../i18n";
import { capitalize } from "../lib/format";
import type { City, Condition, Day, Forecast } from "../lib/types";
import { useApp } from "../state";
import { cn } from "../utils/cn";

export function Hero({
  city,
  forecast,
  failed,
  day,
  localTime,
  preview,
  onStopPreview,
  onBackToNow,
  onSearch,
}: {
  city: City | null;
  forecast: Forecast | null;
  failed: boolean;
  day: Day | null;
  localTime: string | null;
  preview: Condition | null;
  onStopPreview: () => void;
  onBackToNow: () => void;
  onSearch: () => void;
}) {
  const { t, f, labelOf } = useApp();
  const label = city ? labelOf(city) : null;

  return (
    <div className="flex flex-1 flex-col text-white">
      {preview && (
        <div
          role="status"
          data-calm
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 self-start rounded-2xl bg-black/35 py-1 pr-1.5 pl-4 text-[0.9375rem]"
        >
          {fill(t.previewOn, { c: t.cond[preview].toLocaleLowerCase() })}
          <button
            type="button"
            onClick={onStopPreview}
            className="min-h-11 rounded-xl px-3 font-medium underline underline-offset-4 hover:bg-white/15"
          >
            {t.previewStop}
          </button>
        </div>
      )}

      <div className="mt-auto grid items-end gap-x-12 gap-y-8 pt-8 pb-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:pb-16">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            <button
              type="button"
              onClick={onSearch}
              className="group flex max-w-full items-center gap-2 rounded-lg text-left"
            >
              <span className="min-w-0 text-balance">{label?.name ?? "…"}</span>
              <ChevronDown
                size={28}
                aria-hidden
                className="mt-1 shrink-0 opacity-70 transition-transform group-hover:translate-y-0.5 group-hover:opacity-100"
              />
            </button>
          </h1>
          <p data-calm className="mt-1 min-h-6 w-fit text-white/90">
            {[label?.region, localTime && fill(t.localTime, { t: f.time(localTime) })]
              .filter(Boolean)
              .join(" · ")}
          </p>

          <div aria-live="polite">
            {forecast && day ? (
              <DayReading day={day} onBackToNow={onBackToNow} />
            ) : forecast ? (
              <NowReading forecast={forecast} />
            ) : (
              <div
                className={cn(
                  "mt-8 mb-3 h-36 w-56 rounded-3xl sm:h-48 sm:w-80",
                  !failed && "loading-block bg-white/15",
                )}
              />
            )}
          </div>
        </div>

        {forecast && (
          <dl className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:w-[34rem] lg:gap-x-10 lg:gap-y-7">
            {day ? <DayDetails day={day} /> : <NowDetails forecast={forecast} />}
          </dl>
        )}
      </div>
    </div>
  );
}

const BIG = "font-display text-[clamp(8.5rem,21vw,17rem)] leading-[0.8] font-medium tracking-[-0.02em]";

/** Боковые поля у знаков больше, чем у цифр: выравниваем число по левому краю текста. */
const edge = (text: string) => (/^[+−]/.test(text) ? "-ml-[0.07em]" : "-ml-[0.025em]");

function NowReading({ forecast }: { forecast: Forecast }) {
  const { t, f } = useApp();
  const { now } = forecast;
  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4 sm:mt-8">
      <p className={cn(BIG, edge(f.temp(now.temp)))}>{f.temp(now.temp)}</p>
      <div className="pb-1 sm:pb-3">
        <p className="text-2xl font-medium text-balance sm:text-3xl">{t.cond[now.condition]}</p>
        <p data-calm className="mt-1.5 w-fit text-lg text-white/90">{fill(t.feels, { t: f.temp(now.feels) })}</p>
      </div>
    </div>
  );
}

function DayReading({ day, onBackToNow }: { day: Day; onBackToNow: () => void }) {
  const { t, f } = useApp();
  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4 sm:mt-8">
      <p className={cn(BIG, edge(f.temp(day.tmax)))}>
        {f.temp(day.tmax)}
        <span className="ml-[0.12em] text-[0.5em] opacity-80">{f.temp(day.tmin)}</span>
      </p>
      <div className="pb-1 sm:pb-3">
        <p data-calm className="w-fit text-lg text-white/90">
          {capitalize(f.date(day.date, { weekday: "long", day: "numeric", month: "long" }))}
        </p>
        <p className="mt-1 text-2xl font-medium text-balance sm:text-3xl">{t.cond[day.condition]}</p>
        <button
          type="button"
          onClick={onBackToNow}
          className="mt-2 -ml-3 flex min-h-11 items-center gap-2 rounded-full px-3 font-medium underline-offset-4 hover:underline"
        >
          <ArrowLeft size={18} aria-hidden />
          {t.backToNow}
        </button>
      </div>
    </div>
  );
}

const Detail = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div data-calm className="w-fit">
    <dt className="text-sm text-white/85">{label}</dt>
    <dd className="mt-0.5 text-lg font-medium sm:text-xl">
      {value}
      {note && <span className="block text-sm font-normal text-white/85">{note}</span>}
    </dd>
  </div>
);

function NowDetails({ forecast }: { forecast: Forecast }) {
  const { t, f } = useApp();
  const { now, days } = forecast;
  const today = days[0];
  return (
    <>
      <Detail
        label={t.wind}
        value={`${f.wind(now.windMs)}, ${f.windDir(now.windDeg)}`}
        note={now.gustMs != null && now.gustMs > now.windMs ? fill(t.gusts, { v: f.wind(now.gustMs) }) : undefined}
      />
      <Detail label={t.humidity} value={f.percent(now.humidity)} />
      <Detail label={t.pressure} value={f.pressure(now.pressureHpa)} />
      {today.sunrise && <Detail label={t.sunrise} value={f.time(today.sunrise)} />}
      {today.sunset && <Detail label={t.sunset} value={f.time(today.sunset)} />}
      {today.uv != null && <Detail label={t.uv} value={String(Math.round(today.uv))} />}
    </>
  );
}

function DayDetails({ day }: { day: Day }) {
  const { t, f } = useApp();
  return (
    <>
      {day.probability != null && <Detail label={t.chance} value={f.percent(day.probability)} />}
      {day.precipMm != null && <Detail label={t.amount} value={f.mm(day.precipMm)} />}
      <Detail
        label={t.wind}
        value={[f.wind(day.windMs), day.windDeg != null && f.windDir(day.windDeg)]
          .filter(Boolean)
          .join(", ")}
      />
      {day.sunrise && <Detail label={t.sunrise} value={f.time(day.sunrise)} />}
      {day.sunset && <Detail label={t.sunset} value={f.time(day.sunset)} />}
      {day.uv != null && <Detail label={t.uv} value={String(Math.round(day.uv))} />}
    </>
  );
}
