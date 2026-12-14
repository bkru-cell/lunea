import * as Astronomy from 'astronomy-engine';

const ZODIAC_SIGNS = [
  'Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева',
  'Весы', 'Скорпион', 'Стрелец', 'Козерог', 'Водолей', 'Рыбы',
];

const SIGN_RULERS: Record<string, string> = {
  Овен: 'Марс',
  Телец: 'Венера',
  Близнецы: 'Меркурий',
  Рак: 'Луна',
  Лев: 'Солнце',
  Дева: 'Меркурий',
  Весы: 'Венера',
  Скорпион: 'Плутон и Марс',
  Стрелец: 'Юпитер',
  Козерог: 'Сатурн',
  Водолей: 'Уран и Сатурн',
  Рыбы: 'Нептун и Юпитер',
};

const ELEMENTS: Record<string, string> = {
  Овен: 'Огонь', Лев: 'Огонь', Стрелец: 'Огонь',
  Телец: 'Земля', Дева: 'Земля', Козерог: 'Земля',
  Близнецы: 'Воздух', Весы: 'Воздух', Водолей: 'Воздух',
  Рак: 'Вода', Скорпион: 'Вода', Рыбы: 'Вода',
};

const KNOWN_CITIES: Record<string, { lat: number; lon: number; tzName: string }> = {
  минск: { lat: 53.9, lon: 27.5667, tzName: 'Europe/Minsk' },
  брест: { lat: 52.0976, lon: 23.734, tzName: 'Europe/Minsk' },
  гомель: { lat: 52.4345, lon: 30.9754, tzName: 'Europe/Minsk' },
  гродно: { lat: 53.6694, lon: 23.8131, tzName: 'Europe/Minsk' },
  витебск: { lat: 55.1904, lon: 30.2049, tzName: 'Europe/Minsk' },
  могилев: { lat: 53.9168, lon: 30.3449, tzName: 'Europe/Minsk' },
  могилёв: { lat: 53.9168, lon: 30.3449, tzName: 'Europe/Minsk' },
  москва: { lat: 55.7558, lon: 37.6173, tzName: 'Europe/Moscow' },
  'санкт-петербург': { lat: 59.9311, lon: 30.3609, tzName: 'Europe/Moscow' },
  питер: { lat: 59.9311, lon: 30.3609, tzName: 'Europe/Moscow' },
  казань: { lat: 55.7961, lon: 49.1064, tzName: 'Europe/Moscow' },
  краснодар: { lat: 45.0355, lon: 38.9753, tzName: 'Europe/Moscow' },
  киев: { lat: 50.4501, lon: 30.5234, tzName: 'Europe/Kyiv' },
  варшава: { lat: 52.2297, lon: 21.0122, tzName: 'Europe/Warsaw' },
  алматы: { lat: 43.222, lon: 76.8512, tzName: 'Asia/Almaty' },
  астана: { lat: 51.1694, lon: 71.4491, tzName: 'Asia/Almaty' },
  новосибирск: { lat: 55.0084, lon: 82.9357, tzName: 'Asia/Novosibirsk' },
  екатеринбург: { lat: 56.8389, lon: 60.6057, tzName: 'Asia/Yekaterinburg' },
  лондон: { lat: 51.5074, lon: -0.1278, tzName: 'Europe/London' },
  берлин: { lat: 52.52, lon: 13.405, tzName: 'Europe/Berlin' },
  париж: { lat: 48.8566, lon: 2.3522, tzName: 'Europe/Paris' },
  'нью-йорк': { lat: 40.7128, lon: -74.006, tzName: 'America/New_York' },
  дубай: { lat: 25.2048, lon: 55.2708, tzName: 'Asia/Dubai' },
  тбилиси: { lat: 41.7151, lon: 44.8271, tzName: 'Asia/Tbilisi' },
  ереван: { lat: 40.1792, lon: 44.4991, tzName: 'Asia/Yerevan' },
  ташкент: { lat: 41.2995, lon: 69.2401, tzName: 'Asia/Tashkent' },
};

export interface WheelPlanet {
  id: string;
  name: string;
  symbol: string;
  lon: number;
  sign: string;
  degreeInSign: number;
  retrograde: boolean;
  house: number | null;
}

export interface HouseCuspInfo {
  house: number;
  lon: number;
  sign: string;
  degreeInSign: number;
  ruler: string;
}

export interface WheelAspect {
  from: string;
  to: string;
  type: 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';
  orb: number;
}

