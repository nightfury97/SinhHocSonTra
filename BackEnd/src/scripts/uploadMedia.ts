/**
 * Đẩy ảnh đã xử lý ở thư mục uploads/species lên MinIO/S3 (cần S3_* trong môi trường).
 *   npm run upload:media -- [--dry-run]
 * Chỉ tải file chưa có trên bucket; chạy lại nhiều lần an toàn.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { env } from '../env';
import { storage, checkStorage } from '../lib/storage';

(async () => {
  if (!env.s3) throw new Error('Chưa đặt S3_ENDPOINT/S3_BUCKET/S3_ACCESS_KEY/S3_SECRET_KEY.');
  await checkStorage();
  const dry = process.argv.includes('--dry-run');
  const dir = path.join(env.uploadDir, 'species');
  const files = readdirSync(dir).filter((f) => f.endsWith('.webp'));
  let up = 0, skip = 0;
  for (const f of files) {
    const key = `species/${f}`;
    if (await storage.get(key).then((o) => { o?.stream.destroy(); return !!o; })) { skip++; continue; }
    if (!dry) await storage.put(key, readFileSync(path.join(dir, f)), 'image/webp');
    up++;
    if (up % 50 === 0) console.log(`… ${up}/${files.length}`);
  }
  console.log(`${dry ? '[thử] ' : ''}Đã tải ${up}, đã có sẵn ${skip}, tổng ${files.length}.`);
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
