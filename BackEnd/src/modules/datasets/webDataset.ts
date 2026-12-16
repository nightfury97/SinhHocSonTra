import { prisma } from '../../lib/prisma';

/** Bộ dữ liệu hệ thống gom mọi ghi nhận do người dùng gửi qua website. */
export const WEB_DATASET_CODE = 'WEB-CONTRIBUTION';

let cached: string | null = null;
/** Id của bộ "Đóng góp từ website"; tạo nếu chưa có. */
export async function webDatasetId(): Promise<string> {
  if (cached) return cached;
  const ds = await prisma.dataset.upsert({
    where: { code: WEB_DATASET_CODE },
    update: {},
    create: {
      code: WEB_DATASET_CODE,
      name: 'Đóng góp từ website',
      kind: 'web',
      publisher: 'Cộng đồng đóng góp qua phần mềm',
      description: 'Ghi nhận do cán bộ và cộng tác viên gửi trực tiếp trên website (kèm ảnh nếu có). Bộ dữ liệu hệ thống, tự cập nhật.',
      status: 'PUBLISHED',
    },
    select: { id: true },
  });
  cached = ds.id;
  return ds.id;
}
