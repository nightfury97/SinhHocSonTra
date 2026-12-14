/**
 * Tìm và tải ảnh loài từ iNaturalist (ảnh của người dùng, có giấy phép mở) để nhập qua `import:images`.
 *
 *   npm run fetch:images -- --names ../TaiLieu/.../data/loai.json [--names "../File Data/ten-tieng-viet.csv"] \
 *       [--out uploads/_incoming/open-images] [--per-species 2] [--limit 20] [--include-nc]
 *
 * - Chỉ lấy ảnh CC0, CC BY, CC BY-SA. Ảnh CC BY-NC (không thương mại) chỉ ghi vào `candidates-nc.csv` để người có thẩm quyền
 *   quyết định; chỉ tải khi có --include-nc. Ảnh "all rights reserved" không bao giờ lấy.
 * - Chỉ nhận khi iNaturalist trả đúng tên khoa học (không nhận tên đồng nghĩa, tránh gán nhầm ảnh loài khác).
 * - Ảnh là ảnh MINH HOẠ LOÀI, chụp ở nhiều nơi trên thế giới, không phải ảnh chụp tại Sơn Trà. Chú thích ghi rõ điều này.
 * - Chỉ gửi tên khoa học tới iNaturalist, với User-Agent chung. Chậm (~1 yêu cầu/giây) để tôn trọng giới hạn của dịch vụ.
 * - Chạy lại được: loài đã có trong manifest.json thì bỏ qua.
 * Kết quả: <out>/<tên khoa học>/*.jpg, meta.csv (dùng cho import:images --meta), manifest.json, candidates-nc.csv.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

const API = 'https://api.inaturalist.org/v1';
const UA = 'SonTraBiodiversityImageFinder/1.0 (open-licensed species illustrations)';
const OPEN = new Set(['cc0', 'cc-by', 'cc-by-sa']);
const LABEL: Record<string, string> = { cc0: 'CC0 1.0', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0', 'cc-by-nc': 'CC BY-NC 4.0', 'cc-by-nc-sa': 'CC BY-NC-SA 4.0' };

const args = process.argv.slice(2);
const all = (n: string) => args.flatMap((a, i) => (a === `--${n}` ? [args[i + 1]] : []));
const one = (n: string, d: string) => all(n)[0] ?? d;
const OUT = path.resolve(one('out', 'uploads/_incoming/open-images'));
const PER = Number(one('per-species', '2'));
const LIMIT = Number(one('limit', '0'));
const INCLUDE_NC = args.includes('--include-nc');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function get(url: string, binary = false): Promise<any> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = 1000 - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: binary ? 'image/*' : 'application/json' } });
    if (res.status === 429 || res.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
  }
  throw new Error(`Hết lượt thử: ${url}`);
}

function readNames(file: string): { sci: string; vn: string }[] {
  const text = readFileSync(file, 'utf8');
  if (file.endsWith('.json')) return (JSON.parse(text) as any[]).filter((r) => r.rank === 'species' || !r.rank).map((r) => ({ sci: r.sci, vn: r.vn ?? '' }));
  return (parse(text, { columns: true, bom: true, trim: true, skip_empty_lines: true }) as any[]).map((r) => ({ sci: r.scientificName, vn: r.name ?? '' }));
}

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const COMMONS_OK = /^(cc0|public domain|pd|cc[- ]by(?:[- ]sa)?(?:[- ]\d(?:\.\d)?)?)$/i;
const strip = (h: unknown) => String(h ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Ảnh trong danh mục Commons đúng tên loài (Category:Genus species), chỉ giấy phép mở. Danh mục trùng tên loài nên ít lẫn ảnh khác. */
async function fromCommons(sci: string) {
  const q = `${COMMONS}?action=query&format=json&generator=categorymembers&gcmtitle=${encodeURIComponent(`Category:${sci}`)}&gcmtype=file&gcmlimit=30&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1280`;
  const pages = Object.values(((await get(q)).query?.pages ?? {}) as Record<string, any>);
  return pages.flatMap((pg) => {
    const ii = pg.imageinfo?.[0];
    const m = ii?.extmetadata ?? {};
    const lic = strip(m.LicenseShortName?.value).replace(/\s+/g, ' ');
    const norm = lic.replace(/\s*\d\.\d.*$/, '').trim();
    // Bỏ bản đồ phân bố, biểu đồ, logo và ảnh quá nhỏ (danh mục loài trên Commons hay lẫn các loại này).
    const title = String(pg.title ?? '');
    if (/\b(map|range|distribution|locator|status|iucn|taxobox|logo|diagram|chart|stamp|coin|flag)\b|\.svg$|\.png$/i.test(title)) return [];
    if (!ii?.thumburl || ii.mime !== 'image/jpeg' || (ii.thumbwidth ?? 0) < 600 || !COMMONS_OK.test(norm)) return [];
    if (/\b(nc|nd)\b/i.test(lic)) return [];
    return [{ url: ii.thumburl as string, page: ii.descriptionurl as string, author: strip(m.Artist?.value) || 'Wikimedia Commons', license: lic, id: String(pg.pageid) }];
  });
}

