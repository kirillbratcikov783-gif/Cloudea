import { coverOf, precipOf, type Condition, type Day, type Forecast } from "../lib/types";
import type { Phase, SceneSpec } from "./palette";

const SYNODIC_MONTH = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const TWILIGHT = 40;

const moonPhase = (timestamp: number) =>
  ((((timestamp - NEW_MOON) / 86_400_000) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH /
  SYNODIC_MONTH;

const minutes = (local: string) => Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));

/** Составляющая ветра поперёк экрана: западный ветер несёт осадки вправо. */
const crosswind = (ms: number, degrees: number | null) =>
  degrees == null ? ms * 0.5 : -Math.sin((degrees * Math.PI) / 180) * ms;

export function makeScene(
  forecast: Forecast,
  day: Day | null,
  localTime: string,
  preview: Condition | null,
  effects: boolean,
): SceneSpec {
  const condition = preview ?? day?.condition ?? forecast.now.condition;
  const wind = day
    ? crosswind(day.windMs, day.windDeg)
    : crosswind(forecast.now.windMs, forecast.now.windDeg);

  let phase: Phase = "day";
  let sun = 0.6;
  if (!day) {
    phase = forecast.now.isDay ? "day" : "night";
    const { sunrise, sunset } = forecast.days[0];
    if (sunrise && sunset && sunrise.slice(0, 10) === sunset.slice(0, 10)) {
      const now = minutes(localTime);
      const rise = minutes(sunrise);
      const set = minutes(sunset);
      // В полярный день и ночь восход и закат совпадают: там верим флагу isDay.
      if (set - rise > 60) {
        sun = (now - rise) / (set - rise);
        if (Math.abs(now - rise) < TWILIGHT) phase = "dawn";
        else if (Math.abs(now - set) < TWILIGHT) phase = "dusk";
      }
    }
  }

  return {
    phase,
    sun,
    moon: moonPhase(day ? Date.parse(day.date) : Date.now()),
    cover: coverOf(condition),
    fog: condition === "fog",
    precip: effects ? precipOf(condition) : { kind: "none", level: 0, thunder: false },
    wind,
  };
}
