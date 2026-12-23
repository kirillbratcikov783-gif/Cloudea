import { LANGUAGES, type Lang } from "../i18n";

export type TempUnit = "c" | "f";
export type WindUnit = "ms" | "kmh" | "mph";
export type PressureUnit = "mmhg" | "hpa";
export type Theme = "auto" | "light" | "dark";

export interface Settings {
  lang: Lang;
  temp: TempUnit;
  wind: WindUnit;
  pressure: PressureUnit;
  theme: Theme;
  effects: boolean;
  yandexProxy: string;
}

export interface Formatter {
  temp: (celsius: number) => string;
  wind: (ms: number) => string;
  windDir: (degrees: number) => string;
  pressure: (hpa: number) => string;
  mm: (value: number) => string;
  percent: (value: number) => string;
  date: (date: string, options: Intl.DateTimeFormatOptions) => string;
  time: (local: string) => string;
  /** «сегодня» / «завтра» или null для остальных дат */
  relative: (date: string, today: string) => string | null;
}

/** В Chromium нет казахской локали для дат, поэтому названия храним сами. */
const KK = {
  days: ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"],
  daysShort: ["жс", "дс", "сс", "ср", "бс", "жм", "сб"],
  months: [
    "қаңтар",
    "ақпан",
    "наурыз",
    "сәуір",
    "мамыр",
    "маусым",
    "шілде",
    "тамыз",
    "қыркүйек",
    "қазан",
    "қараша",
    "желтоқсан",
  ],
  monthsShort: ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"],
  relative: ["бүгін", "ертең"],
};

function kazakhDate(date: Date, { weekday, day, month }: Intl.DateTimeFormatOptions): string {
  const dayName = (weekday === "long" ? KK.days : KK.daysShort)[date.getUTCDay()];
  const monthName = (month === "long" ? KK.months : KK.monthsShort)[date.getUTCMonth()];
  const dayMonth = [day && date.getUTCDate(), month && monthName].filter(Boolean).join(" ");
  return [weekday && dayName, dayMonth].filter(Boolean).join(", ");
}

const WIND_FACTOR: Record<WindUnit, number> = { ms: 1, kmh: 3.6, mph: 2.23694 };

export const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export function createFormatter(settings: Settings): Formatter {
  const { locale, dict, plus } = LANGUAGES[settings.lang];
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const decimal = new Intl.NumberFormat(settings.lang === "kk" ? "ru-RU" : locale, {
    maximumFractionDigits: 1,
  });

  return {
    temp(celsius) {
      const value = Math.round(settings.temp === "f" ? celsius * 1.8 + 32 : celsius);
      if (value < 0) return `−${-value}°`;
      const sign = plus && value > 0 && settings.temp === "c" ? "+" : "";
      return `${sign}${Math.abs(value)}°`;
    },
    wind: (ms) => `${Math.round(ms * WIND_FACTOR[settings.wind])} ${dict[settings.wind]}`,
    windDir: (degrees) => dict.dirs[Math.round((((degrees % 360) + 360) % 360) / 45) % 8],
    pressure: (hpa) =>
      `${Math.round(settings.pressure === "mmhg" ? hpa * 0.750062 : hpa)} ${dict[settings.pressure]}`,
    mm: (value) => `${decimal.format(value)} ${dict.mm}`,
    percent: (value) => `${Math.round(value)}%`,
    date(date, options) {
      const value = new Date(`${date}T00:00:00Z`);
      if (settings.lang === "kk") return kazakhDate(value, options);
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(value);
    },
    time: (local) => local.slice(11, 16),
    relative(date, today) {
      const diff = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
      if (diff !== 0 && diff !== 1) return null;
      return capitalize(settings.lang === "kk" ? KK.relative[diff] : relative.format(diff, "day"));
    },
  };
}

/** Местное время города в виде YYYY-MM-DDTHH:mm. */
export function localNow(utcOffset: number, timestamp = Date.now()): string {
  return new Date(timestamp + utcOffset * 1000).toISOString().slice(0, 16);
}

const SCALE: [number, [number, number, number]][] = [
  [-30, [112, 88, 190]],
  [-18, [74, 104, 206]],
  [-8, [70, 146, 220]],
  [0, [92, 184, 208]],
  [8, [112, 188, 146]],
  [16, [206, 186, 72]],
  [24, [232, 148, 56]],
  [32, [220, 88, 52]],
  [40, [178, 44, 62]],
];

/** Цвет температуры (°C) на шкале от мороза к жаре. */
export function tempColor(celsius: number): string {
  if (celsius <= SCALE[0][0]) return `rgb(${SCALE[0][1].join(" ")})`;
  for (let i = 1; i < SCALE.length; i += 1) {
    const [end, to] = SCALE[i];
    if (celsius > end) continue;
    const [start, from] = SCALE[i - 1];
    const k = (celsius - start) / (end - start);
    return `rgb(${from.map((v, j) => Math.round(v + (to[j] - v) * k)).join(" ")})`;
  }
  return `rgb(${SCALE[SCALE.length - 1][1].join(" ")})`;
}
