/**
 * Nạp CSDL Darwin Core Sơn Trà (thư mục "CSDL_DarwinCore_SonTra") vào CSDL phần mềm.
 * Đây là nguồn dữ liệu đáng tin duy nhất: khi có xung đột, giá trị của CSDL Darwin Core thắng.
 *
 *   npm run import:dwc -- "<thư mục CSDL_DarwinCore_SonTra>" [--apply] [--no-media] [--hide-non-dwc]
 *
 * Mặc định CHỈ chạy thử (đọc, đối chiếu, in báo cáo; không ghi gì). Thêm --apply mới ghi.
 * Chạy lại nhiều lần an toàn (khoá theo taxonID, occurrenceID, eventID, mediaID, measurementID...).
 *
 *   --no-media       không xử lý ảnh
 *   --drop-foreign-images  xoá ảnh loài không đến từ thư mục CSDL (GBIF, Internet, nguồn không rõ) và file của chúng
 *   --hide-non-dwc   ẩn (published=false) các loài chưa có trong CSDL Darwin Core
 *
 * Cần DATABASE_URL (và S3_* nếu muốn ảnh vào MinIO; nếu không ảnh lưu ở UPLOAD_DIR).
 * Không bao giờ in DATABASE_URL.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import sharp from 'sharp';
import type { BasisOfRecord, ConservationStatus, Prisma, RecordStatus, TaxonGroup } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { storage } from '../lib/storage';
import { slugify } from '../modules/datasets/importers/taxonomy';
import { areaOf } from '../utils/geo';

type Row = Record<string, string>;
const argv = process.argv.slice(2);
const dir = argv.find((a) => !a.startsWith('--'));
const flag = (n: string) => argv.includes(`--${n}`);
if (!dir) {
  console.error('Cách dùng: importDwc <thư mục CSDL_DarwinCore_SonTra> [--apply] [--no-media] [--hide-non-dwc]');
  process.exit(2);
}
const APPLY = flag('apply');
const csv = (name: string): Row[] => parse(readFileSync(path.join(dir, 'data', `${name}.csv`), 'utf8'), { columns: true, bom: true, skip_empty_lines: true, trim: false, relax_column_count: true });
const clean = (v: string | undefined) => (v ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const nz = (v: string | undefined) => clean(v) || null;
const num = (v: string | undefined) => { const n = Number(clean(v)); return clean(v) !== '' && Number.isFinite(n) ? n : null; };
const log = (...a: unknown[]) => console.log(...a);

// ───────────── Phân loại ─────────────
const CLASS_GROUP: Record<string, TaxonGroup> = { Aves: 'BIRD', Mammalia: 'MAMMAL', Reptilia: 'REPTILE', Amphibia: 'AMPHIBIAN', Insecta: 'INSECT' };
const GENUS_GROUP: Record<string, TaxonGroup> = { Acridotheres: 'BIRD', Callosciurus: 'MAMMAL', Leiolepis: 'REPTILE', Schistura: 'FRESHWATER_FISH', Ungen: 'FRESHWATER_FISH' };
function groupOf(kingdom: string, cls: string, genus: string): TaxonGroup {
  if (kingdom === 'Plantae') return 'PLANT';
  if (kingdom === 'Fungi') return 'FUNGI';
  return CLASS_GROUP[cls] ?? GENUS_GROUP[genus] ?? 'INVERTEBRATE';
}

/** Khoá loài trong phần mềm: "Chi tính_ngữ" (bỏ tác giả, bậc dưới loài); chỉ có chi thì "Chi sp.". */
function speciesKey(t: Row): { key: string; rank: string } {
  const raw = clean(t.canonicalName) || clean(t.scientificName);
  const noParen = raw.replace(/\([^)]*\)?/g, ' ');
  const m = /^([A-Z][a-zA-Z-]+)\s+(?:[x×]\s+)?([a-z][a-z-]+)/.exec(noParen.replace(/([a-z])([A-Z])/g, '$1 $2')) ?? /^([A-Z][a-zA-Z-]+)\s+(?:[x×]\s+)?([a-z][a-z-]+)/.exec(noParen);
  if (m) return { key: `${m[1]} ${m[2]}`, rank: 'species' };
  const g = /^([A-Z][a-zA-Z-]+)/.exec(noParen);
  return { key: g ? `${g[1]} sp.` : raw, rank: clean(t.taxonRank) || 'genus' };
}
const canon = (name: string) => clean(name).replace(/\([^)]*\)?/g, ' ').split(/\s+/).slice(0, 2).join(' ').toLowerCase();

