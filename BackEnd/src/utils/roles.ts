import type { Role } from '@prisma/client';

export const ROLES = ['ADMIN', 'RANGER', 'EDITOR', 'EXPERT', 'VIEWER'] as const;

/** Vai trò chính + vai trò bổ sung của tài khoản (không trùng, chỉ giữ giá trị hợp lệ). */
export function allowedRoles(u: { role: Role; extraRoles: string }): Role[] {
  const extra = u.extraRoles.split(',').map((r) => r.trim()).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
  return [u.role, ...extra.filter((r) => r !== u.role)];
}