export interface NatalWheelData {
  hasExactTime: boolean;
  ascendantLon: number | null;
  mcLon: number | null;
  houses: number[];
  houseCusps?: HouseCuspInfo[];
  planets: WheelPlanet[];
  aspects: WheelAspect[];
}

export interface CalculatedChart {
  sun: string;
  sunElement: string;
  moon: string;
  mercury: string;
  venus: string;
  mars: string;
  rahu: string;
  ketu: string;
  lilith: string;
  selena: string;
  partOfFortune: string | null;
  ascendant: string;
  mc: string | null;
  hasExactTime: boolean;
  wheel: NatalWheelData;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function degToSign(deg: number): string {
  const idx = Math.floor(normDeg(deg) / 30) % 12;
  return ZODIAC_SIGNS[idx];
}

function findHouseForLon(lon: number, cusps: number[]): number | null {
  if (!cusps || cusps.length !== 12) return null;
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const end = cusps[(i + 1) % 12];
    const span = normDeg(end - start);
    const offset = normDeg(lon - start);
    if (offset < span) return i + 1;
  }
  return 1;
}

function getBodyLon(body: Astronomy.Body, time: Astronomy.AstroTime): number {
  if (body === Astronomy.Body.Sun) return normDeg(Astronomy.SunPosition(time).elon);
  if (body === Astronomy.Body.Moon) return normDeg(Astronomy.EclipticGeoMoon(time).lon);
  const vec = Astronomy.GeoVector(body, time, true);
  return normDeg(Astronomy.Ecliptic(vec).elon);
}

function isBodyRetrograde(body: Astronomy.Body, dateUtc: Date): boolean {
  if (body === Astronomy.Body.Sun || body === Astronomy.Body.Moon) return false;
  const t1 = Astronomy.MakeTime(dateUtc);
  const t2 = Astronomy.MakeTime(new Date(dateUtc.getTime() + 3600 * 1000));
  const l1 = getBodyLon(body, t1);
  const l2 = getBodyLon(body, t2);
  const diff = ((l2 - l1 + 540) % 360) - 180;
  return diff < 0;
}

function localToUtcMs(
  year: number, month: number, day: number,
  hour: number, minute: number,
  tzName?: string, fallbackOffsetHours = 3
): number {
  const wallUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  if (!tzName) return wallUtc - fallbackOffsetHours * 3600 * 1000;

  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tzName,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    let guess = wallUtc;
    for (let i = 0; i < 2; i++) {
      const parts = fmt.formatToParts(new Date(guess));
      const map: Record<string, number> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value);
      }
      const h = map.hour === 24 ? 0 : map.hour;
      const shownAsUtc = Date.UTC(map.year, map.month - 1, map.day, h, map.minute, 0);
      const diff = shownAsUtc - wallUtc;
      if (diff === 0) break;
      guess -= diff;
    }
    return guess;
  } catch {
    return wallUtc - fallbackOffsetHours * 3600 * 1000;
  }
}

async function resolveCityCoords(
  city?: string
): Promise<{ lat: number; lon: number; tzName?: string; fallbackTz: number }> {
  const clean = (city || '').trim().toLowerCase();
  if (!clean) return { lat: 53.9, lon: 27.5667, tzName: 'Europe/Minsk', fallbackTz: 3 };

  for (const [key, val] of Object.entries(KNOWN_CITIES)) {
    if (clean.includes(key)) {
      return { lat: val.lat, lon: val.lon, tzName: val.tzName, fallbackTz: Math.round(val.lon / 15) };
    }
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
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return { lat, lon, fallbackTz: Math.round(lon / 15) };
        }
      }
    }
  } catch {
    // fallback ниже
  }

  return { lat: 53.9, lon: 27.5667, tzName: 'Europe/Minsk', fallbackTz: 3 };
}

