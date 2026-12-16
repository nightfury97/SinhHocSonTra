import express, { Router } from 'express';
import { createHash } from 'node:crypto';
import { storeImage, removeImageFiles } from '../species/images';
import { newSpeciesKeys } from '../species/species.routes';
import { TAXON_GROUPS } from '../../utils/enums';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { webDatasetId } from '../datasets/webDataset';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { canSeeCoords, createAuditor, loadAccess, type ViewerAccess } from '../coords/access';
import { BASIS_OF_RECORD, OBSERVATION_STATUSES, parseEnumParam, parseIntParam, parsePaging } from '../../utils/enums';

const router = Router();

const PHOTO_DIR = 'obs';
const MAX_PHOTOS = 4;
const photoOut = (p: { id: string; fileKey: string; width: number | null; height: number | null }) => ({
  id: p.id, url: `/api/media/${PHOTO_DIR}/${p.fileKey}.webp`, thumbUrl: `/api/media/${PHOTO_DIR}/${p.fileKey}-thumb.webp`, width: p.width, height: p.height,
});

const observationSchema = z.object({
  speciesId: z.string().min(1).optional(),
  /** Loài chưa có trong danh lục: người gửi nhập tên (và nhóm); cán bộ sẽ xác định sau. */
  unlisted: z.object({ name: z.string().trim().min(2).max(80), group: z.enum(TAXON_GROUPS) }).optional(),
  place: z.string().min(1),
  note: z.string().optional(),
  count: z.number().int().positive().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  observedAt: z.coerce.date().optional(),
});

/** Bỏ toạ độ gốc nếu người xem không có quyền với loài này; vẫn giữ `area` để biết khu vực. */
function redact<T extends { lat: number | null; lng: number | null; speciesId: string; place: string; species?: { protectionLevel: number } | null }>(
  o: T, access: ViewerAccess, audit: ReturnType<typeof createAuditor>
) {
  const level = o.species?.protectionLevel ?? 2;
  if (canSeeCoords(access, level, o.speciesId)) {
    if (o.lat != null) audit.note(o.speciesId, level);
    return { ...o, coordsWithheld: false };
  }
  return { ...o, lat: null, lng: null, note: null, place: (o as { area?: string | null }).area ?? 'Không công bố', coordsWithheld: true };
}

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { status, mine, speciesId, datasetId, basisOfRecord, q } = req.query as Record<string, string | undefined>;
    const kw = (q || '').trim().slice(0, 80);
    const year = parseIntParam(req.query.year, 'year');
    const { page, pageSize, skip, take } = parsePaging(req.query);

    const where = {
      status: parseEnumParam(status, OBSERVATION_STATUSES, 'status'),
      basisOfRecord: parseEnumParam(basisOfRecord, BASIS_OF_RECORD, 'basisOfRecord'),
      observerId: mine === 'true' ? req.user!.id : undefined,
      speciesId: speciesId || undefined,
      datasetId: datasetId || undefined,
      observedAt: year ? { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } : undefined,
      ...(kw
        ? { OR: [{ externalId: { contains: kw } }, { place: { contains: kw } }, { note: { contains: kw } }, { recordedBy: { contains: kw } }, { species: { OR: [{ name: { contains: kw } }, { scientificName: { contains: kw } }] } }] }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.observation.findMany({
        where,
        include: {
          species: { select: { id: true, name: true, scientificName: true, tag: true, group: true, protectionLevel: true } },
          observer: { select: { id: true, name: true } },
          dataset: { select: { id: true, code: true, name: true } },
          photos: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { observedAt: 'desc' },
        skip,
        take,
      }),
      prisma.observation.count({ where }),
    ]);

    const access = await loadAccess(req.user);
    const audit = createAuditor(access, 'coords.view.observations');
    const safe = items.map((o) => redact({ ...o, photos: o.photos.map(photoOut) }, access, audit));
    await audit.flush();
    res.json({ items: safe, total, page, pageSize });
  })
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const observation = await prisma.observation.findUnique({
      where: { id: req.params.id },
      include: { species: true, observer: { select: { id: true, name: true } }, dataset: true },
    });
    if (!observation) throw ApiError.notFound('Observation not found');
    const access = await loadAccess(req.user);
    const audit = createAuditor(access, 'coords.view.observation');
    const safe = redact(observation, access, audit);
    await audit.flush();
    res.json(safe);
  })
);

router.post(
  '/',
  authenticate,
  validateBody(observationSchema),
  asyncHandler(async (req, res) => {
    const { unlisted, ...body } = req.body as z.infer<typeof observationSchema>;
    let speciesId = body.speciesId;
    if (!speciesId) {
      if (!unlisted) throw ApiError.badRequest('Chọn loài hoặc nhập tên loài chưa có trong danh lục.');
      // Mục tạm ẩn, giữ kín vị trí, cho đến khi cán bộ xác định đúng loài (gộp vào loài có sẵn hoặc thêm vào danh lục).
      const sci = `Chưa xác định: ${unlisted.name}`;
      const found = await prisma.species.findUnique({ where: { scientificName: sci }, select: { id: true } });
      speciesId = found?.id ?? (await prisma.species.create({
        data: { ...(await newSpeciesKeys(unlisted.name, sci)), name: unlisted.name, scientificName: sci, group: unlisted.group, published: false, recordStatus: 'VERIFY', protectionLevel: 1, protectionReason: 'Loài chưa xác định, giữ kín vị trí cho đến khi cán bộ xác nhận', dataSource: 'Người gửi nhập (chưa có trong danh lục)' },
        select: { id: true },
      })).id;
    } else if (!(await prisma.species.findUnique({ where: { id: speciesId }, select: { id: true } }))) throw ApiError.badRequest('Loài không tồn tại.');
    const observation = await prisma.observation.create({
      data: { ...body, speciesId, observerId: req.user!.id, datasetId: await webDatasetId() },
      include: { species: true },
    });
    res.status(201).json(observation);
  })
);

