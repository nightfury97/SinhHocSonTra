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

/**
 * Dữ liệu lấy từ CSDL Darwin Core Sơn Trà: ghi nhận theo loài, số đo, đợt khảo sát, tài liệu tham khảo.
 * Công khai; toạ độ của loài được bảo vệ bị bỏ theo quy tắc chung (xem coords/access).
 */
const router = Router();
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
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(ref.fileName ?? `tai-lieu${ext}`)}`);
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
