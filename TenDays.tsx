import { tempColor } from "../lib/format";
import type { Day } from "../lib/types";
import { useApp, useMediaQuery } from "../state";
import { cn } from "../utils/cn";
import { WeatherIcon } from "./WeatherIcon";

export const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

interface Props {
  days: Day[];
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}

/** Десять дней на одной температурной шкале: столбцы на широком экране, строки на узком. */
export function TenDays({ days, today, selected, onSelect }: Props) {
  const { t, f } = useApp();
  const wide = useMediaQuery("(min-width: 860px)");
  const low = Math.min(...days.map((day) => day.tmin));
  const high = Math.max(...days.map((day) => day.tmax));
  const span = Math.max(1, high - low);

  return (
    <ol className={wide ? "grid grid-cols-10 gap-1" : "divide-y divide-line"}>
      {days.map((day) => {
        const active = day.date === selected;
        const start = ((high - day.tmax) / span) * 100;
        const end = ((day.tmin - low) / span) * 100;
        const name = f.relative(day.date, today) ?? f.date(day.date, { weekday: wide ? "short" : "long" });
        const date = f.date(day.date, { day: "numeric", month: "short" });
        const chance = day.probability != null && (
          <span className={cn("text-sm", day.probability >= 30 ? "font-medium text-wet" : "text-muted")}>
            <span className="sr-only">{t.chance}: </span>
            {f.percent(day.probability)}
          </span>
        );

        return (
          <li key={day.date}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(day.date)}
              className={cn(
                "w-full rounded-2xl transition-colors",
                wide
                  ? "flex flex-col items-center px-1 py-4"
                  : "-mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[minmax(0,1.25fr)_2.25rem_2.75rem_minmax(0,1.6fr)] items-center gap-2 rounded-xl px-3 py-2.5 text-left",
                active ? "bg-raised shadow-[inset_0_0_0_2px_var(--accent)]" : "hover:bg-tint",
              )}
            >
              <span className={cn("block min-w-0", wide && "text-center")}>
                <span
                  className={cn(
                    "block truncate font-medium",
                    !wide && "first-letter:uppercase",
                    isWeekend(day.date) && "text-warm",
                  )}
                >
                  {name}
                </span>
                <span className="block text-sm whitespace-nowrap text-muted">{date}</span>
              </span>
              <span className={wide ? "mt-3" : ""}>
                <WeatherIcon condition={day.condition} size={wide ? 44 : 36} />
                <span className="sr-only">{t.cond[day.condition]}</span>
              </span>

              {wide ? (
                <>
                  <span className="relative mt-3 block h-44 w-full">
                    <span
                      className="absolute inset-x-0 flex flex-col items-center"
                      style={{ top: `${start * 0.68}%`, bottom: `${end * 0.68}%` }}
                    >
                      <span className="font-display text-[1.75rem] leading-none font-medium">
                        {f.temp(day.tmax)}
                      </span>
                      <span
                        className="my-1 min-h-1.5 w-2.5 flex-1 rounded-full"
                        style={{
                          background: `linear-gradient(${tempColor(day.tmax)}, ${tempColor(day.tmin)})`,
                        }}
                      />
                      <span className="font-display text-[1.375rem] leading-none text-muted">
                        {f.temp(day.tmin)}
                      </span>
                    </span>
                  </span>
                  <span className="mt-3 flex flex-col items-center">
                    {chance}
                    <span className="text-sm text-muted">
                      {day.precipMm ? f.mm(day.precipMm) : "—"}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-center">{chance}</span>
                  <span className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-1.5">
                    <span className="text-right font-display text-2xl leading-none text-muted">
                      {f.temp(day.tmin)}
                    </span>
                    <span className="relative h-1.5 rounded-full bg-tint">
                      <span
                        className="absolute inset-y-0 min-w-1.5 rounded-full"
                        style={{
                          left: `${end}%`,
                          right: `${start}%`,
                          background: `linear-gradient(90deg, ${tempColor(day.tmin)}, ${tempColor(day.tmax)})`,
                        }}
                      />
                    </span>
                    <span className="font-display text-2xl leading-none font-medium">
                      {f.temp(day.tmax)}
                    </span>
                  </span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
