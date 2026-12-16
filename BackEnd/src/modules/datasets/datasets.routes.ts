import express, { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { WEB_DATASET_CODE } from './webDataset';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { importOccurrences } from './importers/occurrences';
import { importTransects } from './importers/transects';
import { slugify } from './importers/taxonomy';
import { FIELDS, HABITATS, autoMap, readSheet, validate, writeDataset, type FieldKey } from './importers/template';
import ExcelJS from 'exceljs';
import { validateBody } from '../../middleware/validate';

const router = Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const datasets = await prisma.dataset.findMany({
      orderBy: { importedAt: 'desc' },
      include: {
        importedBy: { select: { id: true, name: true } },
        _count: { select: { observations: true, surveys: true } },
      },
    });
    res.json(datasets);
  })
);

const WRITERS = ['ADMIN', 'RANGER', 'EDITOR'] as const;
const REVIEWERS = ['ADMIN', 'RANGER', 'EXPERT'] as const;

/** Bộ dữ liệu đã công bố, cho trang Dữ liệu mở (không cần đăng nhập, không chứa toạ độ). */
router.get(
  '/public',
  asyncHandler(async (_req, res) => {
    const list = await prisma.dataset.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { importedAt: 'desc' },
      select: { id: true, code: true, name: true, kind: true, publisher: true, license: true, description: true, importedAt: true, _count: { select: { observations: true, surveys: true } } },
    });
    res.json(list);
  })
);

