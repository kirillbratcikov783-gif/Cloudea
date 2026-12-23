import { useEffect, useId, useRef, useState } from "react";
import { fill } from "../i18n";
import { capitalize, tempColor } from "../lib/format";
import type { Day, Hour } from "../lib/types";
import { useApp } from "../state";
import { cn } from "../utils/cn";
import { WeatherIcon } from "./WeatherIcon";

const MIN_STEP = 53;
const CHART = 104;
const TOP = 34;
const BOTTOM = 10;

export function Hourly({ hours, day, isNow }: { hours: Hour[]; day: Day; isNow: boolean }) {
  const { t, f } = useApp();
  const title = isNow
    ? t.next24
    : `${t.hourly}, ${f.date(day.date, { day: "numeric", month: "long" })}`;

  return (
    <section aria-label={title}>
      <h2 className="mb-5 text-2xl font-semibold tracking-tight">{title}</h2>
      {hours.length > 1 ? (
        <Chart key={hours[0].time} hours={hours} title={title} isNow={isNow} />
      ) : (
        <div className="max-w-[60ch] space-y-1 leading-relaxed">
          {day.spread && (
            <p className="text-lg">
              {fill(t.spread, { a: f.temp(day.spread[0]), b: f.temp(day.spread[1]) })}
            </p>
          )}
          <p className="text-muted">{t.noHours}</p>
        </div>
      )}
    </section>
  );
}

function Chart({ hours, title, isNow }: { hours: Hour[]; title: string; isNow: boolean }) {
  const { t, f } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const step = Math.max(MIN_STEP, width / hours.length);
  const temps = hours.map((hour) => hour.temp);
  const max = Math.max(...temps);
  const min = Math.min(...temps);
  // При ровной температуре не растягиваем полградуса на всю высоту графика.
  const range = Math.max(4, max - min);
  const y = (temp: number) =>
    TOP + ((max - temp) / range) * (CHART - TOP - BOTTOM) + ((1 - (max - min) / range) * 20) / 2;
  const points = hours.map((hour, i) => [step * (i + 0.5), y(hour.temp)] as const);
  const line = points.reduce((path, [px, py], i) => {
    if (i === 0) return `M${px} ${py}`;
    const [qx, qy] = points[i - 1];
    const middle = (qx + px) / 2;
    return `${path}C${middle} ${qy} ${middle} ${py} ${px} ${py}`;
  }, "");

  return (
    <div
      ref={ref}
      tabIndex={0}
      role="group"
      aria-label={title}
      className="-mx-5 overflow-x-auto overscroll-x-contain px-5 pb-3 sm:mx-0 sm:px-0"
    >
      <div className="relative" style={{ width: step * hours.length }}>
        <svg
          aria-hidden
          width={step * hours.length}
          height={CHART}
          className="pointer-events-none absolute left-0 top-[4.75rem]"
        >
          <defs>
            <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(max)} y2={y(min) + 0.1}>
              <stop offset="0" stopColor={tempColor(max)} />
              <stop offset="1" stopColor={tempColor(min)} />
            </linearGradient>
          </defs>
          <path d={line} fill="none" stroke={`url(#${gradientId})`} strokeWidth={3.5} strokeLinecap="round" />
        </svg>

        <ol className="flex">
          {hours.map((hour, i) => {
            const midnight = i > 0 && hour.time.endsWith("00:00");
            return (
              <li
                key={hour.time}
                style={{ width: step }}
                className={cn("shrink-0 text-center", midnight && "border-l border-line")}
              >
                <span className="block h-6 text-sm whitespace-nowrap text-muted">
                  {isNow && i === 0 ? (
                    <span className="font-semibold text-ink">{t.now}</span>
                  ) : midnight ? (
                    <span className="font-medium text-ink">
                      {capitalize(f.date(hour.time.slice(0, 10), { weekday: "short" })).replace(".", "")}{" "}
                      {Number(hour.time.slice(8, 10))}
                    </span>
                  ) : (
                    f.time(hour.time)
                  )}
                </span>
                <WeatherIcon
                  condition={hour.condition}
                  night={!hour.isDay}
                  size={34}
                  className="mx-auto mt-2"
                />
                <span className="sr-only">{t.cond[hour.condition]}, </span>
                <span className="relative mt-2.5 block" style={{ height: CHART }}>
                  <span
                    className="absolute inset-x-0 font-display text-2xl leading-none font-medium"
                    style={{ top: y(hour.temp) - 32 }}
                  >
                    {f.temp(hour.temp)}
                  </span>
                </span>
                <span className="mt-1 flex h-9 flex-col justify-end">
                  {hour.precipMm >= 0.05 && (
                    <>
                      <span className="block text-xs whitespace-nowrap text-wet">
                        {f.mm(hour.precipMm)}
                      </span>
                      <span
                        aria-hidden
                        className="mx-auto mt-1 block w-[60%] rounded-t-sm bg-wet"
                        style={{ height: Math.max(3, 18 * Math.min(1, Math.sqrt(hour.precipMm / 6))) }}
                      />
                    </>
                  )}
                </span>
                <span className="block border-t border-line pt-1.5 text-sm text-muted">
                  {hour.probability != null && (
                    <>
                      <span className="sr-only">{t.chance}: </span>
                      {f.percent(hour.probability)}
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
