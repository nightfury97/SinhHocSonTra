import express, { Router } from 'express';
import path from 'node:path';
import { authenticate, authorize } from '../../middleware/auth';
import { storage } from '../../lib/storage';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { optionalAuthenticate } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { canSeeCoords, createAuditor, loadAccess } from '../coords/access';
import { MEDIA_URL_PREFIX } from '../species/images';
import { fold } from '../../utils/fold';

/**
 * Dữ liệu lấy từ CSDL Darwin Core Sơn Trà: ghi nhận theo loài, số đo, đợt khảo sát, tài liệu tham khảo.
 * Công khai; toạ độ của loài được bảo vệ bị bỏ theo quy tắc chung (xem coords/access).
 */
const router = Router();

/** Bản không dấu của văn bản kèm bảng ánh xạ vị trí về văn bản gốc (để cắt đoạn trích có dấu). */
function foldMap(text: string) {
  let out = ''; const map: number[] = []; let lastSpace = false;
  for (let i = 0; i < text.length; i++) {
    let f = text[i].normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
    if (/\s/.test(f)) { if (lastSpace || !out) continue; f = ' '; lastSpace = true; } else lastSpace = false;
    for (const c of f) { out += c; map.push(i); }
  }
  return { out, map };
}
/** Đoạn trích quanh lần xuất hiện đầu tiên của `needle` (đã bỏ dấu); trả null nếu không thấy. */
function snippetOf(text: string, needle: string, radius = 110) {
  const { out, map } = foldMap(text);
  const at = out.indexOf(needle);
  if (at < 0) return null;
  const hs = map[at], he = map[at + needle.length - 1] + 1;
  const a = Math.max(0, hs - radius), b = Math.min(text.length, he + radius);
  const flat = text.slice(a, b).replace(/\s/g, ' ');
  return { snippet: (a > 0 ? '…' : '') + flat + (b < text.length ? '…' : ''), hit: [hs - a + (a > 0 ? 1 : 0), he - a + (a > 0 ? 1 : 0)] as [number, number], count: out.split(needle).length - 1 };
}
const docInfo = (r: { id: string; title: string; authors: string | null; year: number | null; topic: string | null; pageCount: number | null; fileKey: string | null; indexed: boolean; publisher?: string | null; link?: string | null }) =>
  ({ id: r.id, title: r.title, authors: r.authors, year: r.year, topic: r.topic, pageCount: r.pageCount, hasFile: !!r.fileKey, indexed: r.indexed, publisher: r.publisher ?? null, link: r.link && /^https?:\/\//.test(r.link) ? r.link : null });

/** Thư viện tài liệu: danh sách theo chủ đề, hoặc tìm toàn văn (không phân biệt dấu) kèm đoạn trích và số trang. Công khai. */
router.get(
  '/library',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const topic = typeof req.query.topic === 'string' && req.query.topic ? req.query.topic : undefined;
    const refs = await prisma.reference.findMany({
      orderBy: [{ year: 'desc' }, { title: 'asc' }],
      select: { id: true, title: true, authors: true, year: true, topic: true, pageCount: true, fileKey: true, indexed: true, publisher: true, link: true },
    });
    const topics = Object.entries(refs.reduce<Record<string, number>>((a, r) => { const t = r.topic ?? 'Khác'; a[t] = (a[t] ?? 0) + 1; return a; }, {})).map(([name, count]) => ({ name, count }));
    const inTopic = new Map(refs.filter((r) => !topic || (r.topic ?? 'Khác') === topic).map((r) => [r.id, r]));
    if (!q) { res.json({ topics, docs: [...inTopic.values()].map(docInfo), results: null }); return; }
    const fq = fold(q);
    if (fq.length < 2) throw ApiError.badRequest('Nhập ít nhất 2 ký tự.');
    const tokens = fq.split(' ').filter(Boolean);
    const pages = await prisma.referencePage.findMany({
      where: { referenceId: { in: [...inTopic.keys()] }, AND: tokens.map((t) => ({ folded: { contains: t } })) },
      select: { referenceId: true, page: true, text: true },
      take: 600,
    });
    const byDoc = new Map<string, { page: number; snippet: string; hit: [number, number]; count: number; phrase: boolean }[]>();
    for (const p of pages) {
      const exact = snippetOf(p.text, fq);
      const sn = exact ?? snippetOf(p.text, tokens[0]);
      if (!sn) continue;
      byDoc.set(p.referenceId, [...(byDoc.get(p.referenceId) ?? []), { page: p.page, ...sn, phrase: !!exact }]);
    }
    // Tài liệu có cụm từ nguyên văn thì chỉ giữ các trang có cụm đó; trang chỉ khớp rời từng từ xếp sau.
    for (const [id, hits] of byDoc) if (hits.some((h) => h.phrase)) byDoc.set(id, hits.filter((h) => h.phrase));
    const results = [...byDoc.entries()].map(([id, hits]) => ({
      doc: docInfo(inTopic.get(id)!), totalPages: hits.length, total: hits.reduce((a, h) => a + h.count, 0),
      hits: hits.sort((a, b) => b.count - a.count || a.page - b.page).slice(0, 4),
    })).sort((a, b) => Number(b.hits.some((h) => h.phrase)) - Number(a.hits.some((h) => h.phrase)) || b.total - a.total).slice(0, 40);
    res.json({ topics, docs: null, results, query: q });
  })
);

