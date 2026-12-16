import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from './useApi.js';
import { mediaUrl } from './api.js';
import { GROUP } from './taxa.js';
import { Ico, NO_IMAGE } from './ui.jsx';
import { useAuth } from './auth.jsx';

/** Bỏ dấu tiếng Việt, hạ chữ thường — để gõ "chavachannau" hay "cha va" đều tìm được "Chà vá chân nâu". */
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

const PAGES = [
  ['/loai', 'Danh lục loài', 'Tra cứu các loài đã ghi nhận', 'list'],
  ['/ban-do', 'Bản đồ ghi nhận', 'Xem điểm ghi nhận trên bán đảo', 'map'],
  ['/ban-do-tham-quan', 'Bản đồ tham quan', 'Tuyến tham quan, điểm dừng chân, địa danh', 'map'],
  ['/gui-ghi-nhan', 'Gửi ghi nhận', 'Đóng góp quan sát của bạn', 'plus'],
  ['/so-lieu?tab=tai-lieu', 'Thư viện tài liệu', 'Tìm trong toàn văn tài liệu gốc', 'news'],
  ['/so-lieu', 'Dữ liệu (số liệu, tải Darwin Core)', 'Biểu đồ, tải Darwin Core', 'chart'],
  ['/tin-tuc', 'Tin tức và hoạt động', '', 'news'],
// Danh sách chức năng tìm được trong ô tìm kiếm: [đường dẫn | hành động, tên, mô tả, biểu tượng, nhóm, từ khoá, điều kiện]
// Nhóm "Trong trang chủ" cuộn tới mục tương ứng; nhóm Bàn làm việc / Quản trị chỉ hiện với tài khoản có quyền.
const FUNCS = [
  // Trang
  ['/', 'Trang chủ', 'Tìm kiếm nhanh, số liệu, loài hôm nay', 'home', 'Trang', 'tong quan chu dau'],
  ['/loai', 'Danh lục loài', 'Tra cứu, lọc theo nhóm và danh mục bảo tồn', 'list', 'Trang', 'tra cuu loai dong vat thuc vat'],
  ['/ban-do', 'Bản đồ ghi nhận', 'Điểm ghi nhận loài trên bán đảo, lọc theo nhóm, năm', 'map', 'Trang', 'diem ghi nhan vi tri gom cum'],
  ['/ban-do-tham-quan', 'Bản đồ tham quan', 'Tuyến tham quan, điểm dừng chân, địa danh', 'map', 'Trang', 'tuyen diem dung du lich'],
  ['/tin-tuc', 'Tin tức và hoạt động', 'Bài viết, thông báo', 'news', 'Trang', 'bai viet thong bao hoat dong'],
  ['/so-lieu', 'Dữ liệu', 'Biểu đồ, nguồn dữ liệu, tải Darwin Core', 'chart', 'Trang', 'so lieu bieu do thong ke darwin core tai ve open data'],
  ['/so-lieu?tab=tai-lieu', 'Thư viện tài liệu', 'Tìm trong toàn văn tài liệu tham khảo, mở đúng trang', 'news', 'Trang', 'tai lieu tham khao pdf sach bao cao tim toan van'],
  ['/gui-ghi-nhan', 'Gửi ghi nhận', 'Đóng góp quan sát, đính kèm ảnh', 'plus', 'Trang', 'dong gop bao cao quan sat tai anh gui loai moi'],
  ['/gui-ghi-nhan', 'Ghi nhận của tôi', 'Xem ghi nhận đã gửi và chưa gửi', 'list', 'Trang', 'lich su da gui cho duyet', 'login'],
  // Cuộn tới mục trong Trang chủ
  ['#tong-quan', 'Tổng quan bán đảo Sơn Trà', 'Diện tích, vị trí, hình thành', 'news', 'Trong trang chủ', 'gioi thieu dien tich vi tri'],
  ['#lich-su', 'Lịch sử và tên gọi Sơn Trà', 'Từ đảo đến bán đảo, bốn mùa', 'news', 'Trong trang chủ', 'lich su ten goi bon mua'],
  ['#vai-tro', 'Vai trò của bán đảo', 'Lá phổi xanh, che bão, văn hoá, quốc phòng…', 'news', 'Trong trang chủ', 'la phoi xanh che bao du lich sinh thai'],
  ['#da-dang', 'Đa dạng sinh học Sơn Trà', 'Thực vật, động vật, loài đặc trưng', 'list', 'Trong trang chủ', 'sinh hoc thuc vat dong vat dac trung'],
  ['#bien', 'Hệ sinh thái ven biển', 'San hô, cỏ biển, cá rạn', 'map', 'Trong trang chủ', 'bien san ho co bien ca ran'],
  ['#tham-quan', 'Tham quan Sơn Trà', 'Điểm tham quan, tuyến, nơi ngắm loài', 'compass', 'Trong trang chủ', 'du lich diem tuyen ngam loai'],
  ['#nguy-co', 'Mối đe doạ và bảo tồn', 'Kho báu mong manh', 'news', 'Trong trang chủ', 'de doa nguy co bao ton'],
  // Danh lục: lối tắt lọc
  ['/loai?redBook=any', 'Loài trong Sách Đỏ Việt Nam 2024', 'Danh lục lọc theo Sách Đỏ', 'list', 'Danh lục', 'sach do cr en vu nguy cap'],
  ['/loai?tt27=any', 'Loài trong Thông tư 27/2025', 'Danh lục lọc theo danh mục bảo vệ', 'list', 'Danh lục', 'thong tu 27 tt27 danh muc bao ve'],
  ['/loai?status=CR', 'Loài cực kỳ nguy cấp (CR)', 'Mức IUCN cao nhất', 'list', 'Danh lục', 'iucn cr nguy cap'],
  ['/loai?view=list', 'Danh lục dạng danh sách', 'Xem loài theo hàng', 'list', 'Danh lục', 'dang bang hang'],
  // Tài khoản
  ['/dang-nhap', 'Đăng nhập', 'Dành cho cán bộ, cộng tác viên', 'plus', 'Tài khoản', 'tai khoan login', 'guest'],
  ['@logout', 'Đăng xuất', '', 'plus', 'Tài khoản', 'thoat logout', 'login'],
  // Bàn làm việc (cán bộ)
  ['/quan-ly', 'Bàn làm việc', 'Việc chuyên môn hằng ngày', 'list', 'Bàn làm việc', 'quan ly can bo nghiep vu', 'staff'],
  ['/quan-ly', 'Viết và duyệt tin bài', 'Tin bài chờ duyệt, soạn bài mới', 'news', 'Bàn làm việc', 'tin tuc bai viet duyet soan', 'staff'],
  ['/quan-ly?tab=data', 'Nhập bộ dữ liệu', 'Nhập file Excel/CSV, gửi duyệt', 'chart', 'Bàn làm việc', 'import nhap excel csv bo du lieu', 'staff'],
  ['/quan-ly?tab=prop', 'Phiếu sửa hồ sơ loài', 'Đề xuất chỉnh sửa, duyệt phiếu', 'list', 'Bàn làm việc', 'de xuat chinh sua ho so duyet phieu', 'staff'],
  ['/quan-ly?tab=coords', 'Quyền xem toạ độ loài', 'Đề nghị và duyệt xem vị trí loài được bảo vệ', 'map', 'Bàn làm việc', 'toa do vi tri bao ve quyen', 'staff'],
  // Quản trị hệ thống (admin)
  ['/quan-tri', 'Quản trị hệ thống: Tổng quan', 'Việc chờ xử lý, thống kê', 'chart', 'Quản trị', 'admin tong quan', 'admin'],
  ['/quan-tri?tab=data', 'Danh mục dữ liệu', 'Thêm, sửa, ẩn, xoá loài; duyệt ghi nhận; bộ dữ liệu', 'list', 'Quản trị', 'them sua xoa loai ghi nhan bo du lieu quan ly du lieu', 'admin'],
  ['/quan-tri?tab=news', 'Quản trị tin tức', 'Đăng, gỡ, xoá bài', 'news', 'Quản trị', 'tin bai go dang xoa', 'admin'],
  ['/quan-tri?tab=users', 'Quản lý tài khoản', 'Tạo tài khoản, đổi vai trò, đặt lại mật khẩu', 'plus', 'Quản trị', 'nguoi dung vai tro mat khau', 'admin'],
  ['/quan-tri?tab=qa', 'Chất lượng dữ liệu', 'Các cờ cần chủ dữ liệu soát lại', 'chart', 'Quản trị', 'qa loi canh bao du lieu', 'admin'],
  ['/quan-tri?tab=phen', 'Mùa vụ gợi ý từ tài liệu', 'Duyệt tháng ra hoa, ra quả', 'list', 'Quản trị', 'mua vu phenology hoa qua duyet', 'admin'],
  ['/quan-tri?tab=sys', 'Hệ thống', 'Tình trạng máy chủ, bộ nhớ đệm', 'chart', 'Quản trị', 'he thong may chu cache', 'admin'],
];
const allowed = (cond, user) => !cond || (cond === 'login' && !!user) || (cond === 'guest' && !user) || (cond === 'staff' && ['ADMIN', 'RANGER', 'EDITOR', 'EXPERT'].includes(user?.role)) || (cond === 'admin' && user?.role === 'ADMIN');
const toItem = ([to, label, sub, ico, group, , ], idx) => ({ key: `${to}|${idx}`, to, label, sub, ico, group });
const SCROLL_WAIT = 4000;

/** Cuộn tới mục trong Trang chủ (phần giới thiệu tải sau nên thử lại đến khi có). */
function scrollToSection(id) {
  const t0 = Date.now();
  const tick = () => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (Date.now() - t0 < SCROLL_WAIT) setTimeout(tick, 150);
  };
  setTimeout(tick, 150);
}

