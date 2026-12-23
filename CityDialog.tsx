import { LocateFixed, Search, X } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { fill } from "../i18n";
import { locate, POPULAR, searchCities } from "../lib/geo";
import type { City } from "../lib/types";
import { useApp } from "../state";
import { cn } from "../utils/cn";
import { Dialog } from "./Dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  cities: City[];
  activeId: string | null;
  temps: Record<string, number>;
  onSelect: (city: City) => void;
  onRemove: (id: string) => void;
  ensureLabels: (cities: City[]) => void;
}

export function CityDialog({ open, onClose, ...rest }: Props) {
  const { t } = useApp();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.findCity}
      className="m-0 h-dvh max-h-none w-full max-w-none sm:mx-auto sm:mt-[9vh] sm:h-auto sm:max-h-[78vh] sm:max-w-xl sm:rounded-2xl open:flex"
    >
      <CitySearch onClose={onClose} {...rest} />
    </Dialog>
  );
}

type Results = { query: string; items: City[]; failed: boolean };

function CitySearch({
  onClose,
  cities,
  activeId,
  temps,
  onSelect,
  onRemove,
  ensureLabels,
}: Omit<Props, "open">) {
  const { t, f, settings, labelOf } = useApp();
  const listId = useId();
  const [text, setText] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [cursor, setCursor] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationFailed, setLocationFailed] = useState(false);

  const query = text.trim();
  const searching = query.length >= 2;

  useEffect(() => ensureLabels(POPULAR), [ensureLabels]);

  useEffect(() => {
    if (query.length < 2) {
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchCities(query, settings.lang, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setResults({ query, items, failed: false });
          setCursor(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults({ query, items: [], failed: true });
        });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, settings.lang]);

  const pick = (city: City) => {
    onSelect(city);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const items = results?.items ?? [];
    if (!searching || items.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setCursor((c) => (c + step + items.length) % items.length);
    } else if (event.key === "Enter" && results?.query === query) {
      event.preventDefault();
      pick(items[cursor]);
    }
  };

  const findMe = async () => {
    setLocating(true);
    setLocationFailed(false);
    try {
      pick(await locate(settings.lang));
    } catch {
      setLocationFailed(true);
      setLocating(false);
    }
  };

  const suggestions = POPULAR.filter((city) => !cities.some((saved) => saved.id === city.id));

  return (
    <>
      <div className="shrink-0 px-5 pt-3 pb-4 sm:px-6">
        <label className="flex h-13 items-center gap-3 rounded-xl border border-line bg-ground px-4 focus-within:border-accent focus-within:outline-2 focus-within:outline-accent">
          <Search size={20} className="shrink-0 text-muted" aria-hidden />
          <input
            data-autofocus
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={searching}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              searching && results?.items.length ? `${listId}-${cursor}` : undefined
            }
            aria-label={t.cityPlaceholder}
            placeholder={t.cityPlaceholder}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-5 sm:px-3">
        {searching ? (
          <>
            <ul id={listId} role="listbox" aria-label={t.findCity}>
              {results?.items.map((city, i) => (
                <li
                  key={city.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === cursor}
                  onMouseMove={() => setCursor(i)}
                  onClick={() => pick(city)}
                  className={cn(
                    "cursor-pointer rounded-xl px-3 py-2.5",
                    i === cursor && "bg-tint",
                  )}
                >
                  <CityLine name={city.name} region={city.region} />
                </li>
              ))}
            </ul>
            {results && results.items.length === 0 && (
              <p role="status" className="px-3 py-3 text-muted">
                {results.failed ? t.searchFailed : t.nothingFound}
              </p>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={findMe}
              disabled={locating}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium text-accent transition-colors hover:bg-tint"
            >
              <LocateFixed size={20} aria-hidden />
              {locating ? t.locating : t.myLocation}
            </button>
            {locationFailed && (
              <p role="alert" className="px-3 pb-2 text-warm">
                {t.locationDenied}
              </p>
            )}

            {cities.length > 0 && <GroupTitle>{t.myCities}</GroupTitle>}
            <ul>
              {cities.map((city) => {
                const label = labelOf(city);
                return (
                  <li
                    key={city.id}
                    className="flex items-center rounded-xl transition-colors hover:bg-tint"
                  >
                    <button
                      type="button"
                      onClick={() => pick(city)}
                      aria-current={city.id === activeId || undefined}
                      className="flex min-w-0 flex-1 items-center gap-4 rounded-xl px-3 py-2.5 text-left"
                    >
                      <CityLine {...label} strong={city.id === activeId} />
                      {temps[city.id] != null && (
                        <span className="ml-auto font-display text-2xl leading-none font-medium">
                          {f.temp(temps[city.id])}
                        </span>
                      )}
                    </button>
                    {cities.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemove(city.id)}
                        aria-label={fill(t.removeCity, { city: label.name })}
                        className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-warm"
                      >
                        <X size={18} aria-hidden />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            {suggestions.length > 0 && <GroupTitle>{t.popular}</GroupTitle>}
            <ul className="flex flex-wrap gap-2 px-3 pt-1">
              {suggestions.map((city) => (
                <li key={city.id}>
                  <button
                    type="button"
                    onClick={() => pick(city)}
                    className="min-h-11 rounded-full border border-line px-4 transition-colors hover:border-accent hover:text-accent"
                  >
                    {labelOf(city).name}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

const GroupTitle = ({ children }: { children: string }) => (
  <h3 className="px-3 pt-5 pb-1.5 text-sm text-muted">{children}</h3>
);

const CityLine = ({ name, region, strong }: { name: string; region: string; strong?: boolean }) => (
  <span className="block min-w-0">
    <span className={cn("block truncate", strong ? "font-semibold" : "font-medium")}>{name}</span>
    {region && <span className="block truncate text-sm text-muted">{region}</span>}
  </span>
);
