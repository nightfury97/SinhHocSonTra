import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { authenticate, authorize } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { hashPassword } from '../../utils/password';
import { ROLES, allowedRoles } from '../../utils/roles';

const router = Router();

const userSelect = { id: true, email: true, name: true, role: true, extraRoles: true, createdAt: true } as const;
const withRoles = <T extends { role: any; extraRoles: string }>(u: T) => ({ ...u, roles: allowedRoles(u) });

router.get(
  '/',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (req, res) => {
    const users = await prisma.user.findMany({ select: userSelect, orderBy: { createdAt: 'desc' } });
    res.json(users.map(withRoles));
  })
);

router.post(
  '/',
  authenticate,
  authorize('ADMIN'),
  validateBody(
    z.object({
      email: z.string().email(),
      name: z.string().trim().min(1),
      password: z.string().min(8).max(128),
      role: z.enum(ROLES).default('VIEWER'),
      extraRoles: z.array(z.enum(ROLES)).default([]),
    })
  ),
  asyncHandler(async (req, res) => {
    const { email, name, password, role, extraRoles } = req.body;
    if (await prisma.user.findUnique({ where: { email } })) throw ApiError.conflict('Email already registered');
    const user = await prisma.user.create({ data: { email, name, role, extraRoles: extraRoles.filter((r: string) => r !== role).join(','), passwordHash: await hashPassword(password) }, select: userSelect });
    res.status(201).json(withRoles(user));
  })
);

/** ADMIN đặt lại mật khẩu cho người khác (quên mật khẩu). Người dùng nên đổi lại ngay sau khi đăng nhập. */
router.post(
  '/:id/password',
  authenticate,
  authorize('ADMIN'),
  validateBody(z.object({ password: z.string().min(8).max(128) })),
  asyncHandler(async (req, res) => {
    await prisma.user.update({ where: { id: req.params.id }, data: { passwordHash: await hashPassword(req.body.password) } });
    res.status(204).end();
  })
);

/** ADMIN sửa tên, email của tài khoản. */
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validateBody(z.object({ name: z.string().trim().min(1).max(120).optional(), email: z.string().trim().toLowerCase().email().optional() })),
  asyncHandler(async (req, res) => {
    const { name, email } = req.body as { name?: string; email?: string };
    const cur = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!cur) throw ApiError.notFound('Không tìm thấy tài khoản');
    if (email && email !== cur.email.toLowerCase() && (await prisma.user.findUnique({ where: { email } }))) throw ApiError.conflict('Email đã được dùng cho tài khoản khác');
    const user = await prisma.user.update({ where: { id: cur.id }, data: { ...(name ? { name } : {}), ...(email ? { email } : {}) }, select: userSelect });
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: 'user.edit', detail: cur.id } }).catch(() => undefined);
    res.json(withRoles(user));
  })
);

router.patch(
  '/:id/role',
  authenticate,
  authorize('ADMIN'),
  validateBody(z.object({ role: z.enum(ROLES), extraRoles: z.array(z.enum(ROLES)).optional() })),
  asyncHandler(async (req, res) => {
    const { role, extraRoles } = req.body as { role: (typeof ROLES)[number]; extraRoles?: string[] };
    if (req.params.id === req.user!.id && role !== 'ADMIN') throw ApiError.badRequest('Cannot remove your own admin role');
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { role, ...(extraRoles ? { extraRoles: extraRoles.filter((r) => r !== role).join(',') } : {}) },
      select: userSelect,
    });
    res.json(withRoles(user));
  })
);

export default router;
