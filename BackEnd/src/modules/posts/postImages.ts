import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { storage } from '../../lib/storage';
import { ApiError } from '../../utils/ApiError';

const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'avif', 'tiff']);
const MAX_EDGE = 1600;

/**
 * Ảnh trong tin bài: kiểm tra định dạng thật, xoay theo EXIF rồi bỏ toàn bộ metadata (kể cả GPS),
 * thu về tối đa 1600 px, lưu WebP với khoá ngẫu nhiên (không bao giờ ghi đè).
 */
export async function storePostImage(buffer: Buffer) {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw ApiError.badRequest('File không phải ảnh hợp lệ.');
  }
  if (!meta.format || !ACCEPTED.has(meta.format)) throw ApiError.badRequest(`Định dạng ${meta.format ?? 'không rõ'} chưa hỗ trợ — dùng JPEG, PNG hoặc WebP.`);
  const key = randomBytes(10).toString('hex');
  const out = await sharp(buffer).rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  await storage.put(`posts/${key}.webp`, out.data, 'image/webp');
  return { url: `/api/media/posts/${key}.webp`, width: out.info.width, height: out.info.height };
}
