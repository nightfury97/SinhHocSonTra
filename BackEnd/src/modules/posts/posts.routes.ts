import express, { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { clearResponseCache } from '../../middleware/responseCache';
import { slugify } from '../datasets/importers/taxonomy';
import { storePostImage } from './postImages';

/**
 * Tin bài. Luồng: Nháp → (Chờ chuyên môn, chỉ khi bài có nội dung khoa học) → Chờ duyệt đăng → Đã đăng.
 * Người duyệt có thể Trả lại (bắt buộc ghi góp ý); quản trị có thể Gỡ bài đã đăng. Không ai tự duyệt bài của mình.
 * Nội dung viết bằng Markdown rút gọn (## tiêu đề, **đậm**, *nghiêng*, danh sách, liên kết, ảnh); giao diện tự dựng phần tử React
 * nên không chèn được mã HTML/script. Ảnh tải lên được xoá EXIF/GPS, đổi sang WebP và lưu trong kho (MinIO hoặc đĩa).
 */
const router = Router();

const WRITERS = ['ADMIN', 'RANGER', 'EDITOR', 'EXPERT'] as const;
const PUB_SELECT = { id: true, slug: true, title: true, summary: true, publishedAt: true, scientific: true, cover: true, author: { select: { name: true } } } as const;

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.post.findMany({ where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, select: PUB_SELECT, take: 100 }));
  })
);

// Quản lý: bài của tôi, hoặc hàng chờ duyệt theo quyền.
router.get(
  '/manage',
  authenticate,
  authorize(...WRITERS),
  asyncHandler(async (req, res) => {
    const scope = String(req.query.scope ?? 'mine');
    const role = req.user!.role;
    if (scope === 'all') {
      if (role !== 'ADMIN') throw ApiError.forbidden('Insufficient role');
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      return void res.json(
        await prisma.post.findMany({
          where: { ...(status ? { status: status as never } : {}), ...(q ? { OR: [{ title: { contains: q } }, { author: { name: { contains: q } } }] } : {}) },
          orderBy: { updatedAt: 'desc' },
          include: { author: { select: { id: true, name: true } }, reviewedBy: { select: { id: true, name: true } } },
          take: 300,
        })
      );
    }
    const where =
      scope === 'queue'
        ? { OR: [...(role === 'EXPERT' || role === 'ADMIN' ? [{ status: 'PENDING_EXPERT' as const }] : []), ...(role === 'ADMIN' ? [{ status: 'PENDING_PUBLISH' as const }, { status: 'PUBLISHED' as const }] : [])] }
        : { authorId: req.user!.id };
    if (scope === 'queue' && !['EXPERT', 'ADMIN'].includes(role)) throw ApiError.forbidden('Insufficient role');
    res.json(await prisma.post.findMany({ where, orderBy: { updatedAt: 'desc' }, include: { author: { select: { id: true, name: true } }, reviewedBy: { select: { id: true, name: true } } }, take: 200 }));
  })
);

/** Số bài theo trạng thái (cho bộ lọc trong trang quản trị). */
router.get(
  '/manage/counts',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.post.groupBy({ by: ['status'], _count: { _all: true } });
    res.json(Object.fromEntries(rows.map((r) => [r.status, r._count._all])));
  })
);

/** Tải ảnh cho bài viết (nội dung file gửi thẳng trong body). Trả về đường dẫn để chèn vào bài hoặc làm ảnh bìa. */
router.post(
  '/media',
  authenticate,
  authorize(...WRITERS),
  express.raw({ type: () => true, limit: '12mb' }),
  asyncHandler(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw ApiError.badRequest('Chưa có file ảnh.');
    res.status(201).json(await storePostImage(req.body));
  })
);

router.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const post = await prisma.post.findUnique({ where: { slug: req.params.slug }, include: { author: { select: { id: true, name: true } } } });
    if (!post || post.status !== 'PUBLISHED') throw ApiError.notFound('Post not found');
    res.json({ ...post, author: { name: post.author.name } });
  })
);

const saveSchema = z.object({
  title: z.string().trim().min(5).max(191),
  summary: z.string().trim().max(600).optional(),
  body: z.string().trim().min(20).max(60_000),
  cover: z.string().regex(/^\/api\/media\/posts\/[a-z0-9]+\.webp$/).nullable().optional(),
  scientific: z.boolean().default(false),
});

