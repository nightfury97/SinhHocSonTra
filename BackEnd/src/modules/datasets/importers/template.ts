import ExcelJS from 'exceljs';
import { parse } from 'csv-parse/sync';
import type { BasisOfRecord, Prisma, PrismaClient } from '@prisma/client';
import { areaOf } from '../../../utils/geo';

/**
 * Nhập dữ liệu ghi nhận loài theo file mẫu của gói bàn giao lần 4 (Excel hoặc CSV, 13 cột tiếng Việt).
 * Ba bước như kiểu "bảng sửa trực tiếp": (1) đọc file, (2) ghép cột (tự nhận theo tên cột), (3) kiểm tra từng dòng.
 * Còn lỗi thì không nhập; người dùng tải danh sách lỗi, sửa trong file rồi tải lên lại.
 */
export const MAX_ROWS = 20000;
export const BBOX = { latMin: 16.05, latMax: 16.2, lngMin: 108.15, lngMax: 108.4 };

export interface FieldDef { key: FieldKey; header: string; aliases: string[]; required: boolean; help: string; example: string }
export type FieldKey = 'rid' | 'sci' | 'vn' | 'date' | 'lat' | 'lng' | 'unc' | 'n' | 'basis' | 'obs' | 'loc' | 'hab' | 'note';

export const FIELDS: FieldDef[] = [
  { key: 'rid', header: 'ma_ban_ghi', aliases: ['occurrenceid'], required: false, help: 'Mã riêng của dòng trong bộ dữ liệu, không trùng nhau. Để trống thì hệ thống tự đánh số.', example: 'GV-2023-001' },
  { key: 'sci', header: 'ten_khoa_hoc', aliases: ['scientificname'], required: true, help: 'Tên khoa học có trong danh lục (xem trang "Danh muc loai"). Có thể kèm tác giả, hệ thống tự bỏ phần tác giả.', example: 'Pygathrix nemaeus' },
  { key: 'vn', header: 'ten_tieng_viet', aliases: ['vernacularname'], required: false, help: 'Chỉ để đối chiếu; khác tên trong danh lục thì cảnh báo.', example: 'Chà vá chân nâu' },
  { key: 'date', header: 'ngay_quan_sat', aliases: ['eventdate'], required: true, help: 'dd/mm/yyyy hoặc yyyy-mm-dd; chỉ biết tháng/năm thì ghi 08/2023 hoặc 2023. Không được ở tương lai.', example: '20/08/2023' },
  { key: 'lat', header: 'vi_do', aliases: ['decimallatitude', 'latitude'], required: false, help: 'Vĩ độ, độ thập phân WGS84, trong vùng bán đảo (16,05 đến 16,20).', example: '16.1215' },
  { key: 'lng', header: 'kinh_do', aliases: ['decimallongitude', 'longitude'], required: false, help: 'Kinh độ, độ thập phân WGS84 (108,15 đến 108,40). Có vĩ độ thì phải có kinh độ và ngược lại.', example: '108.2731' },
  { key: 'unc', header: 'sai_so_m', aliases: ['coordinateuncertaintyinmeters'], required: false, help: 'Sai số vị trí, mét (số dương).', example: '20' },
  { key: 'n', header: 'so_luong', aliases: ['individualcount'], required: false, help: 'Số cá thể, số nguyên từ 1.', example: '7' },
  { key: 'basis', header: 'hinh_thuc', aliases: ['basisofrecord'], required: true, help: 'Quan sát trực tiếp; Ảnh, ghi âm; Mẫu vật; Tài liệu.', example: 'Quan sát trực tiếp' },
  { key: 'obs', header: 'nguoi_ghi_nhan', aliases: ['recordedby'], required: true, help: 'Người hoặc nhóm ghi nhận.', example: 'Nhóm khảo sát GreenViet' },
  { key: 'loc', header: 'dia_diem', aliases: ['locality'], required: false, help: 'Tên địa điểm hoặc tuyến. Bắt buộc khi không có toạ độ.', example: 'Tuyến Bãi Bắc' },
  { key: 'hab', header: 'sinh_canh', aliases: ['habitat'], required: false, help: 'Rừng; Trảng cây bụi; Ven suối; Rạn san hô; Thảm cỏ biển; Biển ven bờ; Khu dân cư.', example: 'Rừng' },
  { key: 'note', header: 'ghi_chu', aliases: ['occurrenceremarks'], required: false, help: 'Ghi chú thêm (tập tính, độ tuổi...).', example: 'Đàn có 2 con non' },
];
export const HABITATS = ['Rừng', 'Trảng cây bụi', 'Ven suối', 'Rạn san hô', 'Thảm cỏ biển', 'Biển ven bờ', 'Khu dân cư'];

export const fold = (t: unknown) =>
  String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[_\s]+/g, ' ').trim();