interface Entry { sci: string; status: 'ok' | 'no-match' | 'no-open-photo' | 'error'; taxonId?: number; files?: string[]; ncAvailable?: number; note?: string }

async function main() {
  const files = all('names');
  if (!files.length) { console.error('Thiếu --names <loai.json|file.csv>'); process.exit(2); }
  const names = new Map<string, string>();
  for (const f of files) for (const n of readNames(f)) if (n.sci && /^[A-Z][a-z-]+ [a-z-]+$/.test(n.sci.trim())) names.set(n.sci.trim(), n.vn || names.get(n.sci.trim()) || '');
  mkdirSync(OUT, { recursive: true });
  const manifestPath = path.join(OUT, 'manifest.json');
  const manifest: Record<string, Entry> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const metaRows: string[][] = [];
  const ncRows: string[][] = [];
  const metaPath = path.join(OUT, 'meta.csv');
  const ncPath = path.join(OUT, 'candidates-nc.csv');
  const loadRows = (p: string) => (existsSync(p) ? (parse(readFileSync(p, 'utf8'), { bom: true }) as string[][]).slice(1) : []);
  metaRows.push(...loadRows(metaPath));
  ncRows.push(...loadRows(ncPath));
  const save = () => {
    const csv = (head: string[], rows: string[][]) => '﻿' + [head, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
    writeFileSync(metaPath, csv(['file', 'scientificName', 'caption', 'credit', 'license', 'primary'], metaRows));
    writeFileSync(ncPath, csv(['scientificName', 'photo_url', 'page', 'credit', 'license'], ncRows));
  };

  let done = 0;
  for (const [sci, vn] of names) {
    if (manifest[sci]) continue;
    if (LIMIT && done >= LIMIT) break;
    done++;
    const entry: Entry = { sci, status: 'no-match' };
    manifest[sci] = entry;
    try {
      const found = await get(`${API}/taxa?q=${encodeURIComponent(sci)}&rank=species&is_active=true&per_page=5`);
      const taxon = (found.results as any[]).find((t) => t.name?.toLowerCase() === sci.toLowerCase());
      let photos: any[] = [];
      if (taxon) {
        entry.taxonId = taxon.id;
        const detail = (await get(`${API}/taxa/${taxon.id}`)).results[0];
        photos = ((detail.taxon_photos as any[]) ?? []).map((tp) => tp.photo).filter((p) => p?.large_url);
      } else entry.note = 'iNaturalist không có đúng tên này (có thể là tên đồng nghĩa)';
      const open = photos.filter((p) => OPEN.has(p.license_code));
      const nc = photos.filter((p) => p.license_code === 'cc-by-nc' || p.license_code === 'cc-by-nc-sa');
      entry.ncAvailable = nc.length;
      for (const p of nc.slice(0, 3)) ncRows.push([sci, p.large_url, `https://www.inaturalist.org/photos/${p.id}`, p.attribution, LABEL[p.license_code]]);
      const pick = [...open, ...(INCLUDE_NC ? nc : [])].slice(0, PER);
      // Dự phòng: Wikimedia Commons khi iNaturalist không có ảnh giấy phép mở.
      const commons = pick.length ? [] : (await fromCommons(sci)).slice(0, PER);
      if (!pick.length && !commons.length) { entry.status = taxon ? 'no-open-photo' : 'no-match'; console.log(`– ${sci}: không có ảnh giấy phép mở (NC: ${nc.length})`); save(); continue; }
      if (commons.length) {
        const dir = path.join(OUT, sci); mkdirSync(dir, { recursive: true }); entry.files = [];
        for (const [i, c] of commons.entries()) {
          const rel = path.join(sci, `${sci.replace(/ /g, '_')}_commons${c.id}.jpg`);
          writeFileSync(path.join(OUT, rel), (await get(c.url, true)) as Buffer);
          entry.files.push(rel);
          metaRows.push([rel, sci, `Ảnh minh hoạ loài${vn ? ` ${vn}` : ''} (${sci}), không nhất thiết chụp tại Sơn Trà. Nguồn: Wikimedia Commons, ${c.page}`, `${c.author} (Wikimedia Commons)`, c.license, i === 0 ? 'true' : 'false']);
        }
        entry.status = 'ok'; console.log(`✓ ${sci}: ${commons.length} ảnh từ Commons (${commons.map((c) => c.license).join(', ')})`); save(); continue;
      }
      const dir = path.join(OUT, sci);
      mkdirSync(dir, { recursive: true });
      entry.files = [];
      for (const [i, p] of pick.entries()) {
        const buf: Buffer = await get(p.large_url, true);
        const rel = path.join(sci, `${sci.replace(/ /g, '_')}_${p.id}.jpg`);
        writeFileSync(path.join(OUT, rel), buf);
        entry.files.push(rel);
        const author = String(p.attribution ?? '').replace(/^\(c\)\s*/i, '').replace(/,?\s*(some|all) rights reserved.*$/i, '').replace(/\(CC[^)]*\)/i, '').trim() || 'iNaturalist';
        metaRows.push([
          rel, sci,
          `Ảnh minh hoạ loài${vn ? ` ${vn}` : ''} (${sci}), không nhất thiết chụp tại Sơn Trà. Nguồn: iNaturalist, ${`https://www.inaturalist.org/photos/${p.id}`}`,
          `${author} (iNaturalist)`, LABEL[p.license_code] ?? p.license_code, i === 0 ? 'true' : 'false',
        ]);
      }
      entry.status = 'ok';
      console.log(`✓ ${sci}: ${entry.files.length} ảnh (${pick.map((p) => p.license_code).join(', ')})`);
    } catch (e) {
      entry.status = 'error'; entry.note = String(e).slice(0, 200); console.log(`! ${sci}: ${entry.note}`);
      delete manifest[sci]; // lỗi mạng: lần sau thử lại
    }
    save();
  }
  save();
  // Trang duyệt ảnh bằng mắt: ảnh có watermark, chữ, sai loài... cần xoá file trước khi nhập (máy không tự phát hiện được).
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  writeFileSync(path.join(OUT, 'review.html'), `<!doctype html><meta charset="utf-8"><title>Duyệt ảnh loài</title><style>body{font:14px sans-serif;margin:16px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}figure{margin:0;border:1px solid #ccd;padding:8px}img{width:100%;height:190px;object-fit:contain;background:#eef}figcaption{font-size:12px}</style><h1>Duyệt ảnh loài (${metaRows.length} ảnh)</h1><p>Xoá file ảnh không đạt (sai loài, watermark/chữ/email, bản đồ, chất lượng kém), rồi chạy <code>import:images</code>.</p><div class="g">${metaRows.map((r) => `<figure><img loading="lazy" src="${esc(encodeURI(r[0]))}"><figcaption><b>${esc(r[1])}</b><br>${esc(r[3])} · ${esc(r[4])}<br><small>${esc(r[0])}</small></figcaption></figure>`).join('')}</div>`);
  const s = Object.values(manifest);
  console.log(`\nXong. Có ảnh: ${s.filter((x) => x.status === 'ok').length} · không khớp tên: ${s.filter((x) => x.status === 'no-match').length} · chỉ có ảnh NC/không mở: ${s.filter((x) => x.status === 'no-open-photo').length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
