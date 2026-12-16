import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from './useApi.js';
import { mediaUrl } from './api.js';
import { GROUP } from './taxa.js';
import { Ico, NO_IMAGE } from './ui.jsx';

/** Bỏ dấu tiếng Việt, hạ chữ thường — để gõ "chavachannau" hay "cha va" đều tìm được "Chà vá chân nâu". */
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

const PAGES = [
  ['/gioi-thieu', 'Giới thiệu bán đảo Sơn Trà', 'Lịch sử, vai trò, đa dạng sinh học, mối đe doạ', 'news'],
  ['/loai', 'Danh lục loài', 'Tra cứu các loài đã ghi nhận', 'list'],
  ['/ban-do', 'Bản đồ ghi nhận', 'Xem điểm ghi nhận trên bán đảo', 'map'],
  ['/tham-quan', 'Tham quan Sơn Trà', 'Điểm dừng, tuyến và nơi ngắm loài', 'compass'],
  ['/ban-do-tham-quan', 'Bản đồ tham quan', 'Tuyến tham quan, điểm dừng chân, địa danh', 'map'],
  ['/gui-ghi-nhan', 'Gửi ghi nhận', 'Đóng góp quan sát của bạn', 'plus'],
  ['/tai-lieu', 'Thư viện tài liệu', 'Tìm trong toàn văn tài liệu gốc', 'news'],
  ['/so-lieu', 'Số liệu và dữ liệu mở', 'Biểu đồ, tải Darwin Core', 'chart'],
  ['/tin-tuc', 'Tin tức và hoạt động', '', 'news'],
];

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
    if (!k) return PAGES.map(([to, label, sub, ico]) => ({ key: to, to, label, sub, ico }));
    const sp = [];
    for (const x of index) {
      if (!x.k.includes(k)) continue;
      const rank = x.n.startsWith(k) ? 0 : x.sci.startsWith(k) ? 1 : x.n.includes(k) ? 2 : 3;
      sp.push({ rank, x });
    }
    sp.sort((a, b) => a.rank - b.rank || !!b.x.s.primaryImage - !!a.x.s.primaryImage);
    const out = sp.slice(0, 7).map(({ x }) => ({ key: x.s.id, to: `/loai/${x.s.id}`, label: x.s.name, sub: x.s.scientificName, img: x.s.primaryImage?.thumbUrl, color: GROUP[x.s.group]?.color, tag: x.s.tag }));
    const pages = PAGES.filter(([, label]) => fold(label).includes(k)).map(([to, label, sub, ico]) => ({ key: to, to, label, sub, ico }));
    out.push(...pages.slice(0, 2));
    out.push({ key: '__all', to: `/loai?q=${encodeURIComponent(q.trim())}`, label: `Xem tất cả kết quả cho “${q.trim()}”`, sub: sp.length ? `${sp.length} loài phù hợp` : 'Không có loài trùng khớp', ico: 'search' });
    return out;
  }, [q, index]);

  useEffect(() => { setI(0); }, [q]);
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [i]);

  const go = (it) => { if (it) { nav(it.to); onClose(); } };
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
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm loài theo tên Việt, tên khoa học hoặc chuyển nhanh tới trang…" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={`pal-${i}`} autoComplete="off" />
          <button type="button" className="pal-x" onClick={onClose} aria-label="Đóng">Esc</button>
        </div>
        <ul id="pal-list" role="listbox" ref={list} className="pal-list">
          {!q && <li className="pal-h" role="presentation">Chuyển nhanh</li>}
          {q && all.loading && !all.data && <li className="pal-h" role="presentation">Đang tải danh lục…</li>}
          {items.map((it, n) => (
            <li key={it.key} id={`pal-${n}`} role="option" aria-selected={n === i} className={n === i ? 'on' : ''} onMouseMove={() => setI(n)} onClick={() => go(it)}>
              {it.ico
                ? <span className="pal-ic"><Ico n={it.ico} /></span>
                : <span className="pal-th" style={{ '--c': it.color }}>{it.img ? <img src={mediaUrl(it.img)} alt="" loading="lazy" /> : it.tag === undefined ? null : <img src={NO_IMAGE} alt="" loading="lazy" />}</span>}
              <span className="pal-tx"><b>{it.label}</b>{it.sub && <small>{it.sub}</small>}</span>
              {n === i && <kbd>↵</kbd>}
            </li>
          ))}
        </ul>
        <div className="pal-ft"><span><kbd>↑</kbd><kbd>↓</kbd> chọn</span><span><kbd>↵</kbd> mở</span><span><kbd>Esc</kbd> đóng</span></div>
      </div>
    </div>
  );
}
