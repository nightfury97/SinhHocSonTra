import { createApp } from './app';
import { env } from './env';

const app = createApp();

app.listen(env.port, () => {
  console.log(`Phần mềm quản lý đa dạng sinh học Sơn Trà trực tuyến: API listening on http://localhost:${env.port}`);
});