const Ctx = createContext({ open: () => {} });
export const useSearch = () => useContext(Ctx);

export function SearchProvider({ children }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setOpen((v) => !v); }
      else if (e.key === '/' && !typing) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {isOpen && <Palette onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

function Palette({ onClose }) {
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const all = useApi('/species');
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const index = useMemo(() => (all.data || []).map((s) => ({ s, k: fold(`${s.name} ${s.enName || ''} ${s.scientificName} ${s.synonyms || ''}`), n: fold(s.name), sci: fold(s.scientificName) })), [all.data]);

  const items = useMemo(() => {
    const k = fold(q).trim();
    const fns = FUNCS.map((f, idx) => [f, idx]).filter(([f]) => allowed(f[6], user));
    if (!k) return fns.map(([f, idx]) => toItem(f, idx));
    const sp = [];
    for (const x of index) {
      if (!x.k.includes(k)) continue;
      const rank = x.n.startsWith(k) ? 0 : x.sci.startsWith(k) ? 1 : x.n.includes(k) ? 2 : 3;
      sp.push({ rank, x });
    }
    sp.sort((a, b) => a.rank - b.rank || !!b.x.s.primaryImage - !!a.x.s.primaryImage);
    const out = sp.slice(0, 7).map(({ x }) => ({ key: x.s.id, to: `/loai/${x.s.id}`, label: x.s.name, sub: x.s.scientificName, img: x.s.primaryImage?.thumbUrl, color: GROUP[x.s.group]?.color, tag: x.s.tag }));
    const kk = k.replace(/\s+/g, '');
    const pages = fns.filter(([f]) => { const hay = fold(`${f[1]} ${f[2]} ${f[5]} ${f[4]}`); return hay.includes(k) || hay.replace(/\s+/g, '').includes(kk); }).map(([f, idx]) => toItem(f, idx));
    out.push(...pages.slice(0, 8));
    out.push({ key: '__all', to: `/loai?q=${encodeURIComponent(q.trim())}`, label: `Xem tất cả kết quả cho “${q.trim()}”`, sub: sp.length ? `${sp.length} loài phù hợp` : 'Không có loài trùng khớp', ico: 'search' });
    return out;
  }, [q, index, user]);

  useEffect(() => { setI(0); }, [q]);
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [i]);

  const go = (it) => {
    if (!it) return;
    onClose();
    if (it.to === '@logout') { logout(); nav('/'); }
    else if (it.to.startsWith('#')) { nav('/'); scrollToSection(it.to.slice(1)); }
    else nav(it.to);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setI((v) => Math.min(items.length - 1, v + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[i]); }
  };

  return (
    <div className="pal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Tìm kiếm" onKeyDown={onKey}>
        <div className="pal-in">
          <Ico n="search" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm loài, trang hoặc chức năng (VD: tải dữ liệu, sách đỏ, thêm loài)…" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={`pal-${i}`} autoComplete="off" />
          <button type="button" className="pal-x" onClick={onClose} aria-label="Đóng">Esc</button>
        </div>
        <ul id="pal-list" role="listbox" ref={list} className="pal-list">
          {q && all.loading && !all.data && <li className="pal-h" role="presentation">Đang tải danh lục…</li>}
          {items.map((it, n) => (
            <Fragment key={it.key}>
            {it.group && it.group !== items[n - 1]?.group && <li className="pal-h" role="presentation">{it.group}</li>}
            <li id={`pal-${n}`} role="option" aria-selected={n === i} className={n === i ? 'on' : ''} onMouseMove={() => setI(n)} onClick={() => go(it)}>
              {it.ico
                ? <span className="pal-ic"><Ico n={it.ico} /></span>
                : <span className="pal-th" style={{ '--c': it.color }}>{it.img ? <img src={mediaUrl(it.img)} alt="" loading="lazy" /> : it.tag === undefined ? null : <img src={NO_IMAGE} alt="" loading="lazy" />}</span>}
              <span className="pal-tx"><b>{it.label}</b>{it.sub && <small>{it.sub}</small>}</span>
              {n === i && <kbd>↵</kbd>}
            </li>
            </Fragment>
          ))}
        </ul>
        <div className="pal-ft"><span><kbd>↑</kbd><kbd>↓</kbd> chọn</span><span><kbd>↵</kbd> mở</span><span><kbd>Esc</kbd> đóng</span></div>
      </div>
    </div>
  );
}