const IUCN_LABEL: Record<string, string> = { CR: 'Cực kỳ nguy cấp', EN: 'Nguy cấp', VU: 'Sắp nguy cấp', NT: 'Gần bị đe doạ', LC: 'Ít quan tâm', DD: 'Thiếu dữ liệu' };
const STATUS_RANK: Record<RecordStatus, number> = { GBIF: 0, VERIFY: 1, LITERATURE: 2, CONFIRMED: 3 };

// ───────────── Ngày ─────────────
function parseDwcDate(s: string): Date | null {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(clean(s));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2] ?? 1) - 1, Number(m[3] ?? 1)));
  return Number.isNaN(d.getTime()) ? null : d;
}
const BASIS: Record<string, BasisOfRecord> = { HumanObservation: 'HUMAN_OBSERVATION', PreservedSpecimen: 'PRESERVED_SPECIMEN', MachineObservation: 'MACHINE_OBSERVATION' };

const DATASETS: { code: string; name: string; match: (o: Row) => boolean; publisher: string; description: string }[] = [
  { code: 'dwc-sie-2016-2017', name: 'SIE – Phân bố động vật trên cạn bán đảo Sơn Trà 2016–2017', publisher: 'Viện Sinh thái học Miền Nam (SIE)', description: 'Điều tra động vật trên cạn bằng quan sát trực tiếp và thu mẫu, có GPS thực địa.', match: (o) => /SIE – Phân bố/.test(o.datasetName) },
  { code: 'dwc-greenviet-2021-2023', name: 'GreenViet – Điều tra Chà vá chân nâu theo tuyến 2021, 2023', publisher: 'GreenViet', description: 'Điều tra theo tuyến (line transect), mỗi tuyến lặp 3 ngày; tọa độ chuyển từ UTM 49N.', match: (o) => /GreenViet/.test(o.datasetName) },
  { code: 'dwc-nvh-2012', name: 'Nguyễn Văn Hành (2013) – Đa dạng thực vật thân gỗ, ô tiêu chuẩn', publisher: 'Nguyễn Văn Hành (luận văn)', description: '12 ô tiêu chuẩn 500 m² điều tra năm 2012; có chu vi, chiều cao, tán của từng cây. Chỉ một số ô có tọa độ.', match: (o) => /Nguyễn Văn Hành/.test(o.datasetName) },
  { code: 'dwc-bo-anh-sinh-vat', name: 'Bộ ảnh sinh vật Sơn Trà (danh sách ảnh 10-12-2026)', publisher: 'Các tác giả ảnh (xem từng ảnh)', description: 'Ảnh chụp sinh vật có định danh; ngày lấy theo EXIF, hầu hết không có tọa độ.', match: (o) => /Bộ ảnh sinh vật/.test(o.datasetName) },
  { code: 'dwc-sie-2019-anh', name: 'SIE 2019 – Ảnh minh họa loài trong báo cáo đề tài', publisher: 'Viện Sinh thái học Miền Nam (SIE)', description: 'Loài có ảnh trong báo cáo SIE 2019 (trích dẫn tài liệu, không có tọa độ).', match: (o) => /SIE 2019/.test(o.datasetName) },
];

