/**
 * Gắn tệp tài liệu gốc vào bảng tài liệu tham khảo: so khớp theo TÊN TỆP trong CSDL Darwin Core (reference.csv).
 *   npm run upload:docs -- "<thư mục chứa các tài liệu>" "<thư mục CSDL_DarwinCore_SonTra>" [--apply]
 * Mặc định chạy thử. Duyệt đệ quy thư mục tài liệu; mỗi tệp được ghép với tài liệu có file_name trùng.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { prisma } from '../lib/prisma';
import { storage } from '../lib/storage';

const [docsDir, dwcDir] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const APPLY = process.argv.includes('--apply');
const TYPES: Record<string, string> = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.doc': 'application/msword', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xls': 'application/vnd.ms-excel' };
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

function walk(d: string): string[] {
  return readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

(async () => {
  if (!docsDir || !dwcDir) { console.error('Cách dùng: uploadDocs <thư mục tài liệu> <thư mục CSDL_DarwinCore_SonTra> [--apply]'); process.exit(2); }
  const refs: Record<string, string>[] = parse(readFileSync(path.join(dwcDir, 'data', 'reference.csv'), 'utf8'), { columns: true, bom: true });
  const byName = new Map<string, string[]>();
  for (const r of refs) if (r.title) byName.set(norm(r.file_name), [...(byName.get(norm(r.file_name)) ?? []), r.referenceID]);
  // Bản trùng (duplicate_of) dùng chung một tệp với bản gốc.
  const dupOf = new Map(refs.filter((r) => r.duplicate_of).map((r) => [r.referenceID, r.duplicate_of]));
  let matched = 0; const unmatched: string[] = [];
  for (const file of walk(docsDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!TYPES[ext]) continue;
    const ids = byName.get(norm(path.basename(file)));
    if (!ids) { unmatched.push(path.basename(file)); continue; }
    const body = readFileSync(file);
    for (const code of ids) {
      const root = dupOf.get(code) ?? code;
      const row = await prisma.reference.findUnique({ where: { code: root } });
      if (!row) continue;
      matched++;
      if (!APPLY) continue;
      const fileKey = `docs/${root.toLowerCase()}${ext}`;
      await storage.put(fileKey, body, TYPES[ext]);
      await prisma.reference.update({ where: { id: row.id }, data: { fileKey, fileName: path.basename(file), fileBytes: body.length } });
    }
  }
  console.log(`${APPLY ? 'Đã gắn' : '[thử] Sẽ gắn'} ${matched} tệp. Không khớp tài liệu nào: ${unmatched.length}`);
  unmatched.slice(0, 30).forEach((n) => console.log('  -', n));
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
