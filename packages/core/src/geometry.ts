import type { BannerMission, Waypoint } from './schema.js';

const EARTH_RADIUS_KM = 6371;

/** 2点間の直線距離（km）を Haversine 公式で計算 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** コース全体のウェイポイントを順番に連結 */
export function flattenWaypoints(banner: BannerMission): Array<Waypoint & { missionOrder: number }> {
  const sorted = [...banner.missions].sort((a, b) => a.order - b.order);
  const result: Array<Waypoint & { missionOrder: number }> = [];
  for (const m of sorted) {
    for (const wp of m.waypoints) {
      result.push({ ...wp, missionOrder: m.order });
    }
  }
  return result;
}

/** 推定歩行距離（km）：直線距離 × 迂回係数 1.28 */
export function estimateWalkingDistanceKm(banner: BannerMission): number {
  const pts = flattenWaypoints(banner);
  if (pts.length < 2) return 0;
  let straight = 0;
  for (let i = 1; i < pts.length; i++) {
    straight += haversineKm(pts[i - 1].lat, pts[i - 1].lng, pts[i].lat, pts[i].lng);
  }
  return Math.round(straight * 1.28 * 100) / 100;
}

/** 推定所要時間（分）：時速3.6km＋各ハイライト見学余裕 */
export function estimateWalkingMinutes(banner: BannerMission): number {
  if (banner.estimatedMinutes) return banner.estimatedMinutes;
  const km = estimateWalkingDistanceKm(banner);
  const highlights = flattenWaypoints(banner).filter((w) => w.isHighlight).length;
  const walkMins = (km / 3.6) * 60;
  return Math.max(20, Math.round((walkMins + highlights * 2) / 5) * 5);
}

export interface BannerTilePosition {
  missionOrder: number;
  /** 0-indexed from top */
  row: number;
  /** 0-indexed from left (0..5) */
  col: number;
  rows: number;
  cols: number;
}

/**
 * Ingress プロフィール画面のバナー並び順（右下=1番目 → 左下=6番目 → 右上=7番目 → 左上=12番目）
 * に基づき、ミッション番号から元画像上の (row, col) を返す。
 */
export function getBannerTilePosition(missionOrder: number, bannerCount: 6 | 12): BannerTilePosition {
  const cols = 6;
  const rows = bannerCount / cols;
  const zeroIdx = missionOrder - 1;
  const rowFromBottom = Math.floor(zeroIdx / cols);
  const row = rows - 1 - rowFromBottom;
  const col = cols - 1 - (zeroIdx % cols);
  return { missionOrder, row, col, rows, cols };
}

/** 表示順（左上→右下）に並んだタイル配列を返す（Webサイトでのバナープレビュー表示用） */
export function getBannerGridDisplayOrder(bannerCount: 6 | 12): BannerTilePosition[] {
  const cols = 6;
  const rows = bannerCount / cols;
  const tiles: BannerTilePosition[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const rowFromBottom = rows - 1 - row;
      const colFromRight = cols - 1 - col;
      const missionOrder = rowFromBottom * cols + colFromRight + 1;
      tiles.push({ missionOrder, row, col, rows, cols });
    }
  }
  return tiles;
}