async function uniqueSlug(title: string) {
  const base = slugify(title).slice(0, 80) || 'tin-bai';
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    if (!(await prisma.post.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  throw ApiError.conflict('Không tạo được địa chỉ bài viết');
}

router.post(
  '/',
  authenticate,
  authorize(...WRITERS),
  validateBody(saveSchema),
  asyncHandler(async (req, res) => {
    const b = req.body as z.infer<typeof saveSchema>;
    res.status(201).json(await prisma.post.create({ data: { ...b, slug: await uniqueSlug(b.title), authorId: req.user!.id } }));
  })
);

router.put(
  '/:id',
  authenticate,
  authorize(...WRITERS),
  validateBody(saveSchema),
  asyncHandler(async (req, res) => {
    const p = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!p) throw ApiError.notFound('Post not found');
    if (p.authorId !== req.user!.id) throw ApiError.forbidden('Chỉ tác giả được sửa bài');
    const r = await prisma.post.updateMany({ where: { id: p.id, status: { in: ['DRAFT', 'RETURNED'] } }, data: { ...req.body, status: 'DRAFT', reviewNote: null } });
    if (r.count === 0) throw ApiError.conflict('Bài đang chờ duyệt hoặc đã đăng, không sửa được');
    res.json(await prisma.post.findUnique({ where: { id: p.id } }));
  })
);

router.post(
  '/:id/submit',
  authenticate,
  authorize(...WRITERS),
  asyncHandler(async (req, res) => {
    const p = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!p) throw ApiError.notFound('Post not found');
    if (p.authorId !== req.user!.id) throw ApiError.forbidden('Chỉ tác giả được đăng bài');
    // Đăng là hiển thị ngay, không qua duyệt. Admin vẫn có thể gỡ bài sau khi đăng.
    const r = await prisma.post.updateMany({
      where: { id: p.id, status: { in: ['DRAFT', 'RETURNED'] } },
      data: { status: 'PUBLISHED', publishedAt: new Date(), reviewNote: null },
    });
    if (r.count === 0) throw ApiError.conflict('Bài không ở trạng thái có thể đăng');
    clearResponseCache();
    res.json(await prisma.post.findUnique({ where: { id: p.id } }));
  })
);

const decideSchema = z.object({ approve: z.boolean(), note: z.string().trim().max(2000).optional() });

/** Duyệt chuyên môn (EXPERT/ADMIN) khi bài ở "Chờ chuyên môn"; duyệt đăng (ADMIN) khi ở "Chờ duyệt đăng". */
router.post(
  '/:id/review',
  authenticate,
  authorize('EXPERT', 'ADMIN'),
  validateBody(decideSchema),
  asyncHandler(async (req, res) => {
    const { approve, note } = req.body as z.infer<typeof decideSchema>;
    const p = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!p) throw ApiError.notFound('Post not found');
    if (p.authorId === req.user!.id) throw ApiError.forbidden('Không được tự duyệt bài của chính mình');
    if (!approve && !note) throw ApiError.badRequest('Trả lại cần ghi góp ý');
    let from: 'PENDING_EXPERT' | 'PENDING_PUBLISH';
    let to: 'PENDING_PUBLISH' | 'PUBLISHED' | 'RETURNED';
    if (p.status === 'PENDING_EXPERT') { from = 'PENDING_EXPERT'; to = approve ? 'PENDING_PUBLISH' : 'RETURNED'; }
    else if (p.status === 'PENDING_PUBLISH') {
      if (req.user!.role !== 'ADMIN') throw ApiError.forbidden('Chỉ quản trị viên duyệt đăng');
      from = 'PENDING_PUBLISH'; to = approve ? 'PUBLISHED' : 'RETURNED';
    } else throw ApiError.conflict('Bài không ở trạng thái chờ duyệt');
    const r = await prisma.post.updateMany({
      where: { id: p.id, status: from },
      data: { status: to, reviewedById: req.user!.id, reviewNote: note ?? null, ...(to === 'PUBLISHED' ? { publishedAt: new Date() } : {}) },
    });
    if (r.count === 0) throw ApiError.conflict('Bài đã được xử lý');
    res.json(await prisma.post.findUnique({ where: { id: p.id } }));
  })
);

router.post(
  '/:id/takedown',
  authenticate,
  authorize('ADMIN'),
  validateBody(z.object({ note: z.string().trim().min(5).max(2000) })),
  asyncHandler(async (req, res) => {
    const r = await prisma.post.updateMany({
      where: { id: req.params.id, status: 'PUBLISHED' },
      data: { status: 'TAKEN_DOWN', reviewedById: req.user!.id, reviewNote: req.body.note },
    });
    if (r.count === 0) throw ApiError.conflict('Chỉ gỡ được bài đang đăng');
    res.json(await prisma.post.findUnique({ where: { id: req.params.id } }));
  })
);

/** Quản trị viên sửa nội dung bất kỳ bài nào (vd. chữa lỗi chính tả bài đã đăng) mà không đổi trạng thái. */
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validateBody(saveSchema),
  asyncHandler(async (req, res) => {
    const r = await prisma.post.updateMany({ where: { id: req.params.id }, data: req.body });
    if (r.count === 0) throw ApiError.notFound('Post not found');
    res.json(await prisma.post.findUnique({ where: { id: req.params.id } }));
  })
);

/** Đăng lại bài đã gỡ. */
router.post(
  '/:id/republish',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (req, res) => {
    const r = await prisma.post.updateMany({
      where: { id: req.params.id, status: 'TAKEN_DOWN' },
      data: { status: 'PUBLISHED', reviewedById: req.user!.id, reviewNote: null, publishedAt: new Date() },
    });
    if (r.count === 0) throw ApiError.conflict('Chỉ đăng lại được bài đã gỡ');
    res.json(await prisma.post.findUnique({ where: { id: req.params.id } }));
  })
);

router.delete(
  '/:id',
  authenticate,
  authorize(...WRITERS),
  asyncHandler(async (req, res) => {
    const p = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!p) throw ApiError.notFound('Post not found');
    const own = p.authorId === req.user!.id && ['DRAFT', 'RETURNED'].includes(p.status);
    if (!own && req.user!.role !== 'ADMIN') throw ApiError.forbidden('Chỉ xoá được bài nháp của mình (quản trị viên xoá được mọi bài)');
    await prisma.post.delete({ where: { id: p.id } });
    res.status(204).send();
  })
);

export default router;
