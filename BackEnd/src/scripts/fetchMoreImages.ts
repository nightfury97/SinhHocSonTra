/**
 * Bổ sung ảnh cho các loài còn thiếu, từ nguồn thứ hai và thứ ba (sau iNaturalist/Commons ở fetch:images):
 *   1. GBIF: đổi tên đồng nghĩa → tên được chấp nhận, lấy ảnh ghi nhận có giấy phép CC0 / CC BY.
 *   2. Wikipedia (en): ảnh đại diện của trang loài, kiểm giấy phép trên Wikimedia Commons (CC0/PD/CC BY/CC BY-SA).
 *
 *   npm run fetch:more-images -- --missing missing.json [--out uploads/_incoming/open-images] [--limit 20] [--per-species 2]
 *   missing.json: [{ "sci": "Genus species", "name": "tên Việt", "group": "BIRD" }, ...]
 *
 * Quy tắc như fetch:images: không lấy ảnh NC/ND/"all rights reserved"; chỉ nhận khi tên khớp chính xác (GBIF matchType EXACT, bậc loài);
 * bậc họ/chi không được gán ảnh của một loài cụ thể; ảnh là ảnh MINH HOẠ (không nhất thiết chụp tại Sơn Trà).
 * Ghi tiếp vào meta.csv + manifest-more.json trong thư mục --out; chạy lại được. Chỉ gửi tên khoa học ra ngoài.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import sharp from 'sharp';

const UA = 'SonTraBiodiversityImageFinder/1.0 (open-licensed species illustrations)';
const args = process.argv.slice(2);
const one = (n: string, d: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(one('out', 'uploads/_incoming/open-images'));
const PER = Number(one('per-species', '2'));
const LIMIT = Number(one('limit', '0'));
const MISSING = one('missing', '');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function get(url: string, binary = false): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = 700 - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let res: Response;
    try { res = await fetch(url, { headers: { 'User-Agent': UA, Accept: binary ? 'image/*' : 'application/json' } }); }
    catch (e) { await sleep(3000 * (attempt + 1)); continue; }
    if (res.status === 429 || res.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
  }
  throw new Error(`Hết lượt thử: ${url}`);
}

const strip = (h: unknown) => String(h ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
interface Cand { url: string; page: string; author: string; license: string; id: string; source: string }

/** Ảnh có giấy phép mở của loài theo GBIF (đã đổi sang tên chấp nhận). */
async function fromGbif(sci: string, note: { v?: string }): Promise<Cand[]> {
  const m = await get(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(sci)}&strict=true`);
  if (!m || m.matchType !== 'EXACT' || !['SPECIES', 'SUBSPECIES'].includes(m.rank)) { note.v = `GBIF: ${m?.matchType ?? 'không có'} / ${m?.rank ?? '?'}`; return []; }
  const key = m.acceptedUsageKey ?? m.usageKey;
  if (m.status === 'SYNONYM' || m.acceptedUsageKey) note.v = `Tên chấp nhận: ${m.species ?? m.canonicalName}`;
  const out: Cand[] = [];
  for (const bor of ['HUMAN_OBSERVATION', 'LIVING_SPECIMEN', 'PRESERVED_SPECIMEN']) {
    const url = `https://api.gbif.org/v1/occurrence/search?taxonKey=${key}&mediaType=StillImage&basisOfRecord=${bor}&license=CC0_1_0&license=CC_BY_4_0&limit=40`;
    const r = await get(url);
    for (const o of r?.results ?? []) {
      for (const md of o.media ?? []) {
        const lic = String(md.license ?? o.license ?? '');
        const href = String(md.identifier ?? '');
        if (!/creativecommons\.org\/(publicdomain\/zero|licenses\/by\/)/.test(lic) || !/^https?:\/\/.+\.(jpe?g|png)(\?.*)?$/i.test(href) && !/inaturalist|observation\.org|flickr|staticflickr/.test(href)) continue;
        const author = strip(md.creator || md.rightsHolder || o.recordedBy || o.rightsHolder) || 'GBIF';
        out.push({ url: href, page: `https://www.gbif.org/occurrence/${o.key}`, author: `${author} (GBIF)`, license: /zero/.test(lic) ? 'CC0 1.0' : 'CC BY 4.0', id: String(o.key), source: 'GBIF' });
      }
    }
    if (out.length >= PER * 4) break;
  }
  return out;
}

