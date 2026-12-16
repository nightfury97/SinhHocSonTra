import express from 'express';
import compression from 'compression';
import { responseCache } from './middleware/responseCache';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './env';
import { storage } from './lib/storage';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.use(compression()); // nén JSON/CSV: danh sách loài, điểm bản đồ nhẹ đi ~80%
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json());
  app.use(morgan('dev'));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  // Ảnh đã xử lý: tên file chứa khoá ngẫu nhiên, không bao giờ ghi đè → cache lâu dài được.
  // Lấy từ kho lưu trữ (MinIO hoặc thư mục uploads) nên bucket có thể để riêng tư.
  app.get('/api/media/*', async (req, res, next) => {
    try {
      const key = decodeURIComponent((req.params as Record<string, string>)[0]);
      if (!/^(species|posts|obs)\/[a-z0-9][a-z0-9_-]*(-thumb)?\.webp$/i.test(key)) return res.status(404).json({ error: 'Not found' });
      const obj = await storage.get(key);
      if (!obj) return res.status(404).json({ error: 'Not found' });
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (obj.size) res.setHeader('Content-Length', String(obj.size));
      obj.stream.on('error', next).pipe(res);
    } catch (e) { next(e); }
  });

  app.use('/api', responseCache, routes);

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);

  return app;
}
