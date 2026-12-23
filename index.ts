import { ru, type Dictionary } from "./ru";
import { kk, tr, uk } from "./slavicTurkic";
import { de, en, es, fr, zh } from "./western";

export type { Dictionary };
export type Lang = "ru" | "en" | "kk" | "uk" | "de" | "fr" | "es" | "tr" | "zh";

interface Language {
  /** Название языка на нём самом */
  label: string;
  /** Локаль для дат. en-GB: 24 часа и неделя с понедельника. */
  locale: string;
  dict: Dictionary;
  /** В этих языках принято писать «+3°» */
  plus: boolean;
}

export const LANGUAGES: Record<Lang, Language> = {
  ru: { label: "Русский", locale: "ru-RU", dict: ru, plus: true },
  en: { label: "English", locale: "en-GB", dict: en, plus: false },
  kk: { label: "Қазақша", locale: "kk-KZ", dict: kk, plus: true },
  uk: { label: "Українська", locale: "uk-UA", dict: uk, plus: true },
  de: { label: "Deutsch", locale: "de-DE", dict: de, plus: false },
  fr: { label: "Français", locale: "fr-FR", dict: fr, plus: false },
  es: { label: "Español", locale: "es-ES", dict: es, plus: false },
  tr: { label: "Türkçe", locale: "tr-TR", dict: tr, plus: false },
  zh: { label: "中文", locale: "zh-CN", dict: zh, plus: false },
};

export function detectLang(): Lang {
  for (const tag of navigator.languages ?? []) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code in LANGUAGES) return code as Lang;
  }
  return "ru";
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}
