import { capitalize } from "../lib/format";
import { precipOf, type Day } from "../lib/types";
import { useApp, useMediaQuery } from "../state";
import { cn } from "../utils/cn";
import { isWeekend } from "./TenDays";
import { WeatherIcon } from "./WeatherIcon";

export function Month({
  days,
  today,
  selected,
  onSelect,
}: {
  days: Day[];
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const { t, f } = useApp();
  const wide = useMediaQuery("(min-width: 700px)");
  const offset = (new Date(`${days[0].date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const warmest = days.reduce((a, b) => (b.tmax > a.tmax ? b : a));
  const coldest = days.reduce((a, b) => (b.tmin < a.tmin ? b : a));
  const wet = days.filter((day) => precipOf(day.condition).kind !== "none").length;
  const short = (day: Day) => f.date(day.date, { day: "numeric", month: "long" });

  return (
    <>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3">
        <Fact label={t.warmest} value={f.temp(warmest.tmax)} note={short(warmest)} />
        <Fact label={t.coldest} value={f.temp(coldest.tmin)} note={short(coldest)} />
        <Fact label={t.wetDays} value={String(wet)} />
      </dl>

      <div aria-hidden className="mb-2 grid grid-cols-7 gap-1 text-sm text-muted sm:gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          // 1 января 2024 года — понедельник
          <span key={i} className={cn("text-center sm:px-3 sm:text-left", i > 4 && "text-warm")}>
            {capitalize(f.date(`2024-01-0${i + 1}`, { weekday: "short" }))}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {days.map((day, i) => {
          const active = day.date === selected;
          const trend = day.source === "trend";
          const first = i === 0 || day.date.endsWith("-01");
          return (
            <li key={day.date} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}>
              <button
                type="button"
                aria-pressed={active}
                aria-current={day.date === today ? "date" : undefined}
                onClick={() => onSelect(day.date)}
                className={cn(
                  "flex h-full w-full flex-col items-center rounded-xl border px-0.5 py-2 transition-colors sm:items-stretch sm:px-3 sm:py-2.5",
                  trend ? "border-dashed border-line" : "border-transparent bg-tint",
                  active
                    ? "border-solid border-accent bg-raised shadow-[inset_0_0_0_1px_var(--accent)]"
                    : "hover:border-accent",
                )}
              >
                <span className="flex w-full flex-col items-center gap-1 sm:flex-row sm:items-start sm:justify-between">
                  <span
                    className={cn(
                      "text-sm whitespace-nowrap",
                      isWeekend(day.date) ? "text-warm" : "text-muted",
                      day.date === today && "font-semibold text-ink",
                    )}
                  >
                    <span className="sr-only">{f.date(day.date, { weekday: "long" })} </span>
                    {f.date(day.date, first && wide ? { day: "numeric", month: "short" } : { day: "numeric" })}
                  </span>
                  <WeatherIcon condition={day.condition} size={wide ? 38 : 28} />
                  <span className="sr-only">{t.cond[day.condition]}</span>
                </span>
                <span className="mt-1 flex w-full flex-col items-center sm:mt-2 sm:flex-row sm:items-baseline sm:gap-2">
                  <span className="font-display text-2xl leading-none font-medium sm:text-[1.75rem]">
                    {f.temp(day.tmax)}
                  </span>
                  <span className="mt-0.5 font-display text-xl leading-none text-muted sm:mt-0">
                    {f.temp(day.tmin)}
                  </span>
                  {day.probability != null && (
                    <span
                      className={cn(
                        "mt-1.5 text-xs sm:mt-0 sm:ml-auto sm:text-sm",
                        day.probability >= 30 ? "font-medium text-wet" : "text-muted",
                      )}
                    >
                      <span className="sr-only">{t.chance}: </span>
                      {f.percent(day.probability)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {days.some((day) => day.source === "trend") && (
        <p className="mt-5 max-w-[70ch] text-[0.9375rem] leading-relaxed text-muted">{t.trendNote}</p>
      )}
    </>
  );
}

const Fact = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="flex items-baseline gap-2">
      <span className="font-display text-3xl leading-tight font-medium">{value}</span>
      {note && <span className="text-[0.9375rem]">{note}</span>}
    </dd>
  </div>
);
