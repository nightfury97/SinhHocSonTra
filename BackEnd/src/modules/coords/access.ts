import type { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';

/**
 * Quy tắc xem toạ độ gốc theo mức bảo vệ của loài (Species.protectionLevel):
 *  - Mức 3: ai cũng xem.
 *  - Mức 2: Kiểm lâm (RANGER) hoặc tài khoản được cấp quyền riêng cho loài đó (còn hạn, do người khác duyệt).
 *  - Mức 1 (loài bị săn bắt, buôn bán): chỉ Kiểm lâm. Quản trị viên KHÔNG tự xem được: lộ tài khoản quản trị
 *    thì cũng không lộ vị trí các loài dễ bị săn nhất. Không có cơ chế cấp quyền cho mức 1.
 * Mọi lượt trả toạ độ mức 1, 2 đều ghi AuditLog.
 */
export const COORD_DAYS_MAX = 90;
export const COORD_ACTIVE_MAX = 5;
export const COORD_PURPOSE_MIN = 30;
export const COORD_ALERT_DAY = 30;

export interface ViewerAccess {
  userId: string | null;
  role: Role | null;
  grants: ReadonlySet<string>;
}

export const GUEST: ViewerAccess = { userId: null, role: null, grants: new Set() };

export async function loadAccess(user?: { id: string; role: Role } | null): Promise<ViewerAccess> {
  if (!user) return GUEST;
  const grants = await prisma.coordGrant.findMany({
    where: { userId: user.id, status: 'APPROVED', expiresAt: { gt: new Date() } },
    select: { speciesId: true },
  });
  return { userId: user.id, role: user.role, grants: new Set(grants.map((g) => g.speciesId)) };
}

export function canSeeCoords(a: ViewerAccess, level: number, speciesId: string | null | undefined): boolean {
  if (level <= 0 || level >= 3) return true;
  if (a.role === 'RANGER') return true;
  if (level === 1) return false;
  return !!speciesId && a.grants.has(speciesId);
}

/** Loài không rõ (null) coi như cần bảo vệ mức 2. */
export const levelOrDefault = (level: number | null | undefined) => level ?? 2;

export type CoordAuditor = ReturnType<typeof createAuditor>;

/** Gom số điểm đã trả theo loài, ghi MỘT dòng nhật ký cho mỗi yêu cầu (detail = JSON loài → số điểm). */
export function createAuditor(a: ViewerAccess, action: string) {
  const counts = new Map<string, number>();
  return {
    note(speciesId: string | null | undefined, level: number, n = 1) {
      if (level >= 3 || !speciesId) return;
      counts.set(speciesId, (counts.get(speciesId) ?? 0) + n);
    },
    async flush() {
      if (!counts.size) return;
      await prisma.auditLog.create({
        data: { userId: a.userId, action, count: this.total, detail: JSON.stringify(Object.fromEntries(counts)) },
      });
    },
    get total() {
      return [...counts.values()].reduce((x, y) => x + y, 0);
    },
  };
}
