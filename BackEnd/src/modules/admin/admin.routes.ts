import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { env } from '../../env';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate, authorize } from '../../middleware/auth';
import { cacheStats, clearResponseCache } from '../../middleware/responseCache';

const router = Router();
router.use(authenticate, authorize('ADMIN'));

/** Cờ chất lượng dữ liệu của CSDL Darwin Core: số lượng theo loại và danh sách (lọc theo ?flag=). */
router.get(
  '/qa',
  asyncHandler(async (req, res) => {
    const flag = typeof req.query.flag === 'string' ? req.query.flag : undefined;
    const [byFlag, items] = await Promise.all([
      prisma.qaFlag.groupBy({ by: ['flag'], _count: { _all: true }, orderBy: { _count: { flag: 'desc' } } }),
      prisma.qaFlag.findMany({ where: { flag }, take: 300, orderBy: [{ flag: 'asc' }, { recordCode: 'asc' }] }),
    ]);
    res.json({ byFlag: byFlag.map((f) => ({ flag: f.flag, count: f._count._all })), items });
  })
);

/** Gợi ý mùa vụ trích tự động từ tài liệu: danh sách theo trạng thái (mặc định chờ duyệt). */
router.get(
  '/phenology',
  asyncHandler(async (req, res) => {
    const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(String(req.query.status)) ? (String(req.query.status) as 'PENDING') : 'PENDING';
    const [counts, items] = await Promise.all([
      prisma.phenologySuggestion.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.phenologySuggestion.findMany({
        where: { status },
        take: 200,
        orderBy: [{ speciesId: 'asc' }, { kind: 'asc' }],
        include: { species: { select: { id: true, scientificName: true, name: true, flowerMonths: true, fruitMonths: true, bestMonths: true } }, reference: { select: { id: true, title: true } } },
      }),
    ]);
    res.json({ counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])), items });
  })
);

const mergeMonths = (cur: string | null, add: string) =>
  [...new Set([...(cur ? cur.split(',') : []), ...add.split(',')].map(Number))].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b).join(',');

/** Duyệt hoặc loại một gợi ý; duyệt thì hợp nhất các tháng vào lịch mùa vụ của loài. */
router.post(
  '/phenology/:id/decide',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const sg = await prisma.phenologySuggestion.findUnique({ where: { id }, include: { species: true } });
    if (!sg) return res.status(404).json({ error: 'Không tìm thấy gợi ý' });
    const approve = req.body?.approve === true;
    await prisma.$transaction(async (tx) => {
      if (approve) {
        const field = sg.kind === 'flower' ? 'flowerMonths' : sg.kind === 'fruit' ? 'fruitMonths' : 'bestMonths';
        await tx.species.update({ where: { id: sg.speciesId }, data: { [field]: mergeMonths(sg.species[field], sg.months) } });
      }
      await tx.phenologySuggestion.update({ where: { id }, data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: req.user!.id, decidedAt: new Date() } });
    });
    clearResponseCache();
    res.json({ ok: true });
  })
);

/** Số liệu tổng quan cho trang quản trị: việc đang chờ, tài khoản, dữ liệu, tình trạng hệ thống. */
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [users, species, speciesHidden, obs, proposals, grants, posts, datasets, audit] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.species.count({ where: { published: true } }),
      prisma.species.count({ where: { published: false } }),
      prisma.observation.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.speciesProposal.count({ where: { status: 'PENDING' } }),
      prisma.coordGrant.count({ where: { status: 'PENDING' } }),
      prisma.post.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.dataset.count(),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { name: true, email: true } } } }),
    ]);
    const n = (rows: { _count: { _all: number } }[]) => rows.reduce((a, r) => a + r._count._all, 0);
    res.json({
      users: { total: n(users), byRole: Object.fromEntries(users.map((u) => [u.role, u._count._all])) },
      species: { published: species, hidden: speciesHidden },
      observations: Object.fromEntries(obs.map((o) => [o.status, o._count._all])),
      posts: Object.fromEntries(posts.map((p) => [p.status, p._count._all])),
      datasets,
      pending: { observations: obs.find((o) => o.status === 'PENDING')?._count._all ?? 0, proposals, coordGrants: grants, posts: (posts.find((x) => x.status === 'PENDING_EXPERT')?._count._all ?? 0) + (posts.find((x) => x.status === 'PENDING_PUBLISH')?._count._all ?? 0) },
      audit: audit.map((a) => ({ id: a.id, action: a.action, count: a.count, at: a.createdAt, user: a.user?.name ?? null, detail: a.detail })),
      system: {
        node: process.version,
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        storage: env.s3 ? `MinIO/S3 (bucket ${env.s3.bucket})` : 'Đĩa cục bộ',
        cache: cacheStats,
      },
    });
  })
);

router.post(
  '/cache/clear',
  asyncHandler(async (_req, res) => {
    clearResponseCache();
    res.json({ ok: true });
  })
);

export default router;