async function main() {
  log(APPLY ? '== GHI VÀO CSDL ==' : '== CHẠY THỬ (không ghi) ==');
  const taxa = csv('taxon'), occ = csv('occurrence'), events = csv('event'), mofs = csv('measurementorfact'), refs = csv('reference'), qa = csv('qa_flags'), media = csv('multimedia'), tsrc = csv('taxon_source');

  // ── 1. Loài ──
  const existing = await prisma.species.findMany({ select: { id: true, scientificName: true, slug: true, recordStatus: true, protectionLevel: true, synonyms: true, group: true, dwcTaxonId: true } });
  const byCanon = new Map<string, (typeof existing)[number]>();
  for (const s of existing) if (!byCanon.has(canon(s.scientificName))) byCanon.set(canon(s.scientificName), s);
  const byDwcId = new Map(existing.filter((s) => s.dwcTaxonId).map((s) => [s.dwcTaxonId!, s]));
  const usedSlugs = new Set(existing.map((s) => s.slug));
  const occByTaxon = new Map<string, number>();
  for (const o of occ) occByTaxon.set(o.taxonID, (occByTaxon.get(o.taxonID) ?? 0) + 1);

  const taxonToSpecies = new Map<string, string>(); // taxonID DwC → Species.id
  const seenKey = new Map<string, string>(); // khoá → Species.id đã xử lý trong lần chạy này
  const rep = { speciesUpdated: 0, speciesCreated: 0, speciesCollapsed: 0, genusRank: 0 };
  const sensitiveSpecies = new Set<string>();
  const sensitiveByTaxon = new Set(occ.filter((o) => o.occurrence_sensitive === 'True').map((o) => o.taxonID));

  const sourcesByTaxon = new Map<string, Set<string>>();
  for (const s of tsrc) if (s.taxonID) (sourcesByTaxon.get(s.taxonID) ?? sourcesByTaxon.set(s.taxonID, new Set()).get(s.taxonID)!).add(clean(s.source).replace(/ \(.*\)$/, ''));

  const nameIdx = (t: Row) => (clean(t.vernacularName_vi).split(/\s*[;,]\s*/)[0] || '').trim();
  const newSlug = (key: string) => { let slug = slugify(key) || 'loai'; if (usedSlugs.has(slug)) slug = `${slug}-${Date.now().toString(36)}`; usedSlugs.add(slug); return slug; };

  for (const t of taxa) {
    const { key, rank } = speciesKey(t);
    if (rank !== 'species') rep.genusRank++;
    const kingdom = clean(t.kingdom), cls = clean(t.class), genus = clean(t.genus) || key.split(' ')[0];
    const group = groupOf(kingdom, cls, genus);
    const vi = nameIdx(t);
    const altNames = clean(t.vernacularName_vi).split(/\s*[;,]\s*/).slice(1).filter(Boolean);
    const sourcesList = [...(clean(t.sources) ? clean(t.sources).split(' | ') : [])].map((s) => s.replace(/ \(.*\)$/, '').trim()).filter(Boolean);
    const iucn = clean(t.iucn_2026) as ConservationStatus | '';
    const tt27 = clean(t.tt27_2025).replace(/ ?[–-] ?Ưu tiên bảo vệ| \(Ưu tiên bảo vệ\)/, '') || null;
    const threatened = ['CR', 'EN'].includes(clean(t.vn_redlist_2024)) || ['CR', 'EN'].includes(iucn) || /^IB/.test(tt27 ?? '');
    const nOcc = Number(t.n_occurrences) || occByTaxon.get(t.taxonID) || 0;
    const prior = seenKey.get(key);
    if (prior) { taxonToSpecies.set(t.taxonID, prior); rep.speciesCollapsed++; if (threatened || sensitiveByTaxon.has(t.taxonID)) sensitiveSpecies.add(prior); continue; }
    const found = byDwcId.get(t.taxonID) ?? byCanon.get(canon(key));
    const data = {
      dwcTaxonId: t.taxonID, inDwc: true, taxonRank: rank, dataSource: 'dwc',
      ...(vi ? { name: vi } : {}),
      ...(nz(t.vernacularName_en) ? { enName: nz(t.vernacularName_en) } : {}),
      ...(nz(t.scientificNameAuthorship) ? { authorship: nz(t.scientificNameAuthorship) } : {}),
      ...(kingdom ? { kingdom } : {}), ...(nz(t.phylum) ? { phylum: nz(t.phylum) } : {}),
      ...(cls ? { taxonClass: cls } : {}), ...(nz(t.order) ? { taxonOrder: nz(t.order) } : {}),
      ...(nz(t.family) ? { family: nz(t.family) } : {}), genus,
      ...(clean(t.vn_redlist_2024) ? { redBook: clean(t.vn_redlist_2024) } : {}),
      ...(iucn ? { status: iucn, iucnText: `${iucn} – ${IUCN_LABEL[iucn] ?? ''} (IUCN 2026)`.replace(' –  ', ' ') } : {}),
      tt27, lifeForm: nz(t.lifeForm), useValue: nz(t.useValue),
      dwcSources: [...new Set([...sourcesList, ...(sourcesByTaxon.get(t.taxonID) ?? [])])] as Prisma.InputJsonValue,
    };
    const recordStatus: RecordStatus = nOcc > 0 ? 'CONFIRMED' : 'LITERATURE';
    let id: string;
    if (found) {
      const syn = altNames.filter((n) => !(found.synonyms ?? '').includes(n));
      id = found.id;
      rep.speciesUpdated++;
      if (APPLY) {
        await prisma.species.update({
          where: { id },
          data: {
            ...data,
            ...(syn.length ? { synonyms: [found.synonyms, `Tên khác: ${syn.join('; ')}`].filter(Boolean).join('\n') } : {}),
            ...(STATUS_RANK[recordStatus] > STATUS_RANK[found.recordStatus] ? { recordStatus } : {}),
            published: true,
          },
        });
      }
      if (threatened && found.protectionLevel === 3) sensitiveSpecies.add(id);
    } else {
      rep.speciesCreated++;
      id = `dry-${key}`;
      if (APPLY) {
        const created = await prisma.species.create({
          data: {
            ...data, slug: newSlug(key), tag: (key[0] + (key.split(' ')[1]?.[0] ?? '')).slice(0, 4), name: vi || key, scientificName: key,
            group, status: (data.status as ConservationStatus | undefined) ?? 'NE', recordStatus,
            synonyms: altNames.length ? `Tên khác: ${altNames.join('; ')}` : null,
            protectionLevel: threatened ? 2 : 3, protectionReason: threatened ? 'Loài nguy cấp/ưu tiên bảo vệ (theo CSDL Darwin Core)' : null,
          },
        });
        id = created.id;
      }
    }
    seenKey.set(key, id);
    taxonToSpecies.set(t.taxonID, id);
    if (sensitiveByTaxon.has(t.taxonID)) sensitiveSpecies.add(id);
  }

  // Bản ghi chưa gắn taxonID (tên Việt chưa tra được tên khoa học): tạo "loài" tạm theo tên Việt.
  const orphan = new Map<string, string>();
  for (const o of occ.filter((o) => !taxonToSpecies.has(o.taxonID))) {
    const vi = clean(o.vernacularName) || 'Không rõ tên';
    const key = `${clean(o.kingdom) || 'Plantae'} sp. (${vi})`;
    if (orphan.has(key)) continue;
    let sp = byCanon.get(canon(key)) ?? existing.find((s) => s.scientificName === key);
    let id = sp?.id ?? `dry-${key}`;
    if (!sp && APPLY) {
      id = (await prisma.species.upsert({
        where: { scientificName: key }, update: {},
        create: { slug: newSlug(key), tag: 'sp', name: vi, scientificName: key, group: groupOf(clean(o.kingdom) || 'Plantae', clean(o.class), ''), kingdom: clean(o.kingdom) || 'Plantae', taxonRank: 'kingdom', inDwc: true, dataSource: 'dwc', recordStatus: 'CONFIRMED', dwcSources: [] },
      })).id;
    }
    orphan.set(key, id);
  }
  log('Loài:', rep, '· loài tạm theo tên Việt:', orphan.size);

  // ── 2. Bộ dữ liệu, đợt khảo sát ──
  const datasetId = new Map<string, string>();
  for (const d of DATASETS) {
    if (!APPLY) { datasetId.set(d.code, `dry-${d.code}`); continue; }
    const row = await prisma.dataset.upsert({
      where: { code: d.code },
      update: { name: d.name, publisher: d.publisher, description: d.description, status: 'PUBLISHED' },
      create: { code: d.code, name: d.name, kind: 'OCCURRENCE', publisher: d.publisher, description: d.description, sourceFile: 'CSDL_DarwinCore_SonTra', status: 'PUBLISHED' },
    });
    datasetId.set(d.code, row.id);
  }
  const eventById = new Map(events.map((e) => [e.eventID, e]));
  const eventRowId = new Map<string, string>();
  if (APPLY) {
    for (const e of events) {
      const data = { parentCode: nz(e.parentEventID), type: clean(e.eventType), protocol: nz(e.samplingProtocol), dateLabel: nz(e.eventDate), startDate: parseDwcDate(e.eventDate), locality: nz(e.locality), sampleSize: num(e.sampleSizeValue), sampleUnit: nz(e.sampleSizeUnit), lat: num(e.decimalLatitude), lng: num(e.decimalLongitude) };
      const r = await prisma.surveyEvent.upsert({ where: { code: e.eventID }, update: data, create: { code: e.eventID, ...data } });
      eventRowId.set(e.eventID, r.id);
    }
  }
  log('Đợt khảo sát:', events.length);

  // ── 3. Ghi nhận ──
  const skippedObs: string[] = [];
  const obsData = new Map<string, Prisma.ObservationUncheckedCreateInput>();
  const sensitiveObsLevelUp = new Set<string>();
  for (const o of occ) {
    const orphanKey = `${clean(o.kingdom) || 'Plantae'} sp. (${clean(o.vernacularName) || 'Không rõ tên'})`;
    const speciesId = taxonToSpecies.get(o.taxonID) ?? orphan.get(orphanKey);
    const ds = DATASETS.find((d) => d.match(o));
    if (!speciesId || !ds) { skippedObs.push(o.occurrenceID); continue; }
    const real = o.coord_source !== 'generalised_SonTra' && clean(o.decimalLatitude) !== '' && clean(o.decimalLongitude) !== '';
    const lat = real ? num(o.decimalLatitude) : null, lng = real ? num(o.decimalLongitude) : null;
    const ev = eventById.get(o.eventID);
    const date = parseDwcDate(o.eventDate) ?? parseDwcDate(ev?.eventDate ?? '') ?? (clean(o.year) ? parseDwcDate(String(parseInt(o.year))) : null);
    const exactDay = /^\d{4}-\d{2}-\d{2}$/.test(clean(o.eventDate));
    const unc = num(o.coordinateUncertaintyInMeters);
    const sensitive = o.occurrence_sensitive === 'True';
    const place = nz(ev && ['Plot', 'Transect'].includes(ev.eventType) ? ev.locality : o.locality) ?? 'Khu bảo tồn thiên nhiên Sơn Trà';
    const bits = [nz(o.occurrenceRemarks), nz(o.eventRemarks)].filter(Boolean);
    obsData.set(o.occurrenceID, {
      externalId: o.occurrenceID, speciesId, datasetId: datasetId.get(ds.code)!, status: 'APPROVED', reviewedAt: new Date(),
      basisOfRecord: BASIS[clean(o.basisOfRecord)] ?? 'OTHER', identifiedBy: nz(o.identifiedBy), preparations: nz(o.preparations),
      place, area: lat != null && lng != null ? areaOf(lat, lng) : null, note: bits.length ? bits.join(' · ') : null,
      count: Number.isFinite(parseInt(o.individualCount)) && parseInt(o.individualCount) > 0 ? parseInt(o.individualCount) : null,
      lat, lng, observedAt: date, dateLabel: exactDay ? null : nz(o.eventDate) ?? nz(o.year),
      eventId: eventRowId.get(o.eventID) ?? null, recordedBy: nz(o.recordedBy), habitat: nz(o.habitat),
      coordSource: real ? nz(o.coord_source) : null, coordUncertaintyM: real && unc != null ? Math.round(unc) : null,
      sensitive, sourceRef: [nz(o.source_file)?.split('/').pop(), nz(o.source_row)].filter(Boolean).join(' · ') || null,
    });
    if (sensitive) sensitiveObsLevelUp.add(speciesId);
  }
  const noDate = [...obsData.values()].filter((d) => !d.observedAt).length;
  const noCoord = [...obsData.values()].filter((d) => d.lat == null).length;
  log(`Ghi nhận: ${obsData.size}/${occ.length} hợp lệ · bỏ qua ${skippedObs.length} · không rõ ngày ${noDate} · không có toạ độ thực ${noCoord}`);

  const obsId = new Map<string, string>();
  if (APPLY) {
    const have = new Map((await prisma.observation.findMany({ where: { externalId: { in: [...obsData.keys()] } }, select: { id: true, externalId: true } })).map((r) => [r.externalId!, r.id]));
    const fresh = [...obsData.values()].filter((d) => !have.has(d.externalId!));
    for (let i = 0; i < fresh.length; i += 500) await prisma.observation.createMany({ data: fresh.slice(i, i + 500), skipDuplicates: true });
    for (const [ext, id] of have) { const { externalId: _e, ...rest } = obsData.get(ext)!; await prisma.observation.update({ where: { id }, data: rest as Prisma.ObservationUncheckedUpdateInput }); }
    const all = await prisma.observation.findMany({ where: { externalId: { in: [...obsData.keys()] } }, select: { id: true, externalId: true } });
    for (const r of all) obsId.set(r.externalId!, r.id);
    log(`  mới ${fresh.length} · cập nhật ${have.size}`);
  }

  // ── 4. Số đo ──
  if (APPLY) {
    const rows: Prisma.MeasurementCreateManyInput[] = [];
    for (const m of mofs) {
      const observationId = m.id_type === 'occurrence' ? obsId.get(m.id) : undefined;
      const eventId = m.id_type === 'event' ? eventRowId.get(m.id) : undefined;
      if (!observationId && !eventId) continue;
      const v = num(m.measurementValue);
      rows.push({ code: m.measurementID, observationId, eventId, type: clean(m.measurementType), valueNum: v, valueText: v == null ? nz(m.measurementValue) : null, unit: nz(m.measurementUnit), method: nz(m.measurementMethod) });
    }
    for (let i = 0; i < rows.length; i += 1000) await prisma.measurement.createMany({ data: rows.slice(i, i + 1000), skipDuplicates: true });
    log('Số đo:', rows.length, '/', mofs.length);
  }

  // ── 5. Tài liệu tham khảo, cờ chất lượng ──
  const refRows = refs.filter((r) => !clean(r.duplicate_of) && (clean(r.title) || ['pdf', 'doc', 'docx'].includes(clean(r.file_type)))).map((r): Row => ({ ...r, title: clean(r.title) || clean(r.file_name).replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim() }));
  if (APPLY) {
    for (const r of refRows) {
      const data = { title: clean(r.title), authors: nz(r.author), year: Number.isFinite(parseInt(r.year)) ? parseInt(r.year) : null, publisher: nz(r.publisher), link: nz(r.link), fileType: nz(r.file_type) };
      await prisma.reference.upsert({ where: { code: r.referenceID }, update: data, create: { code: r.referenceID, ...data } });
    }
    // Giữ lại các cờ đã xử lý (theo bảng + mã bản ghi + loại cờ); chỉ làm mới các cờ chưa xử lý.
    const kept = await prisma.qaFlag.findMany({ where: { resolvedAt: { not: null } }, select: { tableName: true, recordCode: true, flag: true } });
    const keptKeys = new Set(kept.map((k) => `${k.tableName}|${k.recordCode}|${k.flag}`));
    await prisma.qaFlag.deleteMany({ where: { resolvedAt: null } });
    await prisma.qaFlag.createMany({ data: qa.map((q) => ({ tableName: clean(q.table), recordCode: clean(q.record_id), flag: clean(q.flag), detail: clean(q.detail) })).filter((q) => !keptKeys.has(`${q.tableName}|${q.recordCode}|${q.flag}`)) });
  }
  log('Tài liệu có tiêu đề:', refRows.length, '· cờ chất lượng:', qa.length);

  // ── 6. Bảo vệ vị trí loài nhạy cảm ──
  const raise = [...new Set([...sensitiveSpecies, ...sensitiveObsLevelUp])].filter((id) => !id.startsWith('dry-'));
  if (APPLY) {
    const lvl3 = await prisma.species.findMany({ where: { id: { in: raise }, protectionLevel: 3 }, select: { id: true, scientificName: true } });
    for (const s of lvl3) {
      await prisma.species.update({ where: { id: s.id }, data: { protectionLevel: 2, protectionReason: 'Loài CR/EN hoặc nhóm IB: bảo vệ vị trí (theo CSDL Darwin Core)' } });
      await prisma.auditLog.create({ data: { action: 'species.protection.change', speciesId: s.id, detail: '3 -> 2 (nhập CSDL Darwin Core)' } });
    }
    log('Nâng mức bảo vệ vị trí 3→2:', lvl3.length, 'loài');
  } else log('Loài sẽ nâng mức bảo vệ vị trí (ước tính):', raise.length);

  // ── 7. Ảnh ──
  if (!flag('no-media')) {
    // Ảnh không ghi taxonID thì lấy loài theo bản ghi ghi nhận của ảnh.
    const occTaxon = new Map(occ.map((o) => [o.occurrenceID, o.taxonID]));
    for (const m of media) if (!m.taxonID && m.occurrenceID) m.taxonID = occTaxon.get(m.occurrenceID) ?? '';
    await importMedia(media, taxonToSpecies, obsId);
  }

  // ── 7b. Ảnh ngoài thư mục CSDL ──
  if (flag('drop-foreign-images')) {
    const foreign = await prisma.speciesImage.findMany({ where: { OR: [{ mediaCode: null }, { credit: { contains: 'Internet' } }] }, select: { id: true, fileKey: true, speciesId: true, isPrimary: true } });
    log(`Ảnh không thuộc thư mục CSDL: ${foreign.length}${APPLY ? ' — xoá' : ' (chạy thử)'}`);
    if (APPLY) {
      for (const f of foreign) {
        await prisma.speciesImage.delete({ where: { id: f.id } });
        await Promise.all([storage.remove(`species/${f.fileKey}.webp`), storage.remove(`species/${f.fileKey}-thumb.webp`)]).catch(() => undefined);
      }
    }
  }

  // ── 8. Loài ngoài CSDL Darwin Core ──
  const nonDwc = await prisma.species.count({ where: { inDwc: false, published: true } });
  log(`Loài hiện có trên phần mềm mà CSDL Darwin Core không có: ${APPLY ? nonDwc : existing.length - [...byCanon.keys()].filter((k) => taxa.some((t) => canon(speciesKey(t).key) === k)).length}`);
  if (APPLY && flag('hide-non-dwc')) {
    const r = await prisma.species.updateMany({ where: { inDwc: false }, data: { published: false } });
    log('Đã ẩn', r.count, 'loài chưa có trong CSDL Darwin Core');
  }
  log(APPLY ? 'Xong.' : 'Chạy thử xong (chưa ghi gì). Thêm --apply để ghi.');
}

