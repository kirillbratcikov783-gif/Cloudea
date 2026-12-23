import { getJson } from "./openMeteo";
import type { City } from "./types";

const GEOCODING = "https://geocoding-api.open-meteo.com/v1";
const REVERSE = "https://api.bigdatacloud.net/data/reverse-geocode-client";

export interface Label {
  name: string;
  region: string;
}

interface Place {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  feature_code?: string;
  timezone?: string;
  population?: number;
  country?: string;
  admin1?: string;
}

/** Популярные города. Названия подтягиваются на языке интерфейса по id GeoNames. */
export const POPULAR: City[] = [
  { id: "524901", lat: 55.75204, lon: 37.61781, name: "Moscow", region: "Russia" },
  { id: "498817", lat: 59.93863, lon: 30.31413, name: "Saint Petersburg", region: "Russia" },
  { id: "1496747", lat: 55.02259, lon: 82.93175, name: "Novosibirsk", region: "Russia" },
  { id: "1486209", lat: 56.85733, lon: 60.61529, name: "Yekaterinburg", region: "Russia" },
  { id: "551487", lat: 55.78874, lon: 49.12214, name: "Kazan", region: "Russia" },
  { id: "1526384", lat: 43.25249, lon: 76.9115, name: "Almaty", region: "Kazakhstan" },
  { id: "745044", lat: 41.01384, lon: 28.94966, name: "Istanbul", region: "Türkiye" },
  { id: "292223", lat: 25.07725, lon: 55.30927, name: "Dubai", region: "UAE" },
  { id: "2643743", lat: 51.50853, lon: -0.12574, name: "London", region: "United Kingdom" },
  { id: "1850147", lat: 35.6895, lon: 139.69171, name: "Tokyo", region: "Japan" },
];

function labelOf(place: Place): Label {
  const parts = [place.admin1, place.country].filter(
    (part): part is string => Boolean(part) && part !== place.name,
  );
  return { name: place.name, region: parts.join(", ") };
}

const toCity = (place: Place): City => ({
  id: String(place.id),
  lat: place.latitude,
  lon: place.longitude,
  ...labelOf(place),
});

async function search(query: string, lang: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ name: query, count: "20", language: lang });
  const r = await getJson<{ results?: Place[] }>(`${GEOCODING}/search?${params}`, signal);
  // PPL* — населённые пункты; страны, горы и аэропорты в поиске не нужны.
  return (r.results ?? []).filter((place) => place.feature_code?.startsWith("PPL"));
}

export async function searchCities(
  query: string,
  lang: string,
  signal?: AbortSignal,
): Promise<City[]> {
  return (await search(query, lang, signal)).slice(0, 8).map(toCity);
}

async function reverse(lat: number, lon: number, lang: string): Promise<Label> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    localityLanguage: lang,
  });
  const r = await getJson<{
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryName?: string;
  }>(`${REVERSE}?${params}`);
  const name = r.city || r.locality || r.principalSubdivision || `${lat}, ${lon}`;
  const region = [r.principalSubdivision, r.countryName]
    .filter((part) => part && part !== name)
    .join(", ");
  return { name, region };
}

/** Название уже выбранного города на другом языке. */
export async function fetchLabel(city: City, lang: string): Promise<Label> {
  if (city.id.startsWith("geo:")) return reverse(city.lat, city.lon, lang);
  return labelOf(await getJson<Place>(`${GEOCODING}/get?id=${city.id}&language=${lang}`));
}

export async function locate(lang: string): Promise<City> {
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) reject(new Error("Geolocation unavailable"));
    else navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10_000 });
  });
  const lat = Number(position.coords.latitude.toFixed(2));
  const lon = Number(position.coords.longitude.toFixed(2));
  const label = await reverse(lat, lon, lang).catch(() => ({ name: `${lat}, ${lon}`, region: "" }));
  return { id: `geo:${lat},${lon}`, lat, lon, ...label };
}

/** Первый визит: угадываем город по часовому поясу, не спрашивая разрешений. */
export async function guessCity(lang: string): Promise<City> {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const name = zone.split("/").pop()?.replace(/_/g, " ");
  if (!zone.includes("/") || !name) return POPULAR[0];
  try {
    const places = await search(name, lang, AbortSignal.timeout(3000));
    const match = places
      .filter((place) => place.timezone === zone)
      .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
    return match ? toCity(match) : POPULAR[0];
  } catch {
    return POPULAR[0];
  }
}
