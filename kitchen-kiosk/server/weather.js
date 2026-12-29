// Open-Meteo metric weather client with 15-minute in-memory cache + Hebrew/English city search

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

// Built-in instant Israeli cities list (works offline & with Hebrew/English queries)
const LOCAL_CITIES = [
  { name: 'תל אביב', en: 'Tel Aviv', country: 'Israel', admin1: 'Tel Aviv', lat: 32.0853, lon: 34.7818 },
  { name: 'ירושלים', en: 'Jerusalem', country: 'Israel', admin1: 'Jerusalem', lat: 31.7683, lon: 35.2137 },
  { name: 'חיפה', en: 'Haifa', country: 'Israel', admin1: 'Haifa', lat: 32.794, lon: 34.9896 },
  { name: 'ראשון לציון', en: 'Rishon LeZion', country: 'Israel', admin1: 'Center', lat: 31.973, lon: 34.7925 },
  { name: 'פתח תקווה', en: 'Petah Tikva', country: 'Israel', admin1: 'Center', lat: 32.084, lon: 34.8878 },
  { name: 'אשדוד', en: 'Ashdod', country: 'Israel', admin1: 'South', lat: 31.8044, lon: 34.6553 },
  { name: 'נתניה', en: 'Netanya', country: 'Israel', admin1: 'Center', lat: 32.3215, lon: 34.8532 },
  { name: 'באר שבע', en: 'Beer Sheva', country: 'Israel', admin1: 'South', lat: 31.253, lon: 34.7915 },
  { name: 'חולון', en: 'Holon', country: 'Israel', admin1: 'Tel Aviv', lat: 32.0158, lon: 34.7874 },
  { name: 'רמת גן', en: 'Ramat Gan', country: 'Israel', admin1: 'Tel Aviv', lat: 32.068, lon: 34.8248 },
  { name: 'רחובות', en: 'Rehovot', country: 'Israel', admin1: 'Center', lat: 31.8928, lon: 34.8113 },
  { name: 'אשקלון', en: 'Ashkelon', country: 'Israel', admin1: 'South', lat: 31.6688, lon: 34.5743 },
  { name: 'הרצליה', en: 'Herzliya', country: 'Israel', admin1: 'Tel Aviv', lat: 32.1624, lon: 34.8447 },
  { name: 'כפר סבא', en: 'Kfar Saba', country: 'Israel', admin1: 'Center', lat: 32.178, lon: 34.9069 },
  { name: 'רעננה', en: "Ra'anana", country: 'Israel', admin1: 'Center', lat: 32.1848, lon: 34.8713 },
  { name: 'מודיעין', en: "Modi'in", country: 'Israel', admin1: 'Center', lat: 31.8969, lon: 35.0104 },
  { name: 'חדרה', en: 'Hadera', country: 'Israel', admin1: 'Haifa', lat: 32.434, lon: 34.9197 },
  { name: 'בית שמש', en: 'Beit Shemesh', country: 'Israel', admin1: 'Jerusalem', lat: 31.747, lon: 34.9881 },
  { name: 'הוד השרון', en: 'Hod HaSharon', country: 'Israel', admin1: 'Center', lat: 32.15, lon: 34.8833 },
  { name: 'רמת השרון', en: 'Ramat HaSharon', country: 'Israel', admin1: 'Tel Aviv', lat: 32.1461, lon: 34.8394 },
  { name: 'גבעתיים', en: "Giv'atayim", country: 'Israel', admin1: 'Tel Aviv', lat: 32.0717, lon: 34.81 },
  { name: 'קרית אונו', en: 'Kiryat Ono', country: 'Israel', admin1: 'Tel Aviv', lat: 32.0636, lon: 34.8553 },
  { name: 'נס ציונה', en: 'Ness Ziona', country: 'Israel', admin1: 'Center', lat: 31.9293, lon: 34.7987 },
  { name: 'יבנה', en: 'Yavne', country: 'Israel', admin1: 'Center', lat: 31.8781, lon: 34.7398 },
  { name: 'ראש העין', en: 'Rosh HaAyin', country: 'Israel', admin1: 'Center', lat: 32.0956, lon: 34.9566 },
  { name: 'נהריה', en: 'Nahariya', country: 'Israel', admin1: 'North', lat: 33.0089, lon: 35.0981 },
  { name: 'טבריה', en: 'Tiberias', country: 'Israel', admin1: 'North', lat: 32.7922, lon: 35.5312 },
  { name: 'כרמיאל', en: 'Karmiel', country: 'Israel', admin1: 'North', lat: 32.9199, lon: 35.2901 },
  { name: 'עפולה', en: 'Afula', country: 'Israel', admin1: 'North', lat: 32.61, lon: 35.29 },
  { name: 'אילת', en: 'Eilat', country: 'Israel', admin1: 'South', lat: 29.5577, lon: 34.9519 }
];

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

async function queryOpenMeteoGeo(q, lang) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      q
    )}&count=6&language=${lang}&format=json`;
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return [];
    const json = await resp.json();
    return (json.results || []).map((r) => ({
      name: r.name,
      country: r.country || '',
      admin1: r.admin1 || '',
      lat: r.latitude,
      lon: r.longitude
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchCity(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const isHebrew = /[\u0590-\u05FF]/.test(q);
  const qLower = q.toLowerCase();

  // 1. Instant local Israeli city matches (works in Hebrew & English even offline)
  const localMatches = LOCAL_CITIES.filter(
    (c) =>
      c.name.includes(q) ||
      c.en.toLowerCase().includes(qLower)
  ).map((c) => ({
    name: isHebrew ? c.name : c.en,
    country: isHebrew ? 'ישראל' : c.country,
    admin1: c.admin1,
    lat: c.lat,
    lon: c.lon
  }));

  // 2. Live Open-Meteo geocoding using the matching language first
  let remote = await queryOpenMeteoGeo(q, isHebrew ? 'he' : 'en');
  if (remote.length === 0) {
    remote = await queryOpenMeteoGeo(q, isHebrew ? 'en' : 'he');
  }

  // Merge without duplicates (matching within ~0.05 deg)
  const merged = [...localMatches];
  for (const r of remote) {
    const dup = merged.some(
      (m) => Math.abs(m.lat - r.lat) < 0.05 && Math.abs(m.lon - r.lon) < 0.05
    );
    if (!dup) merged.push(r);
  }

  return merged.slice(0, 8);
}
