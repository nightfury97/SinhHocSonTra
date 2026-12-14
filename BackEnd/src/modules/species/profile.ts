import type { ConservationStatus, TaxonGroup, RecordStatus } from '@prisma/client';

/** Nhóm trong gói bàn giao (tiếng Việt) → nhóm trong CSDL. */
export const GROUP_FROM_VI: Record<string, TaxonGroup> = {
  'Thú': 'MAMMAL', 'Chim': 'BIRD', 'Bò sát': 'REPTILE', 'Lưỡng cư': 'AMPHIBIAN', 'Thực vật': 'PLANT',
  'Côn trùng': 'INSECT', 'Nấm': 'FUNGI', 'San hô': 'CORAL', 'Cá biển': 'MARINE_FISH',
  'Cá nước ngọt': 'FRESHWATER_FISH', 'Sinh vật biển khác': 'MARINE_OTHER',
  'Động vật không xương sống khác': 'INVERTEBRATE', 'Giáp xác nước ngọt': 'CRUSTACEAN',
};

export const RECORD_FROM_CODE: Record<string, RecordStatus> = { xn: 'CONFIRMED', tl: 'LITERATURE', xm: 'VERIFY', gb: 'GBIF' };

export const THREATENED: ReadonlySet<string> = new Set<ConservationStatus>(['CR', 'EN', 'VU']);

/**
 * Mức bảo vệ vị trí. Mức 1 do danh sách chuyên môn ghi thẳng (loài bị săn bắt, buôn bán);
 * mức 2 gồm loài bảo tồn (Sách Đỏ, IUCN CR/EN/VU, Thông tư 85/2025, thuỷ sản nguy cấp, CITES I).
 */
export function deriveProtectionLevel(s: {
  explicit?: number | null; status?: string | null; redBook?: string | null; decree85?: string | null; fisheries?: string | null; cites?: string | null;
}): 1 | 2 | 3 {
  if (s.explicit === 1 || s.explicit === 2 || s.explicit === 3) return s.explicit;
  if (THREATENED.has(s.status ?? '') || s.redBook || s.decree85 || s.fisheries || s.cites === 'I') return 2;
  return 3;
}
