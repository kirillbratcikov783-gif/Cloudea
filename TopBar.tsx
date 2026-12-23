import { Search, Settings2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { City } from "../lib/types";
import { useApp } from "../state";
import { cn } from "../utils/cn";

export function TopBar({
  cities,
  activeId,
  temps,
  onSelect,
  onSearch,
  onSettings,
}: {
  cities: City[];
  activeId: string | null;
  temps: Record<string, number>;
  onSelect: (city: City) => void;
  onSearch: () => void;
  onSettings: () => void;
}) {
  const { t, f, labelOf } = useApp();
  const listRef = useRef<HTMLUListElement>(null);

  // Прокручиваем только сам список: scrollIntoView сдвинул бы и страницу.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>("[aria-current]")?.parentElement;
    if (!list || !item) return;
    const left = item.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + item.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: left - 24 });
    }
  }, [activeId, cities]);

  return (
    <header className="flex items-center gap-2 pt-3 sm:pt-5">
      <nav aria-label={t.myCities} className="min-w-0 flex-1">
        <ul ref={listRef} className="no-scrollbar -ml-1 flex gap-1 overflow-x-auto p-1">
          {cities.map((city) => {
            const active = city.id === activeId;
            return (
              <li key={city.id} className="shrink-0">
                <button
                  type="button"
                  aria-current={active || undefined}
                  data-calm
                  onClick={() => onSelect(city)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.9375rem] transition-colors",
                    active ? "bg-white text-[#13202a]" : "text-white hover:bg-white/15",
                  )}
                >
                  {labelOf(city).name}
                  {temps[city.id] != null && (
                    <span className={active ? "text-[#52636f]" : "text-white/80"}>
                      {f.temp(temps[city.id])}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <button
        type="button"
        onClick={onSearch}
        aria-label={t.findCity}
        aria-keyshortcuts="/"
        data-calm
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-white transition-colors hover:bg-white/15 sm:px-4"
      >
        <Search size={20} aria-hidden />
        <span className="hidden sm:inline">{t.findCity}</span>
      </button>
      <button
        type="button"
        onClick={onSettings}
        aria-label={t.settings}
        data-calm
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-white transition-colors hover:bg-white/15 lg:px-4"
      >
        <Settings2 size={20} aria-hidden />
        <span className="hidden lg:inline">{t.settings}</span>
      </button>
    </header>
  );
}
