import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, loadAreas } from '@ihm/core';

interface WikiSpot {
  source: 'wikipedia';
  pageId: number;
  title: string;
  lat: number;
  lng: number;
  distMeters: number;
  summary: string;
  url: string;
}

interface OsmSpot {
  source: 'osm';
  id: number;
  name: string;
  category: string;
  lat: number;
  lng: number;
  wikipedia?: string;
}

async function fetchWikipediaSpots(lat: number, lng: number, radius: number): Promise<WikiSpot[]> {
  const geoUrl = new URL('https://ja.wikipedia.org/w/api.php');
  geoUrl.searchParams.set('action', 'query');
  geoUrl.searchParams.set('list', 'geosearch');
  geoUrl.searchParams.set('gscoord', `${lat}|${lng}`);
  geoUrl.searchParams.set('gsradius', String(Math.min(radius, 10000)));
  geoUrl.searchParams.set('gslimit', '40');
  geoUrl.searchParams.set('format', 'json');

  const geoRes = await fetch(geoUrl, {
    headers: { 'User-Agent': 'ingress-history-missions/0.1 (historical walking guide)' },
  });
  if (!geoRes.ok) {
    throw new Error(`Wikipedia GeoSearch API エラー: HTTP ${geoRes.status}`);
  }
  const geoData = (await geoRes.json()) as {
    query?: { geosearch?: Array<{ pageid: number; title: string; lat: number; lon: number; dist: number }> };
  };
  const items = geoData.query?.geosearch ?? [];
  if (items.length === 0) return [];

  // 冒頭要約を一括取得（最大20件ずつ）
  const summaries = new Map<number, string>();
  for (let i = 0; i < items.length; i += 20) {
    const chunk = items.slice(i, i + 20);
    const extUrl = new URL('https://ja.wikipedia.org/w/api.php');
    extUrl.searchParams.set('action', 'query');
    extUrl.searchParams.set('prop', 'extracts');
    extUrl.searchParams.set('exintro', '1');
    extUrl.searchParams.set('explaintext', '1');
    extUrl.searchParams.set('exsentences', '2');
    extUrl.searchParams.set('pageids', chunk.map((c) => c.pageid).join('|'));
    extUrl.searchParams.set('format', 'json');

    const extRes = await fetch(extUrl, {
      headers: { 'User-Agent': 'ingress-history-missions/0.1 (historical walking guide)' },
    });
    if (extRes.ok) {
      const extData = (await extRes.json()) as {
        query?: { pages?: Record<string, { pageid: number; extract?: string }> };
      };
      for (const page of Object.values(extData.query?.pages ?? {})) {
        summaries.set(page.pageid, (page.extract ?? '').replace(/\s+/g, ' ').trim());
      }
    }
  }

  return items.map((item) => ({
    source: 'wikipedia' as const,
    pageId: item.pageid,
    title: item.title,
    lat: item.lat,
    lng: item.lon,
    distMeters: Math.round(item.dist),
    summary: summaries.get(item.pageid) ?? '',
    url: `https://ja.wikipedia.org/wiki/${encodeURIComponent(item.title)}`,
  }));
}

async function fetchOsmSpots(lat: number, lng: number, radius: number): Promise<OsmSpot[]> {
  const query = `
[out:json][timeout:25];
(
  nwr["historic"]["name"](around:${radius},${lat},${lng});
  nwr["heritage"]["name"](around:${radius},${lat},${lng});
  nwr["amenity"="place_of_worship"]["name"](around:${radius},${lat},${lng});
  nwr["tourism"="museum"]["name"](around:${radius},${lat},${lng});
);
out center 80;
`;

  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': 'ingress-history-missions/0.1',
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    console.warn(`警告: Overpass API 取得失敗 (HTTP ${res.status})。Wikipedia の結果のみ出力します。`);
    return [];
  }

  const data = (await res.json()) as {
    elements?: Array<{
      id: number;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  };

  const seen = new Set<string>();
  const spots: OsmSpot[] = [];
  for (const el of data.elements ?? []) {
    const name = el.tags?.name;
    const ptLat = el.lat ?? el.center?.lat;
    const ptLng = el.lon ?? el.center?.lon;
    if (!name || ptLat === undefined || ptLng === undefined) continue;
    if (seen.has(name)) continue;
    seen.add(name);

    const category =
      el.tags?.historic ?? el.tags?.tourism ?? el.tags?.religion ?? el.tags?.amenity ?? 'historic';

    spots.push({
      source: 'osm',
      id: el.id,
      name,
      category,
      lat: ptLat,
      lng: ptLng,
      wikipedia: el.tags?.wikipedia,
    });
  }
  return spots;
}

