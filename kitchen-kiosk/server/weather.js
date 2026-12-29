// Open-Meteo metric weather client with 15-minute in-memory cache

const weatherCache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const WMO_MAP = {
  0: { label: 'בהיר · Clear', icon: 'sun' },
  1: { label: 'בהיר ברובו · Mostly Clear', icon: 'sun' },
  2: { label: 'מעונן חלקית · Partly Cloudy', icon: 'cloud-sun' },
  3: { label: 'מעונן · Cloudy', icon: 'cloud' },
  45: { label: 'ערפל · Fog', icon: 'cloud-fog' },
  48: { label: 'ערפל כבד · Dense Fog', icon: 'cloud-fog' },
  51: { label: 'טפטוף קל · Light Drizzle', icon: 'drizzle' },
  53: { label: 'טפטוף · Drizzle', icon: 'drizzle' },
  55: { label: 'טפטוף חזק · Heavy Drizzle', icon: 'drizzle' },
  61: { label: 'גשם קל · Light Rain', icon: 'rain' },
  63: { label: 'גשם · Rain', icon: 'rain' },
  65: { label: 'גשם חזק · Heavy Rain', icon: 'rain' },
  71: { label: 'שלג קל · Light Snow', icon: 'snow' },
  73: { label: 'שלג · Snow', icon: 'snow' },
  80: { label: 'ממטרים קלים · Showers', icon: 'rain' },
  81: { label: 'ממטרים · Showers', icon: 'rain' },
  82: { label: 'ממטרים חזקים · Heavy Showers', icon: 'rain' },
  95: { label: 'סופת רעמים · Thunderstorm', icon: 'storm' }
};

function decodeWmo(code) {
  return WMO_MAP[code] || { label: 'נעים · Fair', icon: 'cloud-sun' };
}

export async function getWeather(lat = 32.0853, lon = 34.7818, city = 'Tel Aviv') {
  const key = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) {
    return { ...hit.data, city };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&hourly=temperature_2m,weather_code,precipitation_probability` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=auto&forecast_days=5`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`Weather HTTP ${resp.status}`);
    const json = await resp.json();

    const currentWmo = decodeWmo(json.current?.weather_code ?? 0);
    const nowIsoHour = new Date().toISOString().slice(0, 13);
    const hourlyTimes = json.hourly?.time || [];
    const startIdx = Math.max(
      0,
      hourlyTimes.findIndex((t) => t.slice(0, 13) >= nowIsoHour)
    );

    const hourly = hourlyTimes.slice(startIdx, startIdx + 8).map((t, idx) => {
      const i = startIdx + idx;
      const w = decodeWmo(json.hourly?.weather_code?.[i] ?? 0);
      return {
        time: t.slice(11, 16),
        temp: Math.round(json.hourly?.temperature_2m?.[i] ?? 0),
        rainChance: json.hourly?.precipitation_probability?.[i] ?? 0,
        icon: w.icon
      };
    });

    const daily = (json.daily?.time || []).map((date, i) => {
      const w = decodeWmo(json.daily?.weather_code?.[i] ?? 0);
      return {
        date,
        max: Math.round(json.daily?.temperature_2m_max?.[i] ?? 0),
        min: Math.round(json.daily?.temperature_2m_min?.[i] ?? 0),
        rainChance: json.daily?.precipitation_probability_max?.[i] ?? 0,
        icon: w.icon,
        label: w.label
      };
    });

    const data = {
      city,
      fetchedAt: Date.now(),
      current: {
        temp: Math.round(json.current?.temperature_2m ?? 21),
        feelsLike: Math.round(json.current?.apparent_temperature ?? 21),
        humidity: Math.round(json.current?.relative_humidity_2m ?? 50),
        windKmh: Math.round(json.current?.wind_speed_10m ?? 10),
        icon: currentWmo.icon,
        label: currentWmo.label
      },
      hourly,
      daily
    };

    weatherCache.set(key, { fetchedAt: Date.now(), data });
    return data;
  } catch {
    // Graceful offline fallback
    return {
      city,
      offline: true,
      fetchedAt: Date.now(),
      current: {
        temp: 21,
        feelsLike: 21,
        humidity: 55,
        windKmh: 12,
        icon: 'cloud-sun',
        label: 'מעונן חלקית · Offline'
      },
      hourly: [],
      daily: []
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchCity(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    q
  )}&count=6&language=en&format=json`;
  const resp = await fetch(url);
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.results || []).map((r) => ({
    name: r.name,
    country: r.country || '',
    admin1: r.admin1 || '',
    lat: r.latitude,
    lon: r.longitude
  }));
}
