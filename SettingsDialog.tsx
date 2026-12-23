import { Check, Copy } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import proxyCode from "../../proxy/yandex-worker.js?raw";
import { LANGUAGES, type Lang } from "../i18n";
import type { City, Condition } from "../lib/types";
import { fetchYandex } from "../lib/yandex";
import { useApp } from "../state";
import { cn } from "../utils/cn";
import { Dialog } from "./Dialog";
import { WeatherIcon } from "./WeatherIcon";

const EXAMPLES: Condition[] = ["rain", "showers", "light-snow", "heavy-snow", "sleet", "thunder-rain"];

interface Props {
  open: boolean;
  onClose: () => void;
  city: City | null;
  onPreview: (condition: Condition) => void;
}

export function SettingsDialog({ open, onClose, city, onPreview }: Props) {
  const { t, settings, update } = useApp();
  const languages = (Object.keys(LANGUAGES) as Lang[]).map(
    (code) => [code, LANGUAGES[code].label] as [Lang, string],
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.settings}
      className="my-0 mr-0 ml-auto h-dvh max-h-none w-full max-w-none [--dialog-from:translateX(32px)] sm:max-w-md open:flex"
    >
      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 pt-4 pb-10 sm:px-6">
        <Choice
          label={t.language}
          value={settings.lang}
          onChange={(lang) => update({ lang })}
          options={languages}
          langOf={(code) => code}
          className="grid grid-cols-3 gap-2"
        />
        <Choice
          label={t.temperature}
          value={settings.temp}
          onChange={(temp) => update({ temp })}
          options={[
            ["c", "°C"],
            ["f", "°F"],
          ]}
        />
        <Choice
          label={t.wind}
          value={settings.wind}
          onChange={(wind) => update({ wind })}
          options={[
            ["ms", t.ms],
            ["kmh", t.kmh],
            ["mph", t.mph],
          ]}
        />
        <Choice
          label={t.pressure}
          value={settings.pressure}
          onChange={(pressure) => update({ pressure })}
          options={[
            ["mmhg", t.mmhg],
            ["hpa", t.hpa],
          ]}
        />
        <Choice
          label={t.theme}
          value={settings.theme}
          onChange={(theme) => update({ theme })}
          options={[
            ["auto", t.themeAuto],
            ["light", t.themeLight],
            ["dark", t.themeDark],
          ]}
        />
        <div>
          <Choice
            label={t.effects}
            value={settings.effects ? "on" : "off"}
            onChange={(value) => update({ effects: value === "on" })}
            options={[
              ["on", t.on],
              ["off", t.off],
            ]}
          />
          {settings.effects && (
            <>
              <h3 className="mt-4 mb-2 text-sm text-muted">{t.preview}</h3>
              <div className="grid grid-cols-2 gap-2">
                {EXAMPLES.map((condition) => (
                  <button
                    key={condition}
                    type="button"
                    onClick={() => {
                      onPreview(condition);
                      onClose();
                    }}
                    className="flex min-h-12 items-center gap-2 rounded-xl bg-tint px-3 py-2 text-left text-sm leading-tight transition-colors hover:text-accent"
                  >
                    <WeatherIcon condition={condition} size={28} className="shrink-0" />
                    {t.cond[condition]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <YandexSource city={city} />
      </div>
    </Dialog>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  langOf,
  className = "flex flex-wrap gap-2",
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  langOf?: (value: T) => string;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{label}</legend>
      <div className={className}>
        {options.map(([key, text]) => (
          <label
            key={key}
            lang={langOf?.(key)}
            className="grid min-h-11 place-items-center rounded-xl border border-line px-4 py-2 text-center text-[0.9375rem] leading-tight transition-colors hover:border-accent has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={key === value}
              onChange={() => onChange(key)}
              className="sr-only"
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function YandexSource({ city }: { city: City | null }) {
  const { t, settings, update } = useApp();
  const inputId = useId();
  const [url, setUrl] = useState(settings.yandexProxy);
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle");
  const [copy, setCopy] = useState<"idle" | "done" | "error">("idle");
  const connected = Boolean(settings.yandexProxy);

  const connect = async (event: FormEvent) => {
    event.preventDefault();
    if (!city || status === "checking") return;
    setStatus("checking");
    try {
      const address = url.trim();
      const full = /^https?:\/\//.test(address) ? address : `https://${address}`;
      await fetchYandex(full, city);
      update({ yandexProxy: full });
      setUrl(full);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(proxyCode);
      setCopy("done");
    } catch {
      setCopy("error");
    }
  };

  return (
    <section className="border-t border-line pt-6">
      <h3 className="mb-2 font-medium">{t.source}</h3>
      <p className={cn("text-[0.9375rem] leading-relaxed", !connected && "text-muted")}>
        {connected ? t.yxOn : t.yxOff}
      </p>

      {connected ? (
        <button
          type="button"
          onClick={() => {
            update({ yandexProxy: "" });
            setUrl("");
          }}
          className="mt-3 min-h-11 rounded-xl border border-line px-4 transition-colors hover:border-warm hover:text-warm"
        >
          {t.yxDisconnect}
        </button>
      ) : (
        <>
          <details className="mt-3">
            <summary className="flex min-h-11 items-center font-medium text-accent">
              {t.yxHow}
            </summary>
            <div className="space-y-3 pb-2 text-[0.9375rem] leading-relaxed">
              <p>{t.yxWhy}</p>
              <ol className="list-decimal space-y-2 pl-5 marker:text-muted">
                <li>
                  <a
                    href="https://yandex.ru/pogoda/b2b/console/home"
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent underline underline-offset-3"
                  >
                    {t.yxStep1}
                  </a>
                </li>
                <li className="[overflow-wrap:anywhere]">{t.yxStep2}</li>
                <li>{t.yxStep3}</li>
              </ol>
              <button
                type="button"
                onClick={copyCode}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 transition-colors hover:border-accent hover:text-accent"
              >
                {copy === "done" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
                <span aria-live="polite">{copy === "done" ? t.copied : t.copyCode}</span>
              </button>
              {copy === "error" && (
                <p role="alert" className="text-warm">
                  {t.copyFailed}
                </p>
              )}
            </div>
          </details>

          <form onSubmit={connect} className="mt-2">
            <label htmlFor={inputId} className="mb-1.5 block text-sm text-muted">
              {t.yxUrl}
            </label>
            <div className="flex gap-2">
              <input
                id={inputId}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                required
                placeholder="weather.example.workers.dev"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setStatus("idle");
                }}
                aria-invalid={status === "error"}
                aria-describedby={status === "error" ? `${inputId}-error` : undefined}
                className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-ground px-3 text-base placeholder:text-muted focus:border-accent aria-invalid:border-warm"
              />
              <button
                type="submit"
                disabled={status === "checking"}
                className="h-11 shrink-0 rounded-xl bg-accent px-4 font-medium text-on-accent transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {status === "checking" ? t.yxChecking : t.yxConnect}
              </button>
            </div>
            {status === "error" && (
              <p id={`${inputId}-error`} role="alert" className="mt-2 text-sm text-warm">
                {t.yxError}
              </p>
            )}
          </form>
        </>
      )}
    </section>
  );
}