const BASIS: Record<string, BasisOfRecord> = {
  'quan sat truc tiep': 'HUMAN_OBSERVATION', humanobservation: 'HUMAN_OBSERVATION',
  'anh, ghi am': 'MACHINE_OBSERVATION', anh: 'MACHINE_OBSERVATION', 'ghi am': 'MACHINE_OBSERVATION', machineobservation: 'MACHINE_OBSERVATION',
  'mau vat': 'PRESERVED_SPECIMEN', preservedspecimen: 'PRESERVED_SPECIMEN',
  'tai lieu': 'OTHER', materialcitation: 'OTHER',
};

// ───────── Đọc file ─────────
export interface Sheet { headers: string[]; rows: string[][]; encoding?: string }

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as unknown as Record<string, unknown>;
    if ('result' in o) return cellText(o.result as ExcelJS.CellValue);
    if ('richText' in o) return (o.richText as { text: string }[]).map((t) => t.text).join('');
    if ('text' in o) return String(o.text);
    return '';
  }
  return String(v).trim();
}

export async function readSheet(buf: Buffer, filename: string): Promise<Sheet> {
  const isXlsx = /\.xlsx$/i.test(filename) || (buf[0] === 0x50 && buf[1] === 0x4b);
  let table: string[][];
  let encoding: string | undefined;
  if (isXlsx) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    // Ưu tiên trang "Nhap lieu" của file mẫu, không có thì lấy trang đầu có dữ liệu.
    const ws = wb.worksheets.find((w) => fold(w.name) === 'nhap lieu') ?? wb.worksheets.find((w) => w.actualRowCount > 0);
    if (!ws) throw new Error('File Excel không có trang dữ liệu nào');
    table = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) cells.push(cellText(row.getCell(c).value));
      table.push(cells);
    });
  } else {
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); encoding = 'utf-8'; }
    catch { text = new TextDecoder('windows-1258').decode(buf); encoding = 'windows-1258'; }
    text = text.replace(/^﻿/, '').normalize('NFC');
    const first = text.split('\n')[0] ?? '';
    const delimiter = first.split(';').length > first.split(',').length ? ';' : ',';
    table = parse(text, { delimiter, skip_empty_lines: true, relax_column_count: true, trim: true }) as string[][];
  }
  // Dòng đầu có chữ là tiêu đề. Bỏ các dòng trống hoàn toàn.
  const head = table.findIndex((r) => r.some((c) => c.trim()));
  if (head < 0) throw new Error('File trống');
  const headers = table[head].map((h) => h.trim());
  const rows = table.slice(head + 1).filter((r) => r.some((c) => c.trim()));
  if (rows.length > MAX_ROWS) throw new Error(`File có ${rows.length} dòng, vượt giới hạn ${MAX_ROWS} dòng. Hãy chia nhỏ file.`);
  return { headers, rows, encoding };
}

/** Tự ghép cột: index cột trong file → khoá trường (hoặc null nếu không nhận ra). */
export function autoMap(headers: string[]): (FieldKey | null)[] {
  const used = new Set<FieldKey>();
  return headers.map((h) => {
    const f = fold(h);
    const def = FIELDS.find((d) => !used.has(d.key) && (fold(d.header) === f || d.aliases.includes(f.replace(/\s/g, ''))));
    if (def) used.add(def.key);
    return def?.key ?? null;
  });
}

// ───────── Kiểm tra ─────────
export interface Issue { row: number; column: string; value: string; message: string }
export interface CleanRow {
  row: number; rid: string | null; speciesId: string; speciesName: string; level: number; observedAt: Date; precision: 'day' | 'month' | 'year';
  lat: number | null; lng: number | null; unc: number | null; n: number | null; basis: BasisOfRecord; observer: string;
  place: string; habitat: string | null; note: string | null; area: string;
}
export interface Validation {
  errors: Issue[]; warnings: Issue[]; clean: CleanRow[];
  summary: { rows: number; species: number; from: string | null; to: string | null; withCoords: number; protectedRows: number; byArea: Record<string, number> };
  missingRequired: string[];
}

function parseDate(raw: string, today: Date): { date: Date; precision: 'day' | 'month' | 'year' } | null {
  const t = raw.trim();
  let m: RegExpExecArray | null;
  const mk = (y: number, mo: number, d: number, precision: 'day' | 'month' | 'year') => {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? { date: dt, precision } : null;
  };
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) return mk(+m[1], +m[2], +m[3], 'day');
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) return mk(+m[3], +m[2], +m[1], 'day');
  if ((m = /^(\d{1,2})[/.-](\d{4})$/.exec(t))) return mk(+m[2], +m[1], 1, 'month');
  if ((m = /^(\d{4})$/.exec(t))) return +m[1] >= 1900 && +m[1] <= today.getUTCFullYear() ? mk(+m[1], 1, 1, 'year') : null;
  return null;
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export interface SpeciesRef { id: string; name: string; scientificName: string; protectionLevel: number; synonyms: string | null }