export async function runDiscover(
  areaId: string | undefined,
  options: { list?: boolean; radius?: string },
): Promise<void> {
  const repoRoot = findRepoRoot();
  const areas = loadAreas(repoRoot);

  if (options.list || !areaId) {
    console.log('\n=== 登録済み対象エリア一覧 (docs/areas.yaml) ===\n');
    for (const a of areas) {
      console.log(`- ${a.id.padEnd(22)} | ${a.name}`);
      console.log(`  駅: ${a.station} | テーマ例: ${a.themes.join(' / ')}`);
    }
    console.log('\n使い方: npm run mission:discover -- <areaId>');
    return;
  }

  const area = areas.find((a) => a.id === areaId);
  if (!area) {
    throw new Error(`エリアID "${areaId}" は docs/areas.yaml に存在しません。--list で一覧を確認してください。`);
  }

  const radius = options.radius ? Number(options.radius) : area.radiusMeters;
  console.log(`\n歴史スポット収集中: ${area.name} (中心: ${area.lat}, ${area.lng} / 半径 ${radius}m)...`);

  const [wikiSpots, osmSpots] = await Promise.all([
    fetchWikipediaSpots(area.lat, area.lng, radius),
    fetchOsmSpots(area.lat, area.lng, radius),
  ]);

  const outDir = path.join(repoRoot, 'missions', '_discover');
  fs.mkdirSync(outDir, { recursive: true });

  const jsonPath = path.join(outDir, `${area.id}.json`);
  fs.writeFileSync(
    jsonPath,
    JSON.stringify({ area, fetchedAt: new Date().toISOString(), wikiSpots, osmSpots }, null, 2),
    'utf-8',
  );

  const mdLines: string[] = [
    `# 歴史スポット収集結果: ${area.name}`,
    '',
    `- **エリアID**: \`${area.id}\``,
    `- **最寄り駅**: ${area.station}`,
    `- **中心座標**: ${area.lat}, ${area.lng} (半径 ${radius}m)`,
    `- **想定テーマ**: ${area.themes.join(' / ')}`,
    '',
    `## Wikipedia 周辺記事 (${wikiSpots.length}件)`,
    '',
    '| タイトル | 距離(m) | 緯度, 経度 | 概要 |',
    '| :--- | ---: | :--- | :--- |',
    ...wikiSpots.map(
      (s) =>
        `| [${s.title}](${s.url}) | ${s.distMeters} | ${s.lat.toFixed(5)}, ${s.lng.toFixed(5)} | ${s.summary.slice(0, 90)} |`,
    ),
    '',
    `## OpenStreetMap 史跡・寺社・博物館 (${osmSpots.length}件)`,
    '',
    '| 名称 | 種別 | 緯度, 経度 |',
    '| :--- | :--- | :--- |',
    ...osmSpots.map((s) => `| ${s.name} | ${s.category} | ${s.lat.toFixed(5)}, ${s.lng.toFixed(5)} |`),
    '',
  ];

  const mdPath = path.join(outDir, `${area.id}.md`);
  fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf-8');

  console.log(`✓ Wikipedia: ${wikiSpots.length}件 / OSM: ${osmSpots.length}件 を取得しました`);
  console.log(`  JSON: ${jsonPath}`);
  console.log(`  Markdown: ${mdPath}`);
}
