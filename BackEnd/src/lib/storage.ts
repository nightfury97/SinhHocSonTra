import { mkdir, rm, writeFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../env';

/**
 * Nơi lưu file tải lên (ảnh loài). Có S3_ENDPOINT → MinIO/S3 (bucket có thể để riêng tư, backend tự phục vụ ảnh);
 * không có → thư mục UPLOAD_DIR trên đĩa (dev, hoặc triển khai cũ).
 * Khoá đối tượng giống đường dẫn tương đối, ví dụ "species/<fileKey>.webp".
 */
export interface Storage {
  readonly kind: 'minio' | 'disk';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** null nếu không có. */
  get(key: string): Promise<{ stream: Readable; size?: number; contentType?: string } | null>;
}

const safeKey = (key: string) => {
  if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(key) || key.includes('..')) throw new Error(`Invalid storage key: ${key}`);
  return key;
};

function diskStorage(root: string): Storage {
  const file = (key: string) => path.join(root, safeKey(key));
  return {
    kind: 'disk',
    async put(key, body) { await mkdir(path.dirname(file(key)), { recursive: true }); await writeFile(file(key), body); },
    async remove(key) { await rm(file(key), { force: true }); },
    async get(key) {
      try { const s = await stat(file(key)); return { stream: createReadStream(file(key)), size: s.size }; } catch { return null; }
    },
  };
}

function s3Storage(): Storage {
  const c = env.s3!;
  const client = new S3Client({
    endpoint: c.endpoint,
    region: c.region,
    forcePathStyle: true, // MinIO dùng kiểu /bucket/key
    credentials: { accessKeyId: c.accessKey, secretAccessKey: c.secretKey },
  });
  const Key = (key: string) => `${c.prefix}${safeKey(key)}`;
  return {
    kind: 'minio',
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket: c.bucket, Key: Key(key), Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
    },
    async remove(key) { await client.send(new DeleteObjectCommand({ Bucket: c.bucket, Key: Key(key) })); },
    async get(key) {
      try {
        const r = await client.send(new GetObjectCommand({ Bucket: c.bucket, Key: Key(key) }));
        return { stream: r.Body as Readable, size: r.ContentLength, contentType: r.ContentType };
      } catch (e: any) {
        if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) return null;
        throw e;
      }
    },
  };
}

export const storage: Storage = env.s3 ? s3Storage() : diskStorage(env.uploadDir);

/** Kiểm tra kết nối bucket (dùng trong script). */
export async function checkStorage() {
  if (!env.s3) return;
  const client = new S3Client({ endpoint: env.s3.endpoint, region: env.s3.region, forcePathStyle: true, credentials: { accessKeyId: env.s3.accessKey, secretAccessKey: env.s3.secretKey } });
  await client.send(new HeadBucketCommand({ Bucket: env.s3.bucket }));
}

