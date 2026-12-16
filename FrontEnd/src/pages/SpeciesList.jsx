import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { Async, Empty, PageHead, SpeciesCard } from '../ui.jsx';
import { GROUPS, STATUS } from '../taxa.js';

const PAGE = 24;

export default function SpeciesList() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const group = sp.get('group') || '';
  const status = sp.get('status') || '';
  const redBook = sp.get('redBook') || '';
  const profile = sp.get('profile') || '';
  const [limit, setLimit] = useState(PAGE);
  const [draft, setDraft] = useState(q);

  const set = (k, v) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    setSp(n, { replace: true });
    setLimit(PAGE);
  };
  const res = useApi('/species', { q, group, status, redBook, profile });
  const total = res.data?.length ?? 0;
  const shown = useMemo(() => (res.data || []).slice(0, limit), [res.data, limit]);

  return (
    <>
      <PageHead title="Danh lục loài" lead="Các loài động vật, thực vật đã ghi nhận ở bán đảo Sơn Trà." />
      <form className="filters card pad" onSubmit={(e) => { e.preventDefault(); set('q', draft.trim()); }} role="search">
        <label className="wide">Tìm kiếm
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Tên Việt hoặc tên khoa học" />
        </label>
        <label>Nhóm
          <select value={group} onChange={(e) => set('group', e.target.value)}>
            <option value="">Tất cả</option>
            {GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </label>
        <label>Mức bảo tồn
          <select value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Tất cả</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{k === 'HERITAGE' ? v.label : `${k} — ${v.label}`}</option>)}
          </select>
        </label>
        <label>Sách Đỏ Việt Nam
          <select value={redBook} onChange={(e) => set('redBook', e.target.value)}>
            <option value="">Tất cả</option>
            <option value="any">Có tên trong Sách Đỏ</option>
            {['CR', 'EN', 'VU'].map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label>Hồ sơ
          <select value={profile} onChange={(e) => set('profile', e.target.value)}>
            <option value="">Tất cả</option>
            <option value="yes">Đã có hồ sơ</option>
          </select>
        </label>
        <button className="btn" type="submit">Tìm / lọc</button>
      </form>
      <Async res={res}>{() => (
        total === 0 ? <Empty>Không có loài phù hợp.</Empty> : (
          <>
            <p className="muted" aria-live="polite">{total.toLocaleString('vi-VN')} loài</p>
            <div className="grid">{shown.map((s) => <SpeciesCard key={s.id} s={s} />)}</div>
            {limit < total && <div className="center"><button className="btn alt" onClick={() => setLimit((l) => l + PAGE)}>Xem thêm</button></div>}
          </>
        )
      )}</Async>
    </>
  );
}