/** Tài liệu nhắc đến một loài (tìm theo tên khoa học trong chữ của tài liệu). Công khai. */
router.get(
  '/species/:id/documents',
  asyncHandler(async (req, res) => {
    const sp = await prisma.species.findUnique({ where: { id: req.params.id }, select: { scientificName: true, published: true } });
    if (!sp || !sp.published || / sp\.| sp\. \(/.test(sp.scientificName)) { res.json([]); return; }
    const fq = fold(sp.scientificName);
    const pages = await prisma.referencePage.findMany({
      where: { folded: { contains: fq } },
      select: { referenceId: true, page: true, text: true, reference: { select: { id: true, title: true, authors: true, year: true, topic: true, pageCount: true, fileKey: true, indexed: true } } },
      take: 300,
    });
    const byDoc = new Map<string, { doc: ReturnType<typeof docInfo>; hits: { page: number; snippet: string; hit: [number, number] }[] }>();
    for (const p of pages) {
      const sn = snippetOf(p.text, fq);
      if (!sn) continue;
      const e = byDoc.get(p.referenceId) ?? { doc: docInfo(p.reference), hits: [] };
      e.hits.push({ page: p.page, snippet: sn.snippet, hit: sn.hit });
      byDoc.set(p.referenceId, e);
    }
    res.json([...byDoc.values()].sort((a, b) => b.hits.length - a.hits.length).map((e) => ({ ...e, pages: e.hits.map((h) => h.page).sort((x, y) => x - y), hits: e.hits.slice(0, 2) })));
  })
);
const PUBLISHED = { OR: [{ datasetId: null }, { dataset: { status: 'PUBLISHED' as const } }] };

/** Ghi nhận của một loài (kèm số đo, ảnh) + thống kê số đo cây. */
router.get(
  '/species/:id/records',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const species = await prisma.species.findUnique({ where: { id: req.params.id }, select: { id: true, protectionLevel: true, published: true } });
    if (!species || !species.published) throw ApiError.notFound('Species not found');
    const access = await loadAccess(req.user);
    const audit = createAuditor(access, 'coords.view.species-records');
    const ok = canSeeCoords(access, species.protectionLevel, species.id);

    const [rows, total, stats] = await Promise.all([
      prisma.observation.findMany({
        where: { speciesId: species.id, status: 'APPROVED', ...PUBLISHED },
        orderBy: [{ observedAt: 'desc' }, { createdAt: 'desc' }],
        take: 200,
        select: {
          id: true, observedAt: true, dateLabel: true, place: true, area: true, count: true, recordedBy: true, habitat: true, basisOfRecord: true,
          lat: true, lng: true, coordSource: true, coordUncertaintyM: true, sensitive: true, note: true,
          dataset: { select: { code: true, name: true } },
          event: { select: { code: true, type: true, locality: true } },
          measurements: { select: { type: true, valueNum: true, valueText: true, unit: true }, orderBy: { type: 'asc' } },
          images: { select: { fileKey: true, credit: true }, take: 1 },
        },
      }),
      prisma.observation.count({ where: { speciesId: species.id, status: 'APPROVED', ...PUBLISHED } }),
      prisma.$queryRaw<{ type: string; unit: string | null; n: bigint; avg: number; min: number; max: number }[]>`
        SELECT m.type AS type, m.unit AS unit, COUNT(*) AS n, AVG(m.valueNum) AS avg, MIN(m.valueNum) AS min, MAX(m.valueNum) AS max
        FROM Measurement m JOIN Observation o ON o.id = m.observationId
        WHERE o.speciesId = ${species.id} AND m.valueNum IS NOT NULL GROUP BY m.type, m.unit ORDER BY m.type`,
    ]);

    const items = rows.map(({ images, lat, lng, note, ...r }) => {
      if (ok && lat != null) audit.note(species.id, species.protectionLevel);
      return {
        ...r,
        lat: ok ? lat : null,
        lng: ok ? lng : null,
        place: ok ? r.place : (r.area ?? 'Không công bố'),
        note: ok ? note : null,
        coordsWithheld: !ok && lat != null,
        photo: images[0] ? { thumbUrl: `${MEDIA_URL_PREFIX}/${images[0].fileKey}-thumb.webp`, credit: images[0].credit } : null,
      };
    });
    await audit.flush();
    res.json({
      total,
      shown: items.length,
      withCoords: items.filter((i) => i.lat != null || i.coordsWithheld).length,
      items,
      measurementStats: stats.map((s) => ({ type: s.type, unit: s.unit, n: Number(s.n), avg: Number(s.avg), min: Number(s.min), max: Number(s.max) })),
    });
  })
);

