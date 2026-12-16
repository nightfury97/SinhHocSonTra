import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { CONSERVATION_STATUSES } from '../../utils/enums';

/**
 * Phiếu đề xuất sửa hồ sơ loài. Người biên tập gửi phiếu (kèm lý do), chuyên gia duyệt rồi mới ghi vào Species.
 * Mỗi trường trong phiếu lưu cả giá trị cũ (`from`) lúc gửi: khi duyệt, nếu hồ sơ đã bị sửa khác đi thì báo 409
 * thay vì ghi đè lên thay đổi của người khác.
 * Không sửa được qua phiếu: mức bảo vệ toạ độ (chỉ Kiểm lâm/Quản trị đổi trực tiếp, có ghi nhật ký).
 */
const text = (max = 20000) => z.string().trim().max(max).nullable();
const months = z.string().trim().regex(/^(1[0-2]|[1-9])(,(1[0-2]|[1-9]))*$/, 'Nhập các tháng 1–12, cách nhau dấu phẩy (vd 3,4,5)').max(40).nullable();
const FIELDS = {
  name: z.string().trim().min(1).max(191),
  enName: text(191),
  synonyms: text(),
  authorship: text(191),
  description: text(),
  habitat: text(),
  identification: text(),
  ecology: text(),
  uses: text(),
  visitNote: text(),
  populationLabel: text(191),
  status: z.enum(CONSERVATION_STATUSES),
  iucnText: text(191),
  redBook: z.enum(['CR', 'EN', 'VU', 'NT']).nullable(),
  redBookText: text(191),
  decree85: text(191),
  fisheries: text(191),
  tt27: text(191),
  flowerMonths: months,
  fruitMonths: months,
  bestMonths: months,
  cites: z.enum(['I', 'II', 'III']).nullable(),
  threats: z.array(z.string().trim().min(1).max(300)).max(30),
} as const;
type Field = keyof typeof FIELDS;
const FIELD_NAMES = Object.keys(FIELDS) as Field[];

const router = Router();
router.use(authenticate);

const include = {
  author: { select: { id: true, name: true, role: true } },
  decidedBy: { select: { id: true, name: true } },
  species: { select: { id: true, name: true, scientificName: true } },
} as const;

const createSchema = z.object({
  speciesId: z.string().min(1),
  changes: z.record(z.unknown()),
  reason: z.string().trim().min(10, 'Ghi lý do và nguồn (ít nhất 10 ký tự)').max(4000),
});

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

router.post(
  '/',
  authorize('ADMIN', 'RANGER', 'EDITOR', 'EXPERT'),
  validateBody(createSchema),
  asyncHandler(async (req, res) => {
    const { speciesId, changes, reason } = req.body as z.infer<typeof createSchema>;
    const species = await prisma.species.findUnique({ where: { id: speciesId } });
    if (!species) throw ApiError.notFound('Species not found');

    const diff: Record<string, { from: unknown; to: unknown }> = {};
    for (const [k, v] of Object.entries(changes)) {
      if (!FIELD_NAMES.includes(k as Field)) throw ApiError.badRequest(`Không được sửa trường "${k}" qua phiếu`);
      const parsed = FIELDS[k as Field].safeParse(v === '' ? null : v);
      if (!parsed.success) throw ApiError.badRequest(`Giá trị trường "${k}" không hợp lệ`);
      const from = (species as Record<string, unknown>)[k] ?? null;
      const to = parsed.data ?? null;
      if (!same(from, to)) diff[k] = { from, to };
    }
    if (!Object.keys(diff).length) throw ApiError.badRequest('Phiếu không có thay đổi nào so với hồ sơ hiện tại');

    const dup = await prisma.speciesProposal.findFirst({ where: { speciesId, authorId: req.user!.id, status: 'PENDING' } });
    if (dup) throw ApiError.conflict('Bạn đang có một phiếu chờ duyệt cho loài này, hãy đợi duyệt xong');

    const created = await prisma.speciesProposal.create({
      data: { speciesId, authorId: req.user!.id, changes: diff as Prisma.InputJsonValue, reason },
      include,
    });
    res.status(201).json(created);
  })
);

/** scope=mine (mặc định) · pending/all cho người duyệt (ADMIN, RANGER, EXPERT). */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const scope = String(req.query.scope ?? 'mine');
    const speciesId = (req.query.speciesId as string | undefined) || undefined;
    const reviewer = ['ADMIN', 'RANGER', 'EXPERT'].includes(req.user!.role);
    if (scope !== 'mine' && !reviewer) throw ApiError.forbidden('Insufficient role');
    const items = await prisma.speciesProposal.findMany({
      where: {
        speciesId,
        ...(scope === 'mine' ? { authorId: req.user!.id } : scope === 'pending' ? { status: 'PENDING' } : {}),
      },
      include,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    res.json(items);
  })
);

const decideSchema = z.object({ approve: z.boolean(), note: z.string().trim().max(2000).optional() });

router.post(
  '/:id/decide',
  authorize('ADMIN', 'RANGER', 'EXPERT'),
  validateBody(decideSchema),
  asyncHandler(async (req, res) => {
    const { approve, note } = req.body as z.infer<typeof decideSchema>;
    const p = await prisma.speciesProposal.findUnique({ where: { id: req.params.id } });
    if (!p) throw ApiError.notFound('Proposal not found');
    if (p.authorId === req.user!.id) throw ApiError.forbidden('Không được tự duyệt phiếu của chính mình');
    if (!approve && !note) throw ApiError.badRequest('Từ chối cần ghi lý do');

    await prisma.$transaction(async (tx) => {
      // Điều kiện trạng thái cũ trong WHERE: hai người duyệt cùng lúc thì chỉ một người thắng.
      const claimed = await tx.speciesProposal.updateMany({
        where: { id: p.id, status: 'PENDING' },
        data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: req.user!.id, decidedAt: new Date(), decisionNote: note ?? null },
      });
      if (claimed.count === 0) throw ApiError.conflict('Phiếu đã được xử lý');
      if (!approve) return;

      const species = await tx.species.findUniqueOrThrow({ where: { id: p.speciesId } });
      const changes = p.changes as Record<string, { from: unknown; to: unknown }>;
      const data: Record<string, unknown> = {};
      for (const [k, c] of Object.entries(changes)) {
        if (!FIELD_NAMES.includes(k as Field)) throw ApiError.badRequest(`Trường "${k}" không hợp lệ`);
        if (!same((species as Record<string, unknown>)[k], c.from)) {
          throw ApiError.conflict(`Hồ sơ đã thay đổi từ lúc gửi phiếu (trường "${k}"). Hãy từ chối và đề nghị gửi lại phiếu mới.`);
        }
        data[k] = c.to;
      }
      await tx.species.update({ where: { id: species.id }, data: data as Prisma.SpeciesUpdateInput });
    });

    res.json(await prisma.speciesProposal.findUnique({ where: { id: p.id }, include }));
  })
);

export default router;
