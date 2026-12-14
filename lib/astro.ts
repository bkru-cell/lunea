import * as Astronomy from 'astronomy-engine';

const ZODIAC_SIGNS = [
  'Овен',
  'Телец',
  'Близнецы',
  'Рак',
  'Лев',
  'Дева',
  'Весы',
  'Скорпион',
  'Стрелец',
  'Козерог',
  'Водолей',
  'Рыбы',
];

const ELEMENTS: Record<string, string> = {
  Овен: 'Огонь',
  Лев: 'Огонь',
  Стрелец: 'Огонь',
  Телец: 'Земля',
  Дева: 'Земля',
  Козерог: 'Земля',
  Близнецы: 'Воздух',
  Весы: 'Воздух',
  Водолей: 'Воздух',
  Рак: 'Вода',
  Скорпион: 'Вода',
  Рыбы: 'Вода',
};

// Координаты и базовый UTC-сдвиг для частых городов (если Nominatim не ответит)
const KNOWN_CITIES: Record<string, { lat: number; lon: number; tz: number }> = {
  минск: { lat: 53.9, lon: 27.5667, tz: 3 },
  брест: { lat: 52.0976, lon: 23.734, tz: 3 },
  гомель: { lat: 52.4345, lon: 30.9754, tz: 3 },
  гродно: { lat: 53.6694, lon: 23.8131, tz: 3 },
  витебск: { lat: 55.1904, lon: 30.2049, tz: 3 },
  могилев: { lat: 53.9168, lon: 30.3449, tz: 3 },
  могилёв: { lat: 53.9168, lon: 30.3449, tz: 3 },
  москва: { lat: 55.7558, lon: 37.6173, tz: 3 },
  'санкт-петербург': { lat: 59.9311, lon: 30.3609, tz: 3 },
  питер: { lat: 59.9311, lon: 30.3609, tz: 3 },
  киев: { lat: 50.4501, lon: 30.5234, tz: 2 },
  варшава: { lat: 52.2297, lon: 21.0122, tz: 1 },
  алматы: { lat: 43.222, lon: 76.8512, tz: 5 },
  астана: { lat: 51.1694, lon: 71.4491, tz: 5 },
  новосибирск: { lat: 55.0084, lon: 82.9357, tz: 7 },
  екатеринбург: { lat: 56.8389, lon: 60.6057, tz: 5 },
  казань: { lat: 55.7961, lon: 49.1064, tz: 3 },
  краснодар: { lat: 45.0355, lon: 38.9753, tz: 3 },
};

export interface CalculatedChart {
  sun: string;
  sunElement: string;
  moon: string;
  mercury: string;
  venus: string;
  mars: string;
  rahu: string;
  ketu: string;
  ascendant: string;
  hasExactTime: boolean;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function degToSign(deg: number): string {
  const idx = Math.floor(normDeg(deg) / 30) % 12;
  return ZODIAC_SIGNS[idx];
}

function getGeoEclipticLon(body: Astronomy.Body, time: Astronomy.AstroTime): number {
  const vec = Astronomy.GeoVector(body, time, true);
  return normDeg(Astronomy.Ecliptic(vec).elon);
}

async function resolveCityCoords(city?: string): Promise<{ lat: number; lon: number; tz: number }> {
  const clean = (city || '').trim().toLowerCase();
  if (!clean) return { lat: 53.9, lon: 27.5667, tz: 3 };

  for (const [key, val] of Object.entries(KNOWN_CITIES)) {
    if (clean.includes(key)) return val;
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`,
      { headers: { 'User-Agent': 'LuneaApp/1.0' } }
    );
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items[0]?.lat && items[0]?.lon) {
        const lat = Number(items[0].lat);
        const lon = Number(items[0].lon);
        const tz = Math.round(lon / 15);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return { lat, lon, tz };
        }
      }
    }
  } catch {
    // fallback ниже
  }

  return { lat: 53.9, lon: 27.5667, tz: 3 };
}

export async function calculateAstroChart(
  birthDate: string,
  birthTime?: string,
  birthCity?: string
): Promise<CalculatedChart> {
  const [yStr, mStr, dStr] = (birthDate || '2000-01-01').split('-');
  const year = Number(yStr) || 2000;
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;

  const cleanTime = (birthTime || '').trim();
  const timeMatch = cleanTime.match(/^(\d{1,2}):(\d{2})/);
  const hasExactTime = Boolean(timeMatch);
  const hour = timeMatch ? Math.min(23, Number(timeMatch[1])) : 12;
  const minute = timeMatch ? Math.min(59, Number(timeMatch[2])) : 0;

  const coords = await resolveCityCoords(birthCity);
  const utcMs = Date.UTC(year, month - 1, day, hour - coords.tz, minute, 0);
  const astroTime = Astronomy.MakeTime(new Date(utcMs));

  const sunLon = normDeg(Astronomy.SunPosition(astroTime).elon);
  const moonLon = normDeg(Astronomy.EclipticGeoMoon(astroTime).lon);
  const mercuryLon = getGeoEclipticLon(Astronomy.Body.Mercury, astroTime);
  const venusLon = getGeoEclipticLon(Astronomy.Body.Venus, astroTime);
  const marsLon = getGeoEclipticLon(Astronomy.Body.Mars, astroTime);

  // Средний Северный узел (Раху) и Южный узел (Кету)
  const T = astroTime.ut / 36525.0;
  const rahuLon = normDeg(125.04452 - 1934.136261 * T);
  const ketuLon = normDeg(rahuLon + 180);

  let ascendant = 'Нужно время рождения';
  if (hasExactTime) {
    const gmstDeg = Astronomy.SiderealTime(astroTime) * 15;
    const lstRad = (normDeg(gmstDeg + coords.lon) * Math.PI) / 180;
    const epsRad = (23.4392911 * Math.PI) / 180;
    const latRad = (coords.lat * Math.PI) / 180;

    const y = Math.cos(lstRad);
    const x = -(Math.sin(lstRad) * Math.cos(epsRad) + Math.tan(latRad) * Math.sin(epsRad));
    const ascDeg = normDeg((Math.atan2(y, x) * 180) / Math.PI);
    ascendant = degToSign(ascDeg);
  }

  const sun = degToSign(sunLon);
  return {
    sun,
    sunElement: ELEMENTS[sun] || 'Огонь',
    moon: degToSign(moonLon),
    mercury: degToSign(mercuryLon),
    venus: degToSign(venusLon),
    mars: degToSign(marsLon),
    rahu: degToSign(rahuLon),
    ketu: degToSign(ketuLon),
    ascendant,
    hasExactTime,
  };
}