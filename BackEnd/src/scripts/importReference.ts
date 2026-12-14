/**
 * Nhập danh lục & hồ sơ loài từ gói bàn giao lần 4 (data/loai.json) và tính lại khu vực điểm ghi nhận.
 *
 *   npm run import:reference -- "<đường dẫn>/data/loai.json" [--apply]
 *
 * Mặc định CHẠY THỬ. Quy tắc hợp nhất (khớp theo tên khoa học):
 *  - Loài đã có: chỉ BỔ SUNG trường mới (Sách Đỏ, CITES, mức bảo vệ, hồ sơ nhận dạng/sinh thái...). Không ghi đè tên Việt,
 *    mô tả, sinh cảnh, mức IUCN, ảnh... đã được biên tập trong hệ thống (chỉ điền khi đang trống).
 *  - Loài chưa có: tạo mới (tên hiển thị tạm = tên khoa học nếu chưa có tên Việt).
 *  - Loài có trong CSDL mà không có trong gói: giữ nguyên, tự tính mức bảo vệ theo quy tắc.
 * Chạy lại nhiều lần an toàn.
 */
import { readFileSync } from 'node:fs';
import type { ConservationStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { slugify } from '../modules/datasets/importers/taxonomy';
import { GROUP_FROM_VI, RECORD_FROM_CODE, deriveProtectionLevel } from '../modules/species/profile';
import { areaOf } from '../utils/geo';

interface Ref {
  id: number; sci: string; vn?: string; auth?: string; rank?: string; syn?: string; ssyn?: string | string[];
  tx?: string[]; grp: string; hab?: string; iucn?: string; iucnTxt?: string; sd?: string; sdTxt?: string;
  nd?: string; ts?: string; cites?: string; sens?: number; roles?: string[]; ende?: unknown; feat?: number;
  rec?: string; st?: string; recSrc?: string; idf?: string; eco?: string; use?: string; visit?: string;
  refs?: string[]; src?: string; lv?: number; lvWhy?: string; en?: string;
}

const IUCN_OK = new Set(['CR', 'EN', 'VU', 'NT', 'LC', 'DD']);
const clean = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim() !== 'Chưa có dữ liệu' ? v.trim() : null);

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const apply = args.includes('--apply');
  if (!file) {
    console.error('Cách dùng: importReference <loai.json> [--apply]');
    process.exit(2);
  }
  const rows = JSON.parse(readFileSync(file, 'utf8')) as Ref[];
  const existing = await prisma.species.findMany();
  const bySci = new Map(existing.map((s) => [s.scientificName, s]));
  const slugs = new Set(existing.map((s) => s.slug));

  let created = 0, enriched = 0, unchanged = 0;
  const skipped: string[] = [];
  const seenSci = new Set<string>();
  const ops: Prisma.PrismaPromise<unknown>[] = [];

  for (const r of rows) {
    const sci = r.sci?.trim();
    const group = GROUP_FROM_VI[r.grp];
    if (!sci || !group) { skipped.push(`${r.sci ?? '?'} (nhóm "${r.grp}")`); continue; }
    if (seenSci.has(sci)) continue;
    seenSci.add(sci);

    const tx = r.tx ?? [];
    const iucn = r.iucn && IUCN_OK.has(r.iucn) ? (r.iucn as ConservationStatus) : null;
    const ssyn = Array.isArray(r.ssyn) ? r.ssyn.join('; ') : r.ssyn;
    const ex = bySci.get(sci);
    const extra = {
      enName: clean(r.en),
      kingdom: clean(tx[0]),
      phylum: clean(tx[1]),
      synonyms: [clean(r.syn), clean(ssyn)].filter(Boolean).join('; ') || null,
      redBook: r.sd && ['CR', 'EN', 'VU'].includes(r.sd) ? r.sd : null,
      redBookText: clean(r.sdTxt),
      iucnText: clean(r.iucnTxt),
      decree85: clean(r.nd),
      fisheries: clean(r.ts),
      cites: clean(r.cites),
      protectionLevel: deriveProtectionLevel({ explicit: r.lv, status: iucn ?? ex?.status, redBook: r.sd, decree85: r.nd, fisheries: r.ts, cites: r.cites }),
      protectionReason: clean(r.lvWhy),
      roles: [...(r.roles ?? []), ...(r.ende ? ['dh'] : [])] as Prisma.InputJsonValue,
      recordStatus: RECORD_FROM_CODE[r.rec ?? ''] ?? 'LITERATURE',
      recordSource: clean(r.recSrc),
      identification: clean(r.idf),
      ecology: clean(r.eco),
      uses: clean(r.use),
      visitNote: clean(r.visit),
      refs: (r.refs ?? []) as Prisma.InputJsonValue,
      dataSource: clean(r.src),
      published: r.st !== 'pending',
    } as const;

    if (!ex) {
      let slug = slugify(sci);
      if (slugs.has(slug)) slug = `${slug}-${r.id}`;
      slugs.add(slug);
      created++;
      ops.push(prisma.species.create({
        data: {
          ...extra, slug, tag: (sci[0].toUpperCase() + (sci.split(' ')[1]?.[0] ?? '').toLowerCase()).slice(0, 4),
          name: clean(r.vn) ?? sci, scientificName: sci, authorship: clean(r.auth), group,
          taxonClass: clean(tx[2]), taxonOrder: clean(tx[3]), family: clean(tx[4]), genus: clean(tx[5]) ?? sci.split(' ')[0],
          status: iucn ?? 'NE', habitat: clean(r.hab), featured: r.feat === 1,
        },
      }));
      continue;
    }

    // Loài đã có: không đè dữ liệu đã biên tập.
    const data: Prisma.SpeciesUpdateInput = { ...extra };
    if (ex.name === ex.scientificName && clean(r.vn)) data.name = clean(r.vn)!;
    if (!ex.authorship && clean(r.auth)) data.authorship = clean(r.auth);
    if (!ex.habitat && clean(r.hab)) data.habitat = clean(r.hab);
    if (ex.status === 'NE' && iucn) data.status = iucn;
    if (!ex.taxonClass && clean(tx[2])) data.taxonClass = clean(tx[2]);
    if (!ex.taxonOrder && clean(tx[3])) data.taxonOrder = clean(tx[3]);
    if (!ex.family && clean(tx[4])) data.family = clean(tx[4]);
    if (r.feat === 1 && !ex.featured) data.featured = true;
    enriched++;
    ops.push(prisma.species.update({ where: { id: ex.id }, data }));
  }

  // Loài có sẵn trong CSDL mà gói không có: chỉ tính mức bảo vệ theo quy tắc.
  const levelOnly = existing.filter((s) => !seenSci.has(s.scientificName));
  for (const s of levelOnly) {
    const lv = deriveProtectionLevel({ status: s.status, redBook: s.redBook, decree85: s.decree85, fisheries: s.fisheries, cites: s.cites });
    if (lv !== s.protectionLevel) ops.push(prisma.species.update({ where: { id: s.id }, data: { protectionLevel: lv } }));
    else unchanged++;
  }

  console.log(`${apply ? 'GHI' : 'CHẠY THỬ'}: tạo mới ${created} loài, bổ sung hồ sơ cho ${enriched} loài, ${levelOnly.length} loài ngoài gói (${unchanged} không đổi mức bảo vệ).`);
  if (skipped.length) console.log(`Bỏ qua ${skipped.length}: ${skipped.slice(0, 10).join('; ')}`);

  const obs = await prisma.observation.findMany({ where: { lat: { not: null }, lng: { not: null } }, select: { id: true, lat: true, lng: true, area: true } });
  const areaOps = obs.map((o) => ({ id: o.id, area: areaOf(o.lat, o.lng) })).filter((o, i) => o.area !== obs[i].area);
  console.log(`Khu vực: ${areaOps.length}/${obs.length} điểm ghi nhận cần cập nhật.`);

  if (!apply) { console.log('Chưa ghi gì. Thêm --apply để áp dụng.'); return; }
  for (let i = 0; i < ops.length; i += 100) await prisma.$transaction(ops.slice(i, i + 100));
  for (let i = 0; i < areaOps.length; i += 200) {
    await prisma.$transaction(areaOps.slice(i, i + 200).map((o) => prisma.observation.update({ where: { id: o.id }, data: { area: o.area } })));
  }
  console.log('Đã ghi.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
