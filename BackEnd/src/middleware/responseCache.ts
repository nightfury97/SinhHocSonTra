import type { NextFunction, Request, Response } from 'express';

/**
 * Bộ nhớ đệm phản hồi cho các GET công khai (khách, không gửi Authorization).
 *  - Lưu trong RAM theo URL; hết hạn theo TTL của từng nhóm đường dẫn.
 *  - Mọi yêu cầu ghi (POST/PUT/PATCH/DELETE) thành công xoá toàn bộ → dữ liệu sửa xong hiện ngay.
 *  - Yêu cầu có Authorization (cán bộ) luôn đi thẳng vào DB: họ thấy cả dữ liệu chưa công bố/toạ độ được cấp quyền.
 *  - Các lượt trùng nhau đang chạy dở dùng chung 1 truy vấn (chống dồn dập khi hết hạn).
 */
interface Entry { body: string; type: string; expires: number }

// [mẫu đường dẫn (không gồm query), TTL giây]
const RULES: [RegExp, number][] = [
  [/^\/api\/dashboard\/[a-z-]+$/, 60],
  [/^\/api\/map\/(filters|observations|pins)$/, 60],
  [/^\/api\/map\/layers(\/[a-z-]+)?$/, 3600],
  [/^\/api\/species(\/[^/]+)?$/, 60],
  [/^\/api\/stations(\/[^/]+)?$/, 120],
  [/^\/api\/posts(\/[a-z0-9-]+)?$/, 60],
  [/^\/api\/datasets\/public$/, 120],
];
const MAX_ENTRIES = 500;
const MAX_BYTES = 4 * 1024 * 1024;

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry | null>>();
export const cacheStats = { hit: 0, miss: 0, shared: 0 };

let version = 0; // tăng sau mỗi lần ghi: kết quả truy vấn bắt đầu trước đó không được lưu
export const clearResponseCache = () => { version++; store.clear(); };

const ttlFor = (p: string) => RULES.find(([re]) => re.test(p))?.[1];

function send(res: Response, e: Entry, state: string, ttl: number) {
  res.setHeader('X-Cache', state);
  res.setHeader('Cache-Control', `public, max-age=${Math.min(ttl, 30)}, stale-while-revalidate=${ttl}`);
  res.setHeader('Vary', 'Authorization');
  res.type(e.type).send(e.body);
}

export function responseCache(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    // Ghi thành công → bỏ toàn bộ bản nhớ.
    res.on('finish', () => { if (res.statusCode < 400) clearResponseCache(); });
    return next();
  }
  const ttl = ttlFor(req.baseUrl + req.path);
  if (!ttl || req.headers.authorization) return next();

  const key = req.originalUrl;
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) {
    cacheStats.hit++;
    return send(res, hit, 'HIT', ttl);
  }

  // Có truy vấn cùng khoá đang chạy → chờ kết quả của nó thay vì chạy thêm.
  const running = inflight.get(key);
  if (running) {
    running.then((e) => { if (e) { cacheStats.shared++; send(res, e, 'SHARED', ttl); } else next(); }, () => next());
    return;
  }

  cacheStats.miss++;
  let settle!: (e: Entry | null) => void;
  inflight.set(key, new Promise<Entry | null>((r) => { settle = r; }));
  const startedAt = version;
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    if (res.statusCode === 200) {
      const text = JSON.stringify(body);
      const e: Entry = { body: text, type: 'application/json', expires: Date.now() + ttl * 1000 };
      if (text.length <= MAX_BYTES && startedAt === version) {
        if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
        store.set(key, e);
      }
      settle(e);
      res.setHeader('X-Cache', 'MISS');
      res.setHeader('Cache-Control', `public, max-age=${Math.min(ttl, 30)}, stale-while-revalidate=${ttl}`);
      res.setHeader('Vary', 'Authorization');
      return res.type('json').send(text);
    }
    settle(null);
    return json(body);
  };
  res.on('close', () => { settle(null); inflight.delete(key); });
  next();
}