async function importMedia(media: Row[], taxonToSpecies: Map<string, string>, obsId: Map<string, string>) {
  // Chỉ nhận ảnh có tác giả xác định; ảnh "Internet (không rõ tác giả)" bị loại.
  const todo = media.filter((m) => clean(m.identification_status) === 'đã định danh' && m.taxonID && taxonToSpecies.has(m.taxonID) && !/internet/i.test(`${m.creator} ${m.rightsHolder}`));
  const skipped = media.length - todo.length;
  let done = 0, had = 0, failed = 0, thumbOnly = 0;
  if (!APPLY) { log(`Ảnh: ${todo.length} sẽ nạp, ${skipped} bỏ qua (chưa định danh hoặc chưa gắn loài).`); return; }
  const speciesRows = new Map((await prisma.species.findMany({ where: { id: { in: [...new Set(todo.map((m) => taxonToSpecies.get(m.taxonID)!))] } }, select: { id: true, scientificName: true } })).map((s) => [s.id, s]));
  for (const m of todo) {
    if (await prisma.speciesImage.findUnique({ where: { mediaCode: m.mediaID }, select: { id: true } })) { had++; continue; }
    const speciesId = taxonToSpecies.get(m.taxonID)!;
    let file = path.join(dir!, clean(m.identifier));
    if (!existsSync(file)) { file = path.join(dir!, clean(m.thumbnail)); thumbOnly++; }
    if (!existsSync(file)) { failed++; continue; }
    try {
      const buf = readFileSync(file);
      const full = await sharp(buf).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      const thumb = await sharp(buf).rotate().resize({ width: 480, height: 480, fit: 'cover', position: sharp.strategy.attention }).webp({ quality: 78 }).toBuffer();
      const sp = speciesRows.get(speciesId)!;
      const fileKey = `${slugify(sp.scientificName).slice(0, 60)}-${m.mediaID.replace('STMED-', '')}`;
      await storage.put(`species/${fileKey}.webp`, full.data, 'image/webp');
      await storage.put(`species/${fileKey}-thumb.webp`, thumb, 'image/webp');
      const last = await prisma.speciesImage.findFirst({ where: { speciesId }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
      await prisma.speciesImage.create({
        data: {
          speciesId, fileKey, mediaCode: m.mediaID, width: full.info.width, height: full.info.height, sourceHash: clean(m.sha1) || null,
          caption: nz(m.description), credit: nz(m.creator) ?? nz(m.rightsHolder), license: nz(m.license),
          observationId: obsId.get(m.occurrenceID) ?? null, takenAt: parseDwcDate(m.created), camera: nz(m.camera),
          sortOrder: (last?.sortOrder ?? -1) + 1,
        },
      });
      if (++done % 25 === 0) log(`  ảnh ${done}/${todo.length}`);
    } catch (e) { failed++; console.error(`  ảnh ${m.mediaID} lỗi: ${(e as Error).message}`); }
  }
  // Ảnh của CSDL Darwin Core lên đầu: mỗi loài có ảnh DwC thì ảnh DwC đầu tiên làm ảnh đại diện.
  const ids = [...new Set(todo.map((m) => taxonToSpecies.get(m.taxonID)!))];
  for (const id of ids) {
    const first = await prisma.speciesImage.findFirst({ where: { speciesId: id, mediaCode: { not: null } }, orderBy: { sortOrder: 'asc' } });
    if (!first) continue;
    await prisma.speciesImage.updateMany({ where: { speciesId: id }, data: { isPrimary: false } });
    await prisma.speciesImage.update({ where: { id: first.id }, data: { isPrimary: true } });
  }
  log(`Ảnh: nạp ${done} · đã có ${had} · lỗi ${failed} · chỉ có bản thu nhỏ ${thumbOnly} · bỏ qua ${skipped} (chưa định danh/không gắn loài)`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