export function validate(sheet: Sheet, mapping: (FieldKey | null)[], species: SpeciesRef[], existingIds: Set<string> = new Set()): Validation {
  const today = new Date();
  const idx = new Map<FieldKey, number>();
  mapping.forEach((k, i) => { if (k && !idx.has(k)) idx.set(k, i); });
  const missingRequired = FIELDS.filter((f) => f.required && !idx.has(f.key)).map((f) => f.header);

  const byName = new Map<string, SpeciesRef>();
  const bySyn = new Map<string, SpeciesRef>();
  for (const s of species) {
    byName.set(fold(s.scientificName), s);
    for (const syn of (s.synonyms ?? '').split(/[;,]/)) if (/^[A-Z][a-z-]+ [a-z-]+/.test(syn.trim())) bySyn.set(fold(syn.trim().split(' ').slice(0, 2).join(' ')), s);
  }
  const allNames = [...byName.keys()];

  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const clean: CleanRow[] = [];
  const seenRid = new Set<string>();
  const headerOf = (k: FieldKey) => FIELDS.find((f) => f.key === k)!.header;
  const get = (r: string[], k: FieldKey) => (idx.has(k) ? (r[idx.get(k)!] ?? '').trim() : '');

  sheet.rows.forEach((r, i) => {
    const row = i + 2; // dòng trong file (tính cả tiêu đề)
    const E = (k: FieldKey, message: string) => errors.push({ row, column: headerOf(k), value: get(r, k), message });
    const W = (k: FieldKey, message: string) => warnings.push({ row, column: headerOf(k), value: get(r, k), message });
    const before = errors.length;

    // Loài
    const sciRaw = get(r, 'sci');
    let sp: SpeciesRef | undefined;
    if (!sciRaw) E('sci', 'Thiếu tên khoa học');
    else {
      const words = sciRaw.replace(/\s+/g, ' ').split(' ');
      const key2 = fold(words.slice(0, 2).join(' '));
      sp = byName.get(fold(sciRaw)) ?? byName.get(key2) ?? bySyn.get(key2);
      if (!sp) {
        const near = allNames.map((n) => [n, lev(n, key2)] as const).filter(([, d]) => d <= 3).sort((a, b) => a[1] - b[1])[0];
        E('sci', `Không có trong danh lục${near ? `. Có phải "${byName.get(near[0])!.scientificName}"?` : '. Hãy xem trang "Danh muc loai" trong file mẫu.'}`);
      } else {
        const vn = get(r, 'vn');
        if (vn && fold(vn) !== fold(sp.name) && sp.name !== sp.scientificName) W('vn', `Khác tên trong danh lục ("${sp.name}")`);
        if (fold(sp.scientificName) !== fold(sciRaw) && !byName.has(fold(sciRaw)) && bySyn.has(key2) && !byName.has(key2)) W('sci', `Là tên đồng nghĩa, hệ thống ghi nhận cho "${sp.scientificName}"`);
      }
    }

    // Ngày
    const dateRaw = get(r, 'date');
    let date: ReturnType<typeof parseDate> = null;
    if (!dateRaw) E('date', 'Thiếu ngày quan sát');
    else {
      date = parseDate(dateRaw, today);
      if (!date) E('date', /^\d{4}$/.test(dateRaw) && +dateRaw > today.getUTCFullYear() ? 'Năm ở tương lai' : 'Ngày không hợp lệ. Dùng 20/08/2023, 2023-08-20, 08/2023 hoặc 2023');
      else if (date.date.getTime() > today.getTime()) { E('date', 'Ngày ở tương lai'); date = null; }
    }

    // Toạ độ
    const num = (k: FieldKey) => {
      const v = get(r, k);
      if (!v) return null;
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) ? n : NaN;
    };
    const lat = num('lat');
    const lng = num('lng');
    if (Number.isNaN(lat)) E('lat', 'Vĩ độ phải là số độ thập phân (không ghi độ, phút, giây)');
    if (Number.isNaN(lng)) E('lng', 'Kinh độ phải là số độ thập phân (không ghi độ, phút, giây)');
    if ((lat === null) !== (lng === null)) E(lat === null ? 'lat' : 'lng', 'Có vĩ độ thì phải có kinh độ và ngược lại');
    if (lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      if (lat < BBOX.latMin || lat > BBOX.latMax) E('lat', `Ngoài vùng bán đảo (${BBOX.latMin} đến ${BBOX.latMax})`);
      if (lng < BBOX.lngMin || lng > BBOX.lngMax) E('lng', `Ngoài vùng bán đảo (${BBOX.lngMin} đến ${BBOX.lngMax})`);
    }
    const hasCoords = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);
    const loc = get(r, 'loc');
    if (!hasCoords && !loc) E('loc', 'Không có toạ độ thì phải ghi địa điểm');

    const unc = num('unc');
    if (unc !== null && (Number.isNaN(unc) || unc <= 0)) E('unc', 'Sai số phải là số dương (mét)');
    const n = num('n');
    if (n !== null && (Number.isNaN(n) || !Number.isInteger(n) || n < 1)) E('n', 'Số lượng phải là số nguyên từ 1');

    const basisRaw = get(r, 'basis');
    const basis = BASIS[fold(basisRaw)] ?? BASIS[fold(basisRaw).replace(/\s/g, '')];
    if (!basisRaw) E('basis', 'Thiếu hình thức ghi nhận');
    else if (!basis) E('basis', 'Chọn một trong: Quan sát trực tiếp; Ảnh, ghi âm; Mẫu vật; Tài liệu');
    const observer = get(r, 'obs');
    if (!observer) E('obs', 'Thiếu người ghi nhận');
    const hab = get(r, 'hab');
    const habCanon = hab ? HABITATS.find((h) => fold(h) === fold(hab)) : undefined;
    if (hab && !habCanon) E('hab', `Chọn một trong: ${HABITATS.join('; ')}`);

    const rid = get(r, 'rid');
    if (rid) {
      if (seenRid.has(rid)) E('rid', 'Mã bản ghi bị trùng trong file');
      seenRid.add(rid);
      if (existingIds.has(rid)) W('rid', 'Mã đã có trong bộ dữ liệu cùng mã; bản ghi cũ sẽ được cập nhật');
    }

    if (errors.length === before && sp && date && basis) {
      const note = [habCanon && `Sinh cảnh: ${habCanon}`, unc && `Sai số vị trí ${unc} m`, date.precision !== 'day' && `Ngày ghi nhận gần đúng (${dateRaw})`, get(r, 'note')].filter(Boolean).join('. ');
      clean.push({
        row, rid: rid || null, speciesId: sp.id, speciesName: sp.scientificName, level: sp.protectionLevel,
        observedAt: date.date, precision: date.precision, lat: hasCoords ? lat : null, lng: hasCoords ? lng : null,
        unc, n, basis, observer, place: loc || areaOf(lat, lng), habitat: habCanon ?? null, note: note || null,
        area: hasCoords ? areaOf(lat, lng) : 'Chưa xác định khu vực',
      });
    }
  });

  const dates = clean.map((c) => c.observedAt.getTime());
  const byArea: Record<string, number> = {};
  clean.forEach((c) => { byArea[c.area] = (byArea[c.area] ?? 0) + 1; });
  return {
    errors, warnings, clean, missingRequired,
    summary: {
      rows: sheet.rows.length,
      species: new Set(clean.map((c) => c.speciesId)).size,
      from: dates.length ? new Date(Math.min(...dates)).toISOString().slice(0, 10) : null,
      to: dates.length ? new Date(Math.max(...dates)).toISOString().slice(0, 10) : null,
      withCoords: clean.filter((c) => c.lat !== null).length,
      protectedRows: clean.filter((c) => c.level < 3).length,
      byArea,
    },
  };
}

