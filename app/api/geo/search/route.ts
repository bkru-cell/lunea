import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

type NominatimItem = {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    municipality?: string;
    state?: string;
    region?: string;
    county?: string;
    country?: string;
  };
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') ?? '').trim();

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&accept-language=ru&limit=6&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'LuneaMiniApp/1.0 (https://lunea-lime.vercel.app)',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }

    const items = (await res.json()) as NominatimItem[];
    const seen = new Set<string>();
    const results: Array<{ label: string; value: string }> = [];

    for (const item of items) {
      const a = item.address ?? {};
      const locality =
        a.city || a.town || a.village || a.hamlet || a.municipality || '';
      const region = a.state || a.region || a.county || '';
      const country = a.country || '';

      const parts = [locality, region, country].filter(
        (p, idx, arr) => Boolean(p) && arr.indexOf(p) === idx
      );
      const label = parts.length > 0 ? parts.join(', ') : item.display_name;

      if (seen.has(label)) continue;
      seen.add(label);

      const lat = Number(item.lat).toFixed(2);
      const lon = Number(item.lon).toFixed(2);

      results.push({
        label,
        // Сохраняем точное название с регионом, страной и координатами для ИИ
        value: `${label} (${lat}, ${lon})`,
      });
    }

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}