function calculatePlacidusHouses(
  ramcDeg: number, latDeg: number, epsDeg = 23.4392911
): { asc: number; mc: number; cusps: number[] } {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const ramc = ramcDeg * rad;
  const eps = epsDeg * rad;
  const lat = latDeg * rad;

  const mc = normDeg(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) * deg);
  const asc = normDeg(
    Math.atan2(
      Math.cos(ramc),
      -(Math.sin(ramc) * Math.cos(eps) + Math.tan(lat) * Math.sin(eps))
    ) * deg
  );

  if (Math.abs(latDeg) >= 65) {
    const cusps = Array.from({ length: 12 }, (_, i) => normDeg(asc + i * 30));
    return { asc, mc, cusps };
  }

  const solvePlacidusCusp = (f: number, isNocturnal: boolean): number => {
    let ra = normDeg(ramcDeg + (isNocturnal ? 180 - f * 90 : f * 90));
    for (let i = 0; i < 20; i++) {
      const raRad = ra * rad;
      const decl = Math.atan(Math.tan(eps) * Math.sin(raRad));
      const x = Math.max(-0.999, Math.min(0.999, -Math.tan(lat) * Math.tan(decl)));
      const ad = Math.asin(x) * deg;
      const nextRa = isNocturnal
        ? normDeg(ramcDeg + 180 - f * (90 - ad))
        : normDeg(ramcDeg + f * (90 + ad));
      if (Math.abs(nextRa - ra) < 1e-4) {
        ra = nextRa;
        break;
      }
      ra = nextRa;
    }
    const raRad = ra * rad;
    return normDeg(Math.atan2(Math.sin(raRad), Math.cos(raRad) * Math.cos(eps)) * deg);
  };

  const c11 = solvePlacidusCusp(1 / 3, false);
  const c12 = solvePlacidusCusp(2 / 3, false);
  const c2 = solvePlacidusCusp(2 / 3, true);
  const c3 = solvePlacidusCusp(1 / 3, true);

  const cusps = [
    asc, c2, c3, normDeg(mc + 180), normDeg(c11 + 180), normDeg(c12 + 180),
    normDeg(asc + 180), normDeg(c2 + 180), normDeg(c3 + 180), mc, c11, c12,
  ];
  return { asc, mc, cusps };
}