// ───────── Ghi ─────────
export async function writeDataset(
  prisma: PrismaClient,
  clean: CleanRow[],
  meta: { code: string; name: string; sourceFile: string; publisher?: string | null; license?: string | null; description?: string | null; importedById: string }
) {
  return prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      if (await tx.dataset.findUnique({ where: { code: meta.code }, select: { id: true } })) {
        throw Object.assign(new Error(`Mã bộ dữ liệu "${meta.code}" đã tồn tại. Chọn mã khác hoặc xoá/lưu trữ bộ cũ trước.`), { conflict: true });
      }
      const ds = await tx.dataset.create({
        data: {
          code: meta.code, name: meta.name, kind: 'OCCURRENCE', sourceFile: meta.sourceFile, publisher: meta.publisher ?? null,
          license: meta.license ?? null, description: meta.description ?? null, importedById: meta.importedById, status: 'PENDING', submittedAt: new Date(),
        },
      });
      await tx.observation.createMany({
        data: clean.map((c, i) => ({
          speciesId: c.speciesId, datasetId: ds.id, externalId: `${meta.code}:${c.rid ?? `r${i + 1}`}`, basisOfRecord: c.basis,
          identifiedBy: c.observer, place: c.place, area: c.area, note: c.note, count: c.n, lat: c.lat, lng: c.lng,
          status: 'APPROVED' as const, observedAt: c.observedAt,
        })),
      });
      return ds;
    },
    { timeout: 120_000 }
  );
}
