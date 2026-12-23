/**
 * Прокси к API Яндекс Погоды для Cloudflare Workers.
 *
 * Яндекс не отдаёт CORS-заголовки, а ключ нельзя показывать в браузере,
 * поэтому сайт обращается сюда: GET https://<worker>/?lat=55.75&lon=37.62
 *
 * Переменные воркера:
 *   YANDEX_WEATHER_KEY  секрет, ключ из кабинета Яндекс Погоды (обязательно)
 *   ALLOWED_ORIGIN      адрес вашего сайта, например https://example.com
 *                       (необязательно, по умолчанию разрешены все)
 */

const ENDPOINT = "https://api.weather.yandex.ru/graphql/query";
const CACHE_SECONDS = 600;

// Только поля, доступные на всех тарифах, включая тестовый.
const PART = `minTemperature maxTemperature condition prec precProbability windSpeed windAngle`;
const QUERY = `query Forecast($point: PointInput!) {
  weatherByPoint(request: $point) {
    now {
      temperature feelsLike condition daytime humidity pressure
      windSpeed windGust windAngle
    }
    forecast {
      days(limit: 10) {
        time
        sunriseTime
        sunsetTime
        parts {
          night { ${PART} }
          morning { ${PART} }
          day { ${PART} }
          evening { ${PART} }
        }
        hours { time temperature condition prec precProbability }
      }
    }
  }
}`;

export default {
  async fetch(request, env, ctx) {
    const headers = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      Vary: "Origin",
    };
    const reply = (body, status, extra = {}) =>
      new Response(body, {
        status,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8", ...extra },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "GET") return reply('{"error":"method_not_allowed"}', 405);
    if (!env.YANDEX_WEATHER_KEY) return reply('{"error":"key_missing"}', 500);

    const params = new URL(request.url).searchParams;
    const lat = params.has("lat") ? Number(params.get("lat")) : NaN;
    const lon = params.has("lon") ? Number(params.get("lon")) : NaN;
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
      return reply('{"error":"bad_coordinates"}', 400);
    }

    // Округление до ~1 км: соседние запросы попадают в один кеш и берегут лимит тарифа.
    const point = { lat: Number(lat.toFixed(2)), lon: Number(lon.toFixed(2)) };
    const cacheKey = new Request(`https://cache.local/${point.lat},${point.lon}`);
    const cached = await caches.default.match(cacheKey);
    if (cached) return reply(await cached.text(), 200, { "X-Cache": "HIT" });

    const upstream = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Yandex-Weather-Key": env.YANDEX_WEATHER_KEY,
      },
      body: JSON.stringify({ query: QUERY, variables: { point } }),
    });
    const text = await upstream.text();
    if (!upstream.ok) return reply(text || '{"error":"upstream"}', upstream.status);

    let ok = false;
    try {
      ok = Boolean(JSON.parse(text)?.data?.weatherByPoint);
    } catch {
      // Ответ не JSON: ниже вернётся 502.
    }
    if (!ok) return reply(text, 502);

    ctx.waitUntil(
      caches.default.put(
        cacheKey,
        new Response(text, { headers: { "Cache-Control": `max-age=${CACHE_SECONDS}` } }),
      ),
    );
    return reply(text, 200, { "X-Cache": "MISS" });
  },
};
