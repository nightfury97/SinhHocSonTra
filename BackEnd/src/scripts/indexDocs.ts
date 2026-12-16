/**
 * Trích chữ từ tài liệu gốc (PDF, Word .docx) vào bảng ReferencePage để tìm toàn văn.
 *   npm run index:docs -- "<thư mục tài liệu>" "<thư mục CSDL_DarwinCore_SonTra>" [--apply]
 * Ghép tệp với tài liệu theo tên tệp hoặc SHA-1 (như upload:docs). Mặc định chạy thử.
 * Cần `pdftotext` (poppler-utils). Tài liệu quét ảnh không có chữ → indexed=false.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { prisma } from '../lib/prisma';
import { fold } from '../utils/fold';

const [docsDir, dwcDir] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const APPLY = process.argv.includes('--apply');
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const TOPIC: Record<string, string> = { 'Tổng quan Sơn Trà': 'Tổng quan', 'Thuc vat': 'Thực vật', 'Dong vat': 'Động vật', 'Biển': 'Biển', 'Chà vá chân nâu': 'Chà vá chân nâu' };

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

function pdfPages(file: string): string[] {
  const out = execFileSync('pdftotext', ['-layout', file, '-'], { maxBuffer: 400 * 1024 * 1024, timeout: 120_000 }).toString('utf8');
  const pages = out.split('\f');
  if (pages.length && !pages[pages.length - 1].trim()) pages.pop();
  return pages;
}
function docxPages(file: string): string[] {
  const xml = execFileSync('unzip', ['-p', file, 'word/document.xml'], { maxBuffer: 100 * 1024 * 1024 }).toString('utf8');
  const text = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  const out: string[] = [];
  for (let i = 0; i < text.length; i += 3000) out.push(text.slice(i, i + 3000));
  return out;
}

(async () => {
  if (!docsDir || !dwcDir) { console.error('Cách dùng: indexDocs <thư mục tài liệu> <thư mục CSDL_DarwinCore_SonTra> [--apply]'); process.exit(2); }
  const refs: Record<string, string>[] = parse(readFileSync(path.join(dwcDir, 'data', 'reference.csv'), 'utf8'), { columns: true, bom: true });
  const byName = new Map<string, string[]>(), bySha = new Map<string, string[]>();
  for (const r of refs) { if (r.duplicate_of) continue; byName.set(norm(r.file_name), [...(byName.get(norm(r.file_name)) ?? []), r.referenceID]); if (r.sha1) bySha.set(r.sha1, [...(bySha.get(r.sha1) ?? []), r.referenceID]); }
  const meta = new Map(refs.map((r) => [r.referenceID, r]));
  const done = new Set<string>();
  let docs = 0, pagesTotal = 0; const scanned: string[] = [];
  for (const file of walk(docsDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.pdf', '.docx'].includes(ext)) continue;
    const body = readFileSync(file);
    const ids = byName.get(norm(path.basename(file))) ?? bySha.get(createHash('sha1').update(body).digest('hex'));
    if (!ids) continue;
    for (const code of ids) {
      if (done.has(code)) continue;
      const ref = await prisma.reference.findUnique({ where: { code } });
      if (!ref) continue;
      done.add(code);
      let pages: string[];
      try { pages = ext === '.pdf' ? pdfPages(file) : docxPages(file); } catch (e) { console.error(`  lỗi ${path.basename(file)}: ${(e as Error).message.slice(0, 80)}`); continue; }
      const chars = pages.reduce((a, p) => a + p.trim().length, 0);
      const indexed = chars > 2000;
      if (!indexed) scanned.push(path.basename(file));
      docs++; pagesTotal += indexed ? pages.length : 0;
      if (!APPLY) continue;
      await prisma.referencePage.deleteMany({ where: { referenceId: ref.id } });
      if (indexed) {
        const rows = pages.map((text, i) => ({ referenceId: ref.id, page: i + 1, text, folded: fold(text) })).filter((r) => r.text.trim());
        for (let i = 0; i < rows.length; i += 50) await prisma.referencePage.createMany({ data: rows.slice(i, i + 50) });
      }
      await prisma.reference.update({ where: { id: ref.id }, data: { indexed, pageCount: pages.length, topic: TOPIC[meta.get(code)?.catalog_sheet ?? ''] ?? 'Khác' } });
    }
  }
  console.log(`${APPLY ? 'Đã trích' : '[thử] Sẽ trích'} ${docs} tài liệu, ${pagesTotal} trang có chữ. Không có chữ (quét ảnh): ${scanned.length}`);
  scanned.forEach((n) => console.log('  -', n));
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
