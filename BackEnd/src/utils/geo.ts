import { readFileSync } from 'node:fs';
import path from 'node:path';

type Ring = number[][];
interface PolyFeature { name: string; rings: Ring[] }

const GEO_DIR = path.resolve(__dirname, '../../data/geo');

/** Tên lớp công khai được phép phục vụ qua API (chống đọc file tuỳ ý). */
export const GEO_LAYERS = [
  'bo-bien', 'do-thi', 'ranh-gioi-kbt', 'phan-khu-nghiem-ngat', 'duong-dong-muc', 'duong',
  'tuyen-tham-quan', 'khu-ngam-loai', 'bim-bim', 'diem-ran', 'diem-tham-quan', 'dia-danh',
] as const;
export type GeoLayer = (typeof GEO_LAYERS)[number];

const cache = new Map<string, unknown>();
export function readLayer(layer: GeoLayer): { type: 'FeatureCollection'; features: any[] } {
  let v = cache.get(layer);
  if (!v) {
    v = JSON.parse(readFileSync(path.join(GEO_DIR, `${layer}.geojson`), 'utf8'));
    cache.set(layer, v);
  }
  return v as { type: 'FeatureCollection'; features: any[] };
}

function polys(layer: GeoLayer): PolyFeature[] {
  return readLayer(layer).features.flatMap((f) => {
    const g = f.geometry;
    const name = String(f.properties?.ten ?? '');
    if (g?.type === 'Polygon') return [{ name, rings: g.coordinates as Ring[] }];
    if (g?.type === 'MultiPolygon') return (g.coordinates as Ring[][]).map((rings) => ({ name, rings }));
    return [];
  });
}

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (lng: number, lat: number, p: PolyFeature) =>
  inRing(lng, lat, p.rings[0]) && !p.rings.slice(1).some((h) => inRing(lng, lat, h));

export const AREA = {
  STRICT: 'Phân khu bảo vệ nghiêm ngặt',
  RESERVE: 'Khu bảo tồn thiên nhiên Sơn Trà',
  SEA: 'Vùng biển ven bán đảo',
  URBAN: 'Ven khu dân cư',
  UNKNOWN: 'Chưa xác định khu vực',
} as const;

let loaded: { strict: PolyFeature[]; reserve: PolyFeature[]; land: PolyFeature[]; urban: PolyFeature[] } | null = null;

/** Khu vực của một điểm, tính từ các lớp ranh giới (hiện là lớp minh họa). */
export function areaOf(lat: number | null | undefined, lng: number | null | undefined): string {
  if (lat == null || lng == null) return AREA.UNKNOWN;
  try {
    loaded ??= { strict: polys('phan-khu-nghiem-ngat'), reserve: polys('ranh-gioi-kbt'), land: polys('bo-bien'), urban: polys('do-thi') };
    if (loaded.strict.some((p) => inPoly(lng, lat, p))) return AREA.STRICT;
    if (loaded.reserve.some((p) => inPoly(lng, lat, p))) return AREA.RESERVE;
    if (loaded.urban.some((p) => inPoly(lng, lat, p))) return AREA.URBAN;
    if (!loaded.land.some((p) => inPoly(lng, lat, p))) return AREA.SEA;
    return AREA.URBAN;
  } catch {
    return AREA.UNKNOWN;
  }
}