function calculateAspects(planets: WheelPlanet[]): WheelAspect[] {
  const defs: Array<{ type: WheelAspect['type']; angle: number; orb: number }> = [
    { type: 'conjunction', angle: 0, orb: 8 },
    { type: 'sextile', angle: 60, orb: 5 },
    { type: 'square', angle: 90, orb: 6 },
    { type: 'trine', angle: 120, orb: 6 },
    { type: 'opposition', angle: 180, orb: 8 },
  ];

  const majorIds = new Set([
    'sun', 'moon', 'mercury', 'venus', 'mars',
    'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
  ]);
  const major = planets.filter((p) => majorIds.has(p.id));
  const aspects: WheelAspect[] = [];

  for (let i = 0; i < major.length; i++) {
    for (let j = i + 1; j < major.length; j++) {
      const a = major[i];
      const b = major[j];
      let diff = Math.abs(a.lon - b.lon);
      if (diff > 180) diff = 360 - diff;

      for (const d of defs) {
        const orb = Math.abs(diff - d.angle);
        if (orb <= d.orb) {
          aspects.push({
            from: a.id,
            to: b.id,
            type: d.type,
            orb: Math.round(orb * 10) / 10,
          });
          break;
        }
      }
    }
  }
  return aspects;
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
  const utcMs = localToUtcMs(year, month, day, hour, minute, coords.tzName, coords.fallbackTz);
  const dateUtc = new Date(utcMs);
  const astroTime = Astronomy.MakeTime(dateUtc);

  let ascendant = 'Нужно время рождения';
  let mc: string | null = null;
  let ascendantLon: number | null = null;
  let mcLon: number | null = null;
  let houses: number[] = [];
  let houseCusps: HouseCuspInfo[] = [];

  if (hasExactTime) {
    const gmstDeg = Astronomy.SiderealTime(astroTime) * 15;
    const ramcDeg = normDeg(gmstDeg + coords.lon);
    const placidus = calculatePlacidusHouses(ramcDeg, coords.lat);
    ascendantLon = Math.round(placidus.asc * 100) / 100;
    mcLon = Math.round(placidus.mc * 100) / 100;
    houses = placidus.cusps.map((c) => Math.round(c * 100) / 100);
    ascendant = degToSign(placidus.asc);
    mc = degToSign(placidus.mc);
    houseCusps = houses.map((lon, idx) => {
      const sign = degToSign(lon);
      return {
        house: idx + 1,
        lon,
        sign,
        degreeInSign: Math.floor(normDeg(lon) % 30),
        ruler: SIGN_RULERS[sign] || '',
      };
    });
  }

  const planetSpecs: Array<{ id: string; name: string; symbol: string; body: Astronomy.Body }> = [
    { id: 'sun', name: 'Солнце', symbol: '☉', body: Astronomy.Body.Sun },
    { id: 'moon', name: 'Луна', symbol: '☽', body: Astronomy.Body.Moon },
    { id: 'mercury', name: 'Меркурий', symbol: '☿', body: Astronomy.Body.Mercury },
    { id: 'venus', name: 'Венера', symbol: '♀', body: Astronomy.Body.Venus },
    { id: 'mars', name: 'Марс', symbol: '♂', body: Astronomy.Body.Mars },
    { id: 'jupiter', name: 'Юпитер', symbol: '♃', body: Astronomy.Body.Jupiter },
    { id: 'saturn', name: 'Сатурн', symbol: '♄', body: Astronomy.Body.Saturn },
    { id: 'uranus', name: 'Уран', symbol: '♅', body: Astronomy.Body.Uranus },
    { id: 'neptune', name: 'Нептун', symbol: '♆', body: Astronomy.Body.Neptune },
    { id: 'pluto', name: 'Плутон', symbol: '♇', body: Astronomy.Body.Pluto },
  ];

  const planets: WheelPlanet[] = planetSpecs.map((spec) => {
    const lon = getBodyLon(spec.body, astroTime);
    return {
      id: spec.id,
      name: spec.name,
      symbol: spec.symbol,
      lon: Math.round(lon * 100) / 100,
      sign: degToSign(lon),
      degreeInSign: Math.floor(normDeg(lon) % 30),
      retrograde: isBodyRetrograde(spec.body, dateUtc),
      house: findHouseForLon(lon, houses),
    };
  });

  // Лунные узлы (Раху / Кету), Лилит (средний апогей Луны) и Селена (7-летний цикл)
  const T = astroTime.ut / 36525.0;
  const rahuLon = normDeg(125.04452 - 1934.136261 * T);
  const ketuLon = normDeg(rahuLon + 180);
  const lilithLon = normDeg(263.3532465 + 4069.0137287 * T - 0.01032 * T * T);
  const selenaLon = normDeg(191.5 + (astroTime.ut / 2556.75) * 360);

  planets.push(
    {
      id: 'rahu', name: 'Раху (Сев. узел)', symbol: '☊',
      lon: Math.round(rahuLon * 100) / 100, sign: degToSign(rahuLon),
      degreeInSign: Math.floor(rahuLon % 30), retrograde: true,
      house: findHouseForLon(rahuLon, houses),
    },
    {
      id: 'ketu', name: 'Кету (Юж. узел)', symbol: '☋',
      lon: Math.round(ketuLon * 100) / 100, sign: degToSign(ketuLon),
      degreeInSign: Math.floor(ketuLon % 30), retrograde: true,
      house: findHouseForLon(ketuLon, houses),
    },
    {
      id: 'lilith', name: 'Лилит', symbol: '⚸',
      lon: Math.round(lilithLon * 100) / 100, sign: degToSign(lilithLon),
      degreeInSign: Math.floor(lilithLon % 30), retrograde: false,
      house: findHouseForLon(lilithLon, houses),
    },
    {
      id: 'selena', name: 'Селена', symbol: '⚹',
      lon: Math.round(selenaLon * 100) / 100, sign: degToSign(selenaLon),
      degreeInSign: Math.floor(selenaLon % 30), retrograde: false,
      house: findHouseForLon(selenaLon, houses),
    }
  );

  // Парс Фортуны (только при точном времени рождения)
  let partOfFortune: string | null = null;
  if (hasExactTime && ascendantLon !== null) {
    const sunP = planets.find((p) => p.id === 'sun')!;
    const moonP = planets.find((p) => p.id === 'moon')!;
    const isDayChart = sunP.house !== null && sunP.house >= 7;
    const pofLon = isDayChart
      ? normDeg(ascendantLon + moonP.lon - sunP.lon)
      : normDeg(ascendantLon + sunP.lon - moonP.lon);
    partOfFortune = degToSign(pofLon);
    planets.push({
      id: 'fortune', name: 'Парс Фортуны', symbol: '⊗',
      lon: Math.round(pofLon * 100) / 100, sign: partOfFortune,
      degreeInSign: Math.floor(pofLon % 30), retrograde: false,
      house: findHouseForLon(pofLon, houses),
    });
  }

  const byId = Object.fromEntries(planets.map((p) => [p.id, p]));
  const sun = byId.sun.sign;

  return {
    sun,
    sunElement: ELEMENTS[sun] || 'Огонь',
    moon: byId.moon.sign,
    mercury: byId.mercury.sign,
    venus: byId.venus.sign,
    mars: byId.mars.sign,
    rahu: byId.rahu.sign,
    ketu: byId.ketu.sign,
    lilith: byId.lilith.sign,
    selena: byId.selena.sign,
    partOfFortune,
    ascendant,
    mc,
    hasExactTime,
    wheel: {
      hasExactTime,
      ascendantLon,
      mcLon,
      houses,
      houseCusps,
      planets,
      aspects: calculateAspects(planets),
    },
  };
}