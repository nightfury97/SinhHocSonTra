import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { env } from '../../env';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate, authorize } from '../../middleware/auth';
import { cacheStats, clearResponseCache } from '../../middleware/responseCache';

const router = Router();
router.use(authenticate, authorize('ADMIN'));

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