/** Tổng quan nguồn dữ liệu: bộ dữ liệu, các đợt khảo sát, tuyến, ô tiêu chuẩn. */
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [datasets, events, withCoords, withMedia, speciesInDwc, speciesAll, measurements] = await Promise.all([
      prisma.dataset.findMany({
        where: { status: 'PUBLISHED', code: { startsWith: 'dwc-' } },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, publisher: true, description: true, _count: { select: { observations: true } } },
      }),
      prisma.surveyEvent.findMany({
        orderBy: [{ type: 'asc' }, { code: 'asc' }],
        select: { id: true, code: true, parentCode: true, type: true, protocol: true, dateLabel: true, locality: true, sampleSize: true, sampleUnit: true, lat: true, lng: true, datasetId: true, _count: { select: { observations: true } } },
      }),
      prisma.observation.groupBy({ by: ['datasetId'], where: { lat: { not: null }, dataset: { code: { startsWith: 'dwc-' } } }, _count: { _all: true } }),
      prisma.speciesImage.count({ where: { mediaCode: { not: null } } }),
      prisma.species.count({ where: { inDwc: true, published: true } }),
      prisma.species.count({ where: { published: true } }),
      prisma.measurement.count(),
    ]);
    const mapped = new Map(withCoords.map((w) => [w.datasetId, w._count._all]));
    const transectLen = await prisma.measurement.findMany({ where: { type: 'transect length' }, select: { eventId: true, valueNum: true, unit: true } });
    const len = new Map(transectLen.map((m) => [m.eventId, `${m.valueNum} ${m.unit ?? ''}`.trim()]));
    res.json({
      totals: { speciesInDwc, speciesAll, images: withMedia, measurements },
      datasets: datasets.map((d) => ({ ...d, records: d._count.observations, mapped: mapped.get(d.id) ?? 0, _count: undefined })),
      events: events.map((e) => ({ ...e, records: e._count.observations, length: len.get(e.id) ?? null, _count: undefined })),
    });
  })
);

router.get(
  '/references',
  asyncHandler(async (_req, res) => {
    const rows = await prisma.reference.findMany({ orderBy: [{ year: 'desc' }, { title: 'asc' }] });
    res.json(rows.map(({ fileKey, ...r }) => ({ ...r, hasFile: !!fileKey })));
  })
);

const DOC_TYPES: Record<string, string> = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.doc': 'application/msword', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xls': 'application/vnd.ms-excel' };

/** Tải tài liệu gốc. Công khai. */
router.get(
  '/references/:id/file',
  asyncHandler(async (req, res) => {
    const ref = await prisma.reference.findUnique({ where: { id: req.params.id } });
    if (!ref?.fileKey) throw ApiError.notFound('Tài liệu chưa có tệp');
    const obj = await storage.get(ref.fileKey);
    if (!obj) throw ApiError.notFound('Không tìm thấy tệp');
    const ext = path.extname(ref.fileKey).toLowerCase();
    res.setHeader('Content-Type', DOC_TYPES[ext] ?? 'application/octet-stream');
    if (obj.size) res.setHeader('Content-Length', String(obj.size));
    const inline = req.query.inline === '1' && ext === '.pdf';
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(ref.fileName ?? `tai-lieu${ext}`)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    obj.stream.pipe(res);
  })
);

/** Quản trị tải tệp tài liệu gốc lên (gửi nguyên bytes; ?name=tên-tệp.pdf). */
router.put(
  '/references/:id/file',
  authenticate,
  authorize('ADMIN'),
  express.raw({ type: () => true, limit: '80mb' }),
  asyncHandler(async (req, res) => {
    const ref = await prisma.reference.findUnique({ where: { id: req.params.id } });
    if (!ref) throw ApiError.notFound('Reference not found');
    const name = String(req.query.name ?? 'tai-lieu.pdf');
    const ext = path.extname(name).toLowerCase();
    if (!DOC_TYPES[ext]) throw ApiError.badRequest('Chỉ nhận PDF, Word, Excel.');
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw ApiError.badRequest('Tệp rỗng.');
    const fileKey = `docs/${ref.code.toLowerCase()}${ext}`;
    await storage.put(fileKey, req.body, DOC_TYPES[ext]);
    await prisma.reference.update({ where: { id: ref.id }, data: { fileKey, fileName: name, fileBytes: req.body.length } });
    res.json({ ok: true });
  })
);

export default router;