/** Đính kèm ảnh vào ghi nhận của chính mình (gửi nguyên bytes ảnh trong body). Tối đa 4 ảnh. */
router.post(
  '/:id/photos',
  authenticate,
  express.raw({ type: () => true, limit: '15mb' }),
  asyncHandler(async (req, res) => {
    const obs = await prisma.observation.findUnique({ where: { id: req.params.id }, select: { id: true, observerId: true, status: true } });
    if (!obs) throw ApiError.notFound('Observation not found');
    if (obs.observerId !== req.user!.id && req.user!.role !== 'ADMIN') throw ApiError.forbidden('Chỉ người gửi mới được thêm ảnh.');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw ApiError.badRequest('Empty file body');
    if ((await prisma.observationPhoto.count({ where: { observationId: obs.id } })) >= MAX_PHOTOS) throw ApiError.badRequest(`Tối đa ${MAX_PHOTOS} ảnh cho mỗi ghi nhận.`);
    const sourceHash = createHash('sha256').update(req.body).digest('hex');
    if (await prisma.observationPhoto.findFirst({ where: { observationId: obs.id, sourceHash }, select: { id: true } })) throw ApiError.conflict('Ảnh này đã được đính kèm.');
    const stored = await storeImage(req.body, 'ghi-nhan', PHOTO_DIR);
    try {
      const photo = await prisma.observationPhoto.create({ data: { observationId: obs.id, ...stored, sourceHash } });
      res.status(201).json(photoOut(photo));
    } catch (e) { await removeImageFiles(stored.fileKey, PHOTO_DIR); throw e; }
  })
);

router.delete(
  '/:id/photos/:photoId',
  authenticate,
  asyncHandler(async (req, res) => {
    const photo = await prisma.observationPhoto.findUnique({ where: { id: req.params.photoId }, include: { observation: { select: { id: true, observerId: true, status: true } } } });
    if (!photo || photo.observationId !== req.params.id) throw ApiError.notFound('Photo not found');
    const own = photo.observation.observerId === req.user!.id && photo.observation.status === 'PENDING';
    if (!own && req.user!.role !== 'ADMIN') throw ApiError.forbidden('Không được xoá ảnh này.');
    await prisma.observationPhoto.delete({ where: { id: photo.id } });
    await removeImageFiles(photo.fileKey, PHOTO_DIR);
    res.status(204).send();
  })
);

router.patch(
  '/:id/status',
  authenticate,
  authorize('ADMIN', 'RANGER'),
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.observation.findUnique({ where: { id: req.params.id } });
    if (!existing) throw ApiError.notFound('Observation not found');
    if (existing.observerId === req.user!.id && req.user!.role !== 'ADMIN') {
      throw ApiError.forbidden('Cannot review your own observation');
    }
    const observation = await prisma.observation.update({
      where: { id: req.params.id },
      data: { status: req.body.status, reviewedById: req.user!.id, reviewedAt: new Date() },
    });
    res.json(observation);
  })
);

const optStr = (n: number) => z.string().trim().max(n).nullable().optional();
/** Sửa chi tiết một bản ghi: nội dung, loài, toạ độ và các trường Darwin Core. Chuỗi rỗng = xoá giá trị. */
const editSchema = z.object({
  speciesId: z.string().min(1).optional(),
  place: z.string().trim().min(1).max(300).optional(),
  area: optStr(200),
  note: z.string().max(5000).nullable().optional(),
  count: z.number().int().positive().nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  observedAt: z.coerce.date().nullable().optional(),
  basisOfRecord: z.enum(['HUMAN_OBSERVATION', 'PRESERVED_SPECIMEN', 'MACHINE_OBSERVATION', 'OTHER']).optional(),
  identifiedBy: optStr(200),
  preparations: optStr(200),
  recordedBy: optStr(200),
  habitat: optStr(300),
  dateLabel: optStr(60),
  coordSource: optStr(60),
  coordUncertaintyM: z.number().int().min(0).max(1000000).nullable().optional(),
  sensitive: z.boolean().optional(),
  sourceRef: optStr(300),
});

/** Quản trị/Kiểm lâm sửa chi tiết bản ghi (ghi nhật ký kèm danh sách trường đã đổi). */
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN', 'RANGER'),
  validateBody(editSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.observation.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!existing) throw ApiError.notFound('Observation not found');
    const data: Record<string, unknown> = { ...req.body };
    for (const k of Object.keys(data)) if (data[k] === '') data[k] = null;
    if (data.speciesId && !(await prisma.species.findUnique({ where: { id: String(data.speciesId) }, select: { id: true } }))) throw ApiError.badRequest('Loài không tồn tại');
    if (data.place === null) delete data.place;
    const o = await prisma.observation.update({ where: { id: req.params.id }, data });
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: 'observation.edit', speciesId: o.speciesId, detail: `${o.id} [${Object.keys(req.body).join(',')}]` } }).catch(() => undefined);
    res.json(o);
  })
);

router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const observation = await prisma.observation.findUnique({ where: { id: req.params.id } });
    if (!observation) throw ApiError.notFound('Observation not found');
    if (observation.observerId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw ApiError.forbidden('Cannot delete another user\'s observation');
    }
    const photos = await prisma.observationPhoto.findMany({ where: { observationId: req.params.id }, select: { fileKey: true } });
    await prisma.observation.delete({ where: { id: req.params.id } });
    await Promise.all(photos.map((p) => removeImageFiles(p.fileKey, PHOTO_DIR).catch(() => undefined)));
    res.status(204).send();
  })
);

export default router;
