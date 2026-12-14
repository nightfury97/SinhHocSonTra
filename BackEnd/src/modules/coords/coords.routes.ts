import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { COORD_ACTIVE_MAX, COORD_ALERT_DAY, COORD_DAYS_MAX, COORD_PURPOSE_MIN } from './access';

const router = Router();
router.use(authenticate);

const include = {
  user: { select: { id: true, name: true, role: true } },
  decidedBy: { select: { id: true, name: true } },
  species: { select: { id: true, name: true, scientificName: true, protectionLevel: true } },
} as const;

const requestSchema = z.object({
  speciesId: z.string().min(1),
  purpose: z.string().trim().min(COORD_PURPOSE_MIN, `Ghi mục đích sử dụng ít nhất ${COORD_PURPOSE_MIN} ký tự`),
  pledge: z.literal(true, { errorMap: () => ({ message: 'Cần đánh dấu cam kết bảo mật toạ độ' }) }),
});

// Giới hạn cho phép: các hằng số hiển thị ra giao diện để form luôn khớp với máy chủ.
router.get('/policy', (_req, res) => {
  res.json({ daysMax: COORD_DAYS_MAX, activeMax: COORD_ACTIVE_MAX, purposeMin: COORD_PURPOSE_MIN, alertPerDay: COORD_ALERT_DAY });
});

/** mine (mặc định): của tôi · pending / all: chỉ ADMIN, RANGER. */
router.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const scope = String(req.query.scope ?? 'mine');
    const staff = req.user!.role === 'ADMIN' || req.user!.role === 'RANGER';
    if (scope !== 'mine' && !staff) throw ApiError.forbidden('Insufficient role');
    const items = await prisma.coordGrant.findMany({
      where: scope === 'mine' ? { userId: req.user!.id } : scope === 'pending' ? { status: 'PENDING' } : undefined,
      include,
      orderBy: { requestedAt: 'desc' },
      take: 300,
    });
    res.json(items);
  })
);

router.post(
  '/requests',
  validateBody(requestSchema),
  asyncHandler(async (req, res) => {
    const { speciesId, purpose } = req.body as z.infer<typeof requestSchema>;
    const species = await prisma.species.findUnique({ where: { id: speciesId }, select: { id: true, protectionLevel: true } });
    if (!species) throw ApiError.notFound('Species not found');
    if (species.protectionLevel === 1) throw ApiError.badRequest('Toạ độ loài này không cấp theo đề nghị (chỉ Hạt Kiểm lâm giữ)');
    if (species.protectionLevel >= 3) throw ApiError.badRequest('Loài này công khai toạ độ, không cần đề nghị');

    const now = new Date();
    const mine = await prisma.coordGrant.findMany({
      where: { userId: req.user!.id, OR: [{ status: 'PENDING' }, { status: 'APPROVED', expiresAt: { gt: now } }] },
      select: { speciesId: true },
    });
    if (mine.some((g) => g.speciesId === speciesId)) throw ApiError.conflict('Bạn đã có đề nghị hoặc quyền còn hạn cho loài này');
    if (mine.length >= COORD_ACTIVE_MAX) throw ApiError.conflict(`Mỗi tài khoản giữ tối đa ${COORD_ACTIVE_MAX} loài cùng lúc`);

    const grant = await prisma.coordGrant.create({ data: { userId: req.user!.id, speciesId, purpose }, include });
    res.status(201).json(grant);
  })
);

const decideSchema = z.object({
  approve: z.boolean(),
  days: z.number().int().min(1).max(COORD_DAYS_MAX).default(COORD_DAYS_MAX),
  note: z.string().max(1000).optional(),
});

router.post(
  '/requests/:id/decide',
  authorize('ADMIN', 'RANGER'),
  validateBody(decideSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof decideSchema>;
    const g = await prisma.coordGrant.findUnique({ where: { id: req.params.id } });
    if (!g) throw ApiError.notFound('Request not found');
    if (g.userId === req.user!.id) throw ApiError.forbidden('Không được tự duyệt đề nghị của chính mình');
    if (!body.approve && !body.note?.trim()) throw ApiError.badRequest('Từ chối cần ghi lý do');
    const now = new Date();
    // Điều kiện trạng thái cũ trong WHERE: hai người duyệt cùng lúc thì chỉ một người thắng.
    const r = await prisma.coordGrant.updateMany({
      where: { id: g.id, status: 'PENDING' },
      data: {
        status: body.approve ? 'APPROVED' : 'REJECTED',
        decidedById: req.user!.id,
        decidedAt: now,
        decisionNote: body.note ?? null,
        expiresAt: body.approve ? new Date(now.getTime() + body.days * 86_400_000) : null,
      },
    });
    if (r.count === 0) throw ApiError.conflict('Đề nghị đã được xử lý');
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: body.approve ? 'coords.approve' : 'coords.reject', speciesId: g.speciesId, detail: `grant=${g.id} user=${g.userId}` } });
    res.json(await prisma.coordGrant.findUnique({ where: { id: g.id }, include }));
  })
);

router.post(
  '/requests/:id/revoke',
  authorize('ADMIN', 'RANGER'),
  asyncHandler(async (req, res) => {
    const r = await prisma.coordGrant.updateMany({
      where: { id: req.params.id, status: 'APPROVED' },
      data: { status: 'REVOKED', expiresAt: new Date(), decidedById: req.user!.id, decidedAt: new Date() },
    });
    if (r.count === 0) throw ApiError.conflict('Chỉ thu hồi được quyền đang có hiệu lực');
    const g = await prisma.coordGrant.findUniqueOrThrow({ where: { id: req.params.id }, include });
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: 'coords.revoke', speciesId: g.speciesId, detail: `grant=${g.id} user=${g.userId}` } });
    res.json(g);
  })
);

/** Số lượt xem toạ độ bảo vệ theo tài khoản (24 giờ, 7 ngày); quá ngưỡng một ngày thì đánh dấu bất thường. */
router.get(
  '/audit',
  authorize('ADMIN', 'RANGER'),
  asyncHandler(async (_req, res) => {
    const now = Date.now();
    const rows = await prisma.auditLog.findMany({
      where: { action: { startsWith: 'coords.view' }, createdAt: { gt: new Date(now - 7 * 86_400_000) } },
      select: { userId: true, count: true, createdAt: true, user: { select: { name: true, email: true, role: true } } },
    });
    // Mỗi dòng nhật ký = một lượt máy chủ trả toạ độ được bảo vệ (một lần mở bản đồ, một lần xuất file...).
    const byUser = new Map<string, { userId: string | null; name: string; role: string | null; day: number; week: number; points: number }>();
    for (const r of rows) {
      const k = r.userId ?? '-';
      const e = byUser.get(k) ?? { userId: r.userId, name: r.user?.name ?? '(không xác định)', role: r.user?.role ?? null, day: 0, week: 0, points: 0 };
      e.week += 1;
      e.points += r.count;
      if (now - r.createdAt.getTime() < 86_400_000) e.day += 1;
      byUser.set(k, e);
    }
    res.json({
      alertPerDay: COORD_ALERT_DAY,
      users: [...byUser.values()].sort((a, b) => b.day - a.day).map((u) => ({ ...u, suspicious: u.day > COORD_ALERT_DAY })),
    });
  })
);

export default router;
