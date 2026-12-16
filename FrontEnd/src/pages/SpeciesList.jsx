import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { Async, Empty, PageHead, SpeciesCard, SpeciesRow, SkeletonGrid, Ico } from '../ui.jsx';
import { GROUPS, STATUS } from '../taxa.js';

const PAGE = 24;
const THREAT = ['CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE', 'HERITAGE'];
const rank = (s) => { const i = THREAT.indexOf(s.status); return i < 0 ? 99 : i; };
const byName = (a, b) => a.name.localeCompare(b.name, 'vi');
// Ưu tiên loài có tên Việt và có ảnh để trang đầu đẹp và dễ nhận ra; phần còn lại xếp theo tên.
const quality = (s) => (s.name !== s.scientificName ? 0 : 2) + (s.primaryImage ? 0 : 1);
const SORTS = {
  rec: ['Đề xuất (có tên Việt, có ảnh)', (a, b) => quality(a) - quality(b) || byName(a, b)],
  az: ['Tên A → Z', byName],
  threat: ['Mức đe doạ cao trước', (a, b) => rank(a) - rank(b) || byName(a, b)],
};

export default function SpeciesList() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const group = sp.get('group') || '';
  const status = sp.get('status') || '';
  const redBook = sp.get('redBook') || '';
  const tt27 = sp.get('tt27') || '';
  const profile = sp.get('profile') || '';
  const sort = SORTS[sp.get('sort')] ? sp.get('sort') : 'rec';
  const view = sp.get('view') === 'list' ? 'list' : 'grid';
  const [limit, setLimit] = useState(PAGE);
  const [draft, setDraft] = useState(q);
  const sentinel = useRef(null);

  const set = (k, v) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    setSp(n, { replace: true });
    setLimit(PAGE);
  };
  // Gõ đến đâu lọc đến đó (chờ 300 ms), không cần bấm nút.
  useEffect(() => {
    if (draft.trim() === q) return undefined;
    const t = setTimeout(() => set('q', draft.trim()), 300);
    return () => clearTimeout(t);
  });
  useEffect(() => { setDraft(q); }, [q]);

  const res = useApi('/species', { q, group, status, redBook, tt27, profile });
  const counts = useApi('/map/filters');
  const gcount = Object.fromEntries((counts.data || []).map((f) => [f.group, f.count]));
  const sorted = useMemo(() => [...(res.data || [])].sort(SORTS[sort][1]), [res.data, sort]);
  const total = sorted.length;
  const shown = sorted.slice(0, limit);

  // Cuộn gần cuối thì tự tải thêm.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || limit >= total) return undefined;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setLimit((l) => l + PAGE); }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, total, view]);

  const chips = [
    q && ['q', `“${q}”`],
    status && ['status', `IUCN 2026: ${STATUS[status]?.label || status}`],
    redBook && ['redBook', redBook === 'any' ? 'Có trong Sách Đỏ VN 2024' : `Sách Đỏ VN 2024: ${redBook}`],
    tt27 && ['tt27', tt27 === 'any' ? 'Có trong TT 27/2025' : `TT 27/2025: ${tt27}`],
    profile && ['profile', 'Đã có hồ sơ'],
  ].filter(Boolean);
  const advCount = [status, redBook, tt27, profile].filter(Boolean).length;
  const clearAll = () => { const n = new URLSearchParams(); if (sp.get('view')) n.set('view', sp.get('view')); if (sp.get('sort')) n.set('sort', sp.get('sort')); setSp(n, { replace: true }); setLimit(PAGE); };

  return (
    <>
      <PageHead title="Danh lục loài" lead="Các loài động vật, thực vật đã ghi nhận ở bán đảo Sơn Trà." />

      <div className="lbar">
        <div className="lbar-top">
          <label className="lsearch">
            <span className="sr">Tìm kiếm trong danh lục</span>
            <Ico n="search" />
            <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Lọc theo tên Việt hoặc tên khoa học" />
          </label>
          <label className="lsort"><span className="sr">Sắp xếp</span>
            <select value={sort} onChange={(e) => set('sort', e.target.value === 'rec' ? '' : e.target.value)}>
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          </label>
          <div className="seg" role="group" aria-label="Kiểu hiển thị">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => set('view', '')} title="Dạng lưới"><Ico n="grid" size={18} /></button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => set('view', 'list')} title="Dạng danh sách"><Ico n="list" size={18} /></button>
          </div>
        </div>

        <div className="gtabs" role="group" aria-label="Nhóm sinh vật">
          <button type="button" aria-pressed={!group} onClick={() => set('group', '')}>Tất cả</button>
          {GROUPS.map((g) => (
            <button key={g.value} type="button" aria-pressed={group === g.value} style={{ '--c': g.color }} onClick={() => set('group', group === g.value ? '' : g.value)}>
              <i />{g.label}{gcount[g.value] != null && <small>{gcount[g.value]}</small>}
            </button>
          ))}
        </div>

        <details className="adv" open={advCount > 0}>
          <summary>Bộ lọc nâng cao{advCount > 0 && <b>{advCount}</b>}</summary>
          <div className="adv-in">
            <label>Sách Đỏ Việt Nam 2024
              <select value={redBook} onChange={(e) => set('redBook', e.target.value)}>
                <option value="">Tất cả</option>
                <option value="any">Có tên trong Sách Đỏ</option>
                {['CR', 'EN', 'VU', 'NT'].map((k) => <option key={k} value={k}>{k} — {STATUS[k].label}</option>)}
              </select>
            </label>
            <label>Thông tư 27/2025/TT-BNNMT
              <select value={tt27} onChange={(e) => set('tt27', e.target.value)}>
                <option value="">Tất cả</option>
                <option value="any">Có trong danh mục</option>
                <option value="IB">Nhóm IB</option>
                <option value="IIA">Nhóm IIA</option>
                <option value="IIB">Nhóm IIB</option>
              </select>
            </label>
            <label>IUCN 2026
              <select value={status} onChange={(e) => set('status', e.target.value)}>
                <option value="">Tất cả</option>
                {Object.entries(STATUS).filter(([k]) => k !== 'HERITAGE').map(([k, v]) => <option key={k} value={k}>{k} — {v.label}</option>)}
              </select>
            </label>
            <label>Hồ sơ
              <select value={profile} onChange={(e) => set('profile', e.target.value)}>
                <option value="">Tất cả</option>
                <option value="yes">Đã có hồ sơ</option>
              </select>
            </label>
          </div>
        </details>
      </div>

      <div className="rbar" aria-live="polite">
        <span className="muted">{res.data ? `${total.toLocaleString('vi-VN')} loài` : 'Đang tải…'}</span>
        {chips.map(([k, label]) => (
          <button key={k} type="button" className="fchip" onClick={() => set(k, '')} aria-label={`Bỏ lọc ${label}`}>{label} <span aria-hidden="true">×</span></button>
        ))}
        {(chips.length > 0 || group) && <button type="button" className="linklike" onClick={clearAll}>Xoá tất cả bộ lọc</button>}
      </div>

      <Async res={res} skeleton={<SkeletonGrid n={8} />}>{() => (
        total === 0 ? (
          <Empty>
            <p>Không có loài phù hợp với bộ lọc hiện tại.</p>
            <button type="button" className="btn alt" onClick={clearAll}>Xoá bộ lọc</button>
          </Empty>
        ) : (
          <>
            {view === 'grid'
              ? <div className="grid">{shown.map((s) => <SpeciesCard key={s.id} s={s} />)}</div>
              : <div className="rows">{shown.map((s) => <SpeciesRow key={s.id} s={s} />)}</div>}
            {limit < total && (
              <div className="center" ref={sentinel}>
                <button className="btn alt" onClick={() => setLimit((l) => l + PAGE)}>Xem thêm ({(total - limit).toLocaleString('vi-VN')} loài)</button>
              </div>
            )}
          </>
        )
      )}</Async>
    </>
  );
}