/** File mẫu tạo từ danh lục hiện có (cột và danh sách loài luôn khớp với bộ kiểm tra). */
router.get(
  '/template.xlsx',
  authenticate,
  authorize(...WRITERS),
  asyncHandler(async (_req, res) => {
    const wb = new ExcelJS.Workbook();
    const guide = wb.addWorksheet('Huong dan');
    guide.columns = [{ header: 'Cột', width: 18 }, { header: 'Bắt buộc', width: 10 }, { header: 'Cách ghi', width: 90 }, { header: 'Ví dụ', width: 26 }];
    FIELDS.forEach((f) => guide.addRow([f.header, f.required ? 'Có' : '', f.help, f.example]));
    guide.getRow(1).font = { bold: true };
    const input = wb.addWorksheet('Nhap lieu');
    input.addRow(FIELDS.map((f) => f.header));
    input.addRow(FIELDS.map((f) => f.example));
    input.getRow(1).font = { bold: true };
    input.columns = FIELDS.map(() => ({ width: 22 }));
    input.views = [{ state: 'frozen', ySplit: 1 }];
    const cat = wb.addWorksheet('Danh muc loai');
    cat.addRow(['ten_khoa_hoc', 'ten_tieng_viet', 'nhom']);
    cat.getRow(1).font = { bold: true };
    cat.columns = [{ width: 38 }, { width: 34 }, { width: 22 }];
    const species = await prisma.species.findMany({ where: { published: true }, orderBy: { scientificName: 'asc' }, select: { scientificName: true, name: true, group: true } });
    species.forEach((x) => cat.addRow([x.scientificName, x.name === x.scientificName ? '' : x.name, x.group]));
    const lists = wb.addWorksheet('Gia tri hop le');
    lists.addRow(['hinh_thuc', 'sinh_canh']);
    ['Quan sát trực tiếp', 'Ảnh, ghi âm', 'Mẫu vật', 'Tài liệu'].forEach((v, i) => lists.addRow([v, HABITATS[i] ?? '']));
    HABITATS.slice(4).forEach((h) => lists.addRow(['', h]));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="mau-nhap-ghi-nhan-loai.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  })
);

const FIELD_KEYS = FIELDS.map((f) => f.key) as [FieldKey, ...FieldKey[]];
const templateQuery = z.object({
  filename: z.string().min(1).max(255),
  // Ghép cột do người dùng chỉnh: mảng JSON, phần tử i = khoá trường của cột i (hoặc null để bỏ qua cột).
  mapping: z.string().optional(),
});
function parseMapping(raw: string | undefined, headers: string[]): (FieldKey | null)[] {
  if (!raw) return autoMap(headers);
  let v: unknown;
  try { v = JSON.parse(raw); } catch { throw ApiError.badRequest('mapping không phải JSON'); }
  const parsed = z.array(z.enum(FIELD_KEYS).nullable()).length(headers.length).safeParse(v);
  if (!parsed.success) throw ApiError.badRequest('mapping không khớp số cột của file');
  const keys = parsed.data.filter(Boolean);
  if (new Set(keys).size !== keys.length) throw ApiError.badRequest('Một trường được ghép cho nhiều cột');
  return parsed.data;
}

async function loadAndValidate(req: express.Request) {
  const q = templateQuery.parse(req.query);
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw ApiError.badRequest('Empty file body');
  let sheet;
  try { sheet = await readSheet(req.body, q.filename); } catch (e) { throw ApiError.badRequest(e instanceof Error ? e.message : 'Không đọc được file'); }
  const mapping = parseMapping(q.mapping, sheet.headers);
  const species = await prisma.species.findMany({ select: { id: true, name: true, scientificName: true, protectionLevel: true, synonyms: true } });
  return { q, sheet, mapping, result: validate(sheet, mapping, species) };
}

/** Bước 1-3: đọc file, ghép cột, kiểm tra từng dòng. Không ghi gì vào CSDL. */
router.post(
  '/template/preview',
  authenticate,
  authorize(...WRITERS),
  express.raw({ type: () => true, limit: '20mb' }),
  asyncHandler(async (req, res) => {
    const { sheet, mapping, result } = await loadAndValidate(req);
    const sample = result.clean.slice(0, 10).map((c) => ({
      row: c.row, species: c.speciesName, date: c.observedAt.toISOString().slice(0, 10), lat: c.lat, lng: c.lng, count: c.n, area: c.area, level: c.level,
    }));
    res.json({
      encoding: sheet.encoding ?? null,
      columns: sheet.headers.map((h, i) => ({ index: i, header: h, mappedTo: mapping[i] })),
      fields: FIELDS.map(({ key, header, required, help, example }) => ({ key, header, required, help, example })),
      missingRequired: result.missingRequired,
      summary: result.summary,
      errors: result.errors.slice(0, 500),
      errorCount: result.errors.length,
      warnings: result.warnings.slice(0, 200),
      warningCount: result.warnings.length,
      sample,
      canImport: result.errors.length === 0 && result.missingRequired.length === 0 && result.clean.length > 0,
    });
  })
);

const importTemplateQuery = templateQuery.extend({
  code: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, 'Mã chỉ gồm chữ thường không dấu, số và dấu gạch ngang'),
  name: z.string().trim().min(3).max(191),
  publisher: z.string().trim().max(191).optional(),
  license: z.string().trim().max(191).optional(),
  description: z.string().trim().max(4000).optional(),
});

/** Bước 4: nhập thật. Chỉ chạy khi không còn lỗi; bộ mới ở trạng thái chờ duyệt, chưa hiện với khách. */
router.post(
  '/template/import',
  authenticate,
  authorize(...WRITERS),
  express.raw({ type: () => true, limit: '20mb' }),
  asyncHandler(async (req, res) => {
    const meta = importTemplateQuery.parse(req.query);
    const { q, result } = await loadAndValidate(req);
    if (result.missingRequired.length || result.errors.length) throw ApiError.badRequest(`File còn ${result.errors.length} lỗi hoặc thiếu cột bắt buộc. Hãy xem trước và sửa lỗi.`);
    if (!result.clean.length) throw ApiError.badRequest('File không có dòng dữ liệu nào');
    try {
      const ds = await writeDataset(prisma, result.clean, { ...meta, sourceFile: q.filename, importedById: req.user!.id });
      res.status(201).json({ dataset: ds, imported: result.clean.length, warnings: result.warnings.length });
    } catch (e) {
      if (e instanceof Error && 'conflict' in e) throw ApiError.conflict(e.message);
      throw e;
    }
  })
);

const reviewSchema = z.object({ action: z.enum(['publish', 'return']), note: z.string().trim().max(2000).optional() });

/** Gửi duyệt lại (sau khi bị trả về). */
router.post(
  '/:id/submit',
  authenticate,
  authorize(...WRITERS),
  asyncHandler(async (req, res) => {
    const ds = await prisma.dataset.findUnique({ where: { id: req.params.id } });
    if (!ds) throw ApiError.notFound('Dataset not found');
    if (ds.importedById !== req.user!.id && req.user!.role !== 'ADMIN') throw ApiError.forbidden('Chỉ người nhập hoặc quản trị viên được gửi duyệt');
    const r = await prisma.dataset.updateMany({ where: { id: ds.id, status: { in: ['DRAFT', 'RETURNED'] } }, data: { status: 'PENDING', submittedAt: new Date(), reviewNote: null } });
    if (r.count === 0) throw ApiError.conflict('Bộ dữ liệu không ở trạng thái có thể gửi duyệt');
    res.json(await prisma.dataset.findUnique({ where: { id: ds.id } }));
  })
);

/** Chuyên gia/quản trị/kiểm lâm duyệt: công bố hoặc trả lại (bắt buộc ghi góp ý). Không tự duyệt bộ do mình nhập. */
router.post(
  '/:id/review',
  authenticate,
  authorize(...REVIEWERS),
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const { action, note } = req.body as z.infer<typeof reviewSchema>;
    const ds = await prisma.dataset.findUnique({ where: { id: req.params.id } });
    if (!ds) throw ApiError.notFound('Dataset not found');
    if (ds.importedById === req.user!.id) throw ApiError.forbidden('Không được tự duyệt bộ dữ liệu do chính mình nhập');
    if (action === 'return' && !note) throw ApiError.badRequest('Trả lại cần ghi góp ý');
    const r = await prisma.dataset.updateMany({
      where: { id: ds.id, status: 'PENDING' },
      data: { status: action === 'publish' ? 'PUBLISHED' : 'RETURNED', reviewedById: req.user!.id, reviewedAt: new Date(), reviewNote: note ?? null },
    });
    if (r.count === 0) throw ApiError.conflict('Bộ dữ liệu không còn ở trạng thái chờ duyệt');
    res.json(await prisma.dataset.findUnique({ where: { id: ds.id } }));
  })
);

