/**
 * Quét chữ tài liệu (đã nạp bằng index:docs) tìm câu nói về mùa ra hoa / ra quả của từng loài, tạo GỢI Ý (PENDING)
 * kèm câu trích, tài liệu và trang. Chuyên gia duyệt trong Quản trị rồi mới ghi vào hồ sơ loài.
 *   npm run suggest:phenology -- [--apply]
 * Mặc định chạy thử. Chạy lại an toàn (không tạo trùng, không đụng gợi ý đã duyệt/loại).
 */
import { prisma } from '../lib/prisma';
import { fold } from '../utils/fold';

const APPLY = process.argv.includes('--apply');
const EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const EN_RE = new RegExp(`\\b(${EN.join('|')})\\b(?:\\s*(?:to|through|and|-|–|—)\\s*\\b(${EN.join('|')})\\b)?`, 'gi');
const VN_RE = /thang\s*(\d{1,2})(?:\s*(?:[-–—]|den|toi)\s*(?:thang\s*)?(\d{1,2}))?((?:\s*(?:,|va)\s*(?:thang\s*)?\d{1,2}(?!\d))*)/gi;
const KIND: [string, RegExp][] = [
  ['flower', /ra hoa|no hoa|mua hoa|hoa no|thoi ky hoa|flowering|flowers? (?:from|in|during)|\bflower(?:s)?\b/i],
  ['fruit', /ra qua|ra trai|mua qua|qua chin|chin qua|fruiting|fruits? (?:from|in|during|ripen)|\bfruit(?:s)?\b/i],
];

function range(a: number, b: number) {
  const out: number[] = [];
  for (let m = a, n = 0; n < 12; n++, m = (m % 12) + 1) { out.push(m); if (m === b) break; }
  return out;
}
export function monthsIn(sentence: string): number[] {
  const set = new Set<number>();
  for (const m of sentence.matchAll(VN_RE)) {
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : 0;
    if (a < 1 || a > 12) continue;
    if (b >= 1 && b <= 12) range(a, b).forEach((x) => set.add(x)); else set.add(a);
    for (const e of (m[3] ?? '').matchAll(/\d{1,2}/g)) { const x = Number(e[0]); if (x >= 1 && x <= 12) set.add(x); }
  }
  for (const m of sentence.matchAll(EN_RE)) {
    const a = EN.indexOf(m[1].toLowerCase()) + 1, b = m[2] ? EN.indexOf(m[2].toLowerCase()) + 1 : 0;
    if (b) range(a, b).forEach((x) => set.add(x)); else set.add(a);
  }
  return [...set].sort((x, y) => x - y);
}

function foldMap(text: string) {
  let out = ''; const map: number[] = []; let last = false;
  for (let i = 0; i < text.length; i++) {
    let f = text[i].normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
    if (/\s/.test(f)) { if (last || !out) continue; f = ' '; last = true; } else last = false;
    for (const c of f) { out += c; map.push(i); }
  }
  return { out, map };
}

(async () => {
  const species = (await prisma.species.findMany({ where: { published: true, inDwc: true }, select: { id: true, scientificName: true } })).filter((s) => /^[A-Z][a-z-]+ [a-z-]+$/.test(s.scientificName));
  const keys = species.map((s) => ({ ...s, f: fold(s.scientificName) }));
  const pages = await prisma.referencePage.findMany({ select: { referenceId: true, page: true, text: true, folded: true } });
  const found = new Map<string, { speciesId: string; referenceId: string; page: number; kind: string; months: string; quote: string }>();
  for (const p of pages) {
    const hits = keys.filter((s) => p.folded.includes(s.f));
    if (!hits.length) continue;
    const { out, map } = foldMap(p.text);
    // Vị trí mọi lần nhắc tên loài trên trang.
    const mentions: { pos: number; id: string }[] = [];
    for (const s of hits) { let from = 0, n = 0; while (n < 30) { const at = out.indexOf(s.f, from); if (at < 0) break; mentions.push({ pos: at, id: s.id }); from = at + s.f.length; n++; } }
    mentions.sort((a, b) => a.pos - b.pos);
    let offset = 0;
    for (const sent of out.split(/(?<=[.;])\s/)) {
      const start = offset; offset += sent.length + 1;
      // Cắt câu thành mệnh đề theo từ khoá: tháng nào thuộc "hoa", tháng nào thuộc "quả".
      const marks = KIND.flatMap(([kind, kw]) => { const m = kw.exec(sent); return m ? [{ kind, at: m.index }] : []; }).sort((a, b) => a.at - b.at);
      if (!marks.length) continue;
      const clauses = marks.map((m, i) => ({ kind: m.kind, ms: monthsIn(sent.slice(m.at, marks[i + 1]?.at ?? sent.length)) })).filter((c) => c.ms.length > 0 && c.ms.length <= 8);
      if (!clauses.length) continue;
      // Gán cho loài được nhắc gần nhất phía trước (trong 3.000 ký tự) hoặc ngay trong câu.
      let owner: { pos: number; id: string } | null = null;
      for (const m of mentions) { if (m.pos > start + sent.length) break; if (start - m.pos <= 3000) owner = m; }
      if (!owner) continue;
      const quote = p.text.slice(map[Math.min(start, map.length - 1)], map[Math.min(start + sent.length - 1, map.length - 1)] + 1).replace(/\s+/g, ' ').trim().slice(0, 400);
      for (const c of clauses) {
        const key = `${owner.id}|${p.referenceId}|${p.page}|${c.kind}|${c.ms.join(',')}`;
        if (!found.has(key)) found.set(key, { speciesId: owner.id, referenceId: p.referenceId, page: p.page, kind: c.kind, months: c.ms.join(','), quote });
      }
    }
  }
  const list = [...found.values()];
  console.log(`${list.length} gợi ý cho ${new Set(list.map((l) => l.speciesId)).size} loài từ ${new Set(list.map((l) => l.referenceId)).size} tài liệu.`);
  if (!APPLY) { list.slice(0, 8).forEach((l) => console.log(' ', l.kind, l.months, '|', l.quote.slice(0, 140))); return; }
  let created = 0;
  for (const l of list) {
    const r = await prisma.phenologySuggestion.upsert({ where: { speciesId_referenceId_page_kind_months: { speciesId: l.speciesId, referenceId: l.referenceId, page: l.page, kind: l.kind, months: l.months } }, update: {}, create: l });
    if (r.createdAt.getTime() > Date.now() - 60_000) created++;
  }
  console.log(`Đã ghi ${created} gợi ý mới.`);
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
