import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { env } from '../../env';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate, authorize } from '../../middleware/auth';
import { cacheStats, clearResponseCache } from '../../middleware/responseCache';

const router = Router();
router.use(authenticate, authorize('ADMIN'));

/** Đề xuất xử lý cho từng loại cờ: bấm "Xử lý theo đề xuất" thì ghi nhận đã xử lý kèm nội dung này. */
const QA_ACTION: Record<string, string> = {
  eventDate_rebuilt_from_year_month_day: 'Chấp nhận ngày dựng lại từ năm/tháng/ngày (đã ghi ở bản ghi).',
  vernacular_not_resolved: 'Giữ bản ghi dưới tên Việt, chờ chuyên gia xác định tên khoa học.',
  filename_fuzzy_match: 'Chấp nhận ảnh khớp tên file gần đúng.',
  media_unidentified: 'Giữ ảnh ở trạng thái chưa định danh, chờ chuyên gia.',
  person_name_normalised: 'Chấp nhận tên người đã chuẩn hoá.',
  image_from_excel_embedded: 'Chấp nhận ảnh nhúng độ phân giải thấp; thay bằng ảnh gốc khi có.',
  duplicate_plot_tree_number: 'Giữ nguyên số thứ tự; chủ dữ liệu soát lại ở file gốc khi nạp lần sau.',
  name_from_vernacular_lookup: 'Chấp nhận tên khoa học tra từ tên Việt.',
  duplicate_of_existing_record: 'Chấp nhận: đã gắn vào bản ghi sẵn có, không tạo bản ghi mới.',
  media_not_found: 'Ghi nhận thiếu file ảnh; chủ dữ liệu bổ sung ở lần nạp sau.',
  coordinate_invalid_generalised: 'Chấp nhận dùng toạ độ đại diện thay toạ độ sai.',
  exif_gps_outside_SonTra: 'Không dùng GPS trong ảnh; giữ toạ độ của bản ghi.',
  record_from_filename_only: 'Giữ bản ghi, đánh dấu độ tin cậy thấp.',
  elevation_suspicious: 'Bỏ qua độ cao bất thường; không dùng để phân tích.',
  plot_coordinate_invalid: 'Giữ ô không có toạ độ hợp lệ; chủ dữ liệu bổ sung sau.',
  vernacular_match_not_exact: 'Chấp nhận tên Việt khớp gần đúng.',
  internet_image_not_used_as_evidence: 'Giữ nguyên: ảnh Internet không dùng làm bằng chứng.',
};
const DEFAULT_ACTION = 'Đã xem và chấp nhận theo đề xuất của người lập CSDL.';

/** Cờ chất lượng dữ liệu của CSDL Darwin Core: số lượng theo loại và danh sách (?flag=, ?status=open|done). */
router.get(
  '/qa',
  asyncHandler(async (req, res) => {
    const flag = typeof req.query.flag === 'string' && req.query.flag ? req.query.flag : undefined;
    const done = req.query.status === 'done';
    const state = done ? { resolvedAt: { not: null } } : { resolvedAt: null };
    const [byFlag, items, doneCount, openCount] = await Promise.all([
      prisma.qaFlag.groupBy({ by: ['flag'], where: state, _count: { _all: true }, orderBy: { _count: { flag: 'desc' } } }),
      prisma.qaFlag.findMany({ where: { flag, ...state }, take: 300, orderBy: [{ flag: 'asc' }, { recordCode: 'asc' }] }),
      prisma.qaFlag.count({ where: { resolvedAt: { not: null } } }),
      prisma.qaFlag.count({ where: { resolvedAt: null } }),
    ]);
    res.json({
      byFlag: byFlag.map((f) => ({ flag: f.flag, count: f._count._all, action: QA_ACTION[f.flag] || DEFAULT_ACTION })),
      items: items.map((q) => ({ ...q, action: QA_ACTION[q.flag] || DEFAULT_ACTION })),
      openCount,
      doneCount,
    });
  })
);

/** Xử lý theo đề xuất: theo danh sách id hoặc cả một loại cờ. Ghi nhận người xử lý, nội dung đề xuất và nhật ký. */
router.post(
  '/qa/resolve',
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
    const flag = typeof req.body?.flag === 'string' ? req.body.flag : '';
    if (!ids.length && !flag) return res.status(400).json({ error: 'Thiếu id hoặc loại cờ' });
    const rows = await prisma.qaFlag.findMany({ where: { resolvedAt: null, ...(ids.length ? { id: { in: ids } } : { flag }) }, select: { id: true, flag: true } });
    const now = new Date();
    const byFlag = new Map<string, string[]>();
    for (const r of rows) byFlag.set(r.flag, [...(byFlag.get(r.flag) || []), r.id]);
    for (const [f, list] of byFlag) {
      await prisma.qaFlag.updateMany({ where: { id: { in: list }, resolvedAt: null }, data: { resolvedAt: now, resolvedById: req.user!.id, resolution: QA_ACTION[f] || DEFAULT_ACTION } });
    }
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: 'qa.resolve', count: rows.length, detail: ids.length ? `ids=${rows.length}` : `flag=${flag}` } }).catch(() => undefined);
    res.json({ resolved: rows.length });
  })
);

/** Mở lại các cờ đã xử lý. */
router.post(
  '/qa/reopen',
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
    if (!ids.length) return res.status(400).json({ error: 'Thiếu id' });
    const r = await prisma.qaFlag.updateMany({ where: { id: { in: ids }, resolvedAt: { not: null } }, data: { resolvedAt: null, resolvedById: null, resolution: null } });
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: 'qa.reopen', count: r.count } }).catch(() => undefined);
    res.json({ reopened: r.count });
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