router.post(
  '/:id/restore',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (req, res) => {
    const r = await prisma.dataset.updateMany({ where: { id: req.params.id, status: 'ARCHIVED' }, data: { status: 'PENDING', submittedAt: new Date() } });
    if (r.count === 0) throw ApiError.conflict('Chỉ khôi phục được bộ đã lưu trữ (sẽ quay về trạng thái chờ duyệt)');
    res.json(await prisma.dataset.findUnique({ where: { id: req.params.id } }));
  })
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const dataset = await prisma.dataset.findUnique({
      where: { id: req.params.id },
      include: { importedBy: { select: { id: true, name: true } }, _count: { select: { observations: true, surveys: true } } },
    });
    if (!dataset) throw ApiError.notFound('Dataset not found');

    const [byGroup, byBasis, species] = await Promise.all([
      prisma.$queryRaw<{ group: string; n: bigint }[]>`
        SELECT s.\`group\` AS \`group\`, COUNT(*) AS n FROM Observation o JOIN Species s ON s.id = o.speciesId
        WHERE o.datasetId = ${dataset.id} GROUP BY s.\`group\``,
      prisma.observation.groupBy({ by: ['basisOfRecord'], where: { datasetId: dataset.id }, _count: { _all: true } }),
      prisma.observation.findMany({ where: { datasetId: dataset.id }, distinct: ['speciesId'], select: { speciesId: true } }),
    ]);

    res.json({
      ...dataset,
      stats: {
        speciesCount: species.length,
        byGroup: byGroup.map((g) => ({ group: g.group, count: Number(g.n) })),
        byBasisOfRecord: byBasis.map((b) => ({ basisOfRecord: b.basisOfRecord, count: b._count._all })),
      },
    });
  })
);

/**
 * Tải file lên để nhập: gửi nguyên nội dung file trong body (Content-Type: application/octet-stream).
 *   POST /api/datasets/import?kind=occurrences|transects&filename=...&code=...&name=...&dryRun=true
 *   (transects: thêm &species=Pygathrix%20nemaeus&utmZone=49&repeatDays=3)
 */
const importQuery = z.object({
  kind: z.enum(['occurrences', 'transects']),
  filename: z.string().min(1),
  code: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  dryRun: z.enum(['true', 'false']).optional(),
  species: z.string().min(1).default('Pygathrix nemaeus'),
  utmZone: z.coerce.number().int().min(1).max(60).default(49),
  repeatDays: z.coerce.number().int().min(1).max(30).default(3),
});

router.post(
  '/import',
  authenticate,
  authorize('ADMIN'),
  express.raw({ type: () => true, limit: '20mb' }),
  asyncHandler(async (req, res) => {
    const q = importQuery.parse(req.query);
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw ApiError.badRequest('Empty file body');

    const code = q.code ?? slugify(q.filename.replace(/\.[^.]+$/, ''));
    const common = { code, name: q.name ?? q.filename, sourceFile: q.filename, importedById: req.user!.id, dryRun: q.dryRun === 'true' };

    try {
      const report =
        q.kind === 'occurrences'
          ? await importOccurrences(prisma, req.body.toString('utf8'), common)
          : await importTransects(prisma, req.body, { ...common, speciesScientificName: q.species, utmZone: q.utmZone, repeatDays: q.repeatDays });
      res.status(q.dryRun === 'true' ? 200 : 201).json(report);
    } catch (err) {
      // Lỗi định dạng file (thiếu cột, sai sheet...) là lỗi phía người dùng.
      if (err instanceof Error && !('code' in err)) throw ApiError.badRequest(err.message);
      throw err;
    }
  })
);

// Xoá cả lô: các quan sát & đợt khảo sát của bộ dữ liệu bị xoá theo (cascade); loài được giữ lại.
router.delete(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (req, res) => {
    const ds = await prisma.dataset.findUnique({ where: { id: req.params.id }, select: { status: true, code: true } });
    if (!ds) throw ApiError.notFound('Dataset not found');
    if (ds.code === WEB_DATASET_CODE) throw ApiError.badRequest('Đây là bộ dữ liệu hệ thống (đóng góp từ website), không xoá hoặc lưu trữ được.');
    // Bộ đã công bố không xoá hẳn: chuyển sang lưu trữ (ẩn khỏi khách, khôi phục được). Muốn xoá hẳn thì xoá lần nữa khi đã lưu trữ.
    if (ds.status === 'PUBLISHED' || ds.status === 'PENDING') {
      await prisma.dataset.update({ where: { id: req.params.id }, data: { status: 'ARCHIVED' } });
      return res.json({ archived: true });
    }
    await prisma.dataset.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;