/** Ảnh đại diện trên trang Wikipedia (en) của loài, kiểm giấy phép ở Commons. */
async function fromWikipedia(sci: string): Promise<Cand[]> {
  const s = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(sci.replace(/ /g, '_'))}`);
  const src: string | undefined = s?.originalimage?.source;
  if (!src || s.type !== 'standard' || !/\.jpe?g$/i.test(src)) return [];
  const file = decodeURIComponent(src.split('/').pop() ?? '');
  const q = `https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(`File:${file}`)}&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1280`;
  const pg = Object.values(((await get(q))?.query?.pages ?? {}) as Record<string, any>)[0];
  const ii = pg?.imageinfo?.[0]; const m = ii?.extmetadata ?? {};
  const lic = strip(m.LicenseShortName?.value);
  const norm = lic.replace(/\s*\d\.\d.*$/, '').trim();
  if (!ii?.thumburl || ii.mime !== 'image/jpeg' || !/^(cc0|public domain|pd|cc[- ]by(?:[- ]sa)?)$/i.test(norm) || /\b(nc|nd)\b/i.test(lic)) return [];
  if (/\b(map|range|distribution|diagram|chart|drawing|illustration|plate)\b/i.test(file)) return [];
  return [{ url: ii.thumburl, page: ii.descriptionurl, author: `${strip(m.Artist?.value) || 'Wikimedia Commons'} (Wikimedia Commons)`, license: lic, id: String(pg.pageid), source: 'Wikipedia/Commons' }];
}

async function usable(buf: Buffer) {
  try { const m = await sharp(buf).metadata(); return buf.length > 25_000 && (m.width ?? 0) >= 600 && (m.height ?? 0) >= 400; } catch { return false; }
}

async function main() {
  if (!MISSING) { console.error('Thiếu --missing <missing.json>'); process.exit(2); }
  const list = JSON.parse(readFileSync(MISSING, 'utf8')) as { sci: string; name: string; group: string }[];
  mkdirSync(OUT, { recursive: true });
  const mPath = path.join(OUT, 'manifest-more.json');
  const manifest: Record<string, { status: string; files?: string[]; note?: string }> = existsSync(mPath) ? JSON.parse(readFileSync(mPath, 'utf8')) : {};
  const metaPath = path.join(OUT, 'meta.csv');
  const rows = (parse(readFileSync(metaPath, 'utf8'), { bom: true }) as string[][]).slice(1);
  const save = () => {
    const csv = '﻿' + [['file', 'scientificName', 'caption', 'credit', 'license', 'primary'], ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';
    writeFileSync(metaPath, csv); writeFileSync(mPath, JSON.stringify(manifest, null, 1));
  };
  let done = 0;
  for (const { sci, name } of list) {
    if (manifest[sci] && manifest[sci].status !== 'error') continue;
    if (LIMIT && done >= LIMIT) break;
    done++;
    if (!/^[A-Z][a-z-]+ [a-z-]+( [a-z-]+)?$/.test(sci.trim())) { manifest[sci] = { status: 'not-species', note: 'Không phải tên loài (bậc họ/chi hoặc tên không chuẩn) → không gán ảnh' }; console.log(`– ${sci}: không phải bậc loài`); save(); continue; }
    const note: { v?: string } = {};
    try {
      const cands = [...(await fromGbif(sci, note)), ...(await fromWikipedia(sci))];
      const dir = path.join(OUT, sci); const files: string[] = [];
      const seen = new Set<string>();
      for (const c of cands) {
        if (files.length >= PER) break;
        if (seen.has(c.url)) continue; seen.add(c.url);
        let buf: Buffer | null;
        try { buf = await get(c.url, true); } catch { continue; }
        if (!buf || !(await usable(buf))) continue;
        mkdirSync(dir, { recursive: true });
        const rel = path.join(sci, `${sci.replace(/ /g, '_')}_${c.source === 'GBIF' ? 'gbif' : 'wp'}${c.id}.jpg`);
        writeFileSync(path.join(OUT, rel), buf);
        files.push(rel);
        rows.push([rel, sci, `Ảnh minh hoạ loài${name && name !== sci ? ` ${name}` : ''} (${sci}), không nhất thiết chụp tại Sơn Trà. Nguồn: ${c.source}, ${c.page}`, c.author, c.license, files.length === 1 ? 'true' : 'false']);
      }
      manifest[sci] = files.length ? { status: 'ok', files, note: note.v } : { status: 'none', note: note.v ?? 'không có ảnh giấy phép mở' };
      console.log(files.length ? `✓ ${sci}: ${files.length} ảnh (${cands.slice(0, 1).map((c) => c.source)})${note.v ? ` [${note.v}]` : ''}` : `– ${sci}: không có ảnh giấy phép mở${note.v ? ` [${note.v}]` : ''}`);
    } catch (e) { manifest[sci] = { status: 'error', note: String(e).slice(0, 200) }; console.log(`! ${sci}: ${String(e).slice(0, 120)}`); }
    save();
  }
  save();
  const v = Object.values(manifest);
  console.log(`\nXong. Có ảnh: ${v.filter((x) => x.status === 'ok').length} · không có ảnh mở: ${v.filter((x) => x.status === 'none').length} · không phải bậc loài: ${v.filter((x) => x.status === 'not-species').length} · lỗi: ${v.filter((x) => x.status === 'error').length}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
