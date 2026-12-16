import { Link } from 'react-router-dom';
import { GROUP, STATUS, RECORD } from './taxa.js';
import { mediaUrl } from './api.js';

export const Loading = () => (
  <div className="skel-wrap" role="status" aria-label="Đang tải dữ liệu">
    <div className="skel" style={{ width: '40%' }} /><div className="skel" /><div className="skel" style={{ width: '85%' }} /><div className="skel" style={{ width: '60%' }} />
  </div>
);
export const SkeletonGrid = ({ n = 8 }) => (
  <div className="grid" role="status" aria-label="Đang tải danh sách">
    {Array.from({ length: n }, (_, i) => <div key={i} className="card sk-card"><div className="skel sk-img" /><div className="skel" style={{ width: '70%', margin: '12px 14px 6px' }} /><div className="skel" style={{ width: '50%', margin: '0 14px 14px' }} /></div>)}
  </div>
);

const ICONS = {
  search: 'M11 4a7 7 0 1 0 4.2 12.6l4.1 4.1 1.4-1.4-4.1-4.1A7 7 0 0 0 11 4zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  list: 'M4 5h16v2H4zm0 6h16v2H4zm0 6h16v2H4z',
  grid: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  map: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.2 5.8-2.1 6.3-6.3 2.1 2.1-6.3z',
  plus: 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z',
  chart: 'M4 20V4h2v14h14v2zm4-4V9h3v7zm5 0V6h3v10zm5 0v-5h3v5z',
  news: 'M5 4h12a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H7a3 3 0 0 1-3-3V5a1 1 0 0 1 1-1zm1 2v11a1 1 0 0 0 1 1h10V6zm2 2h6v2H8zm0 4h6v2H8z',
  home: 'M12 3 2 12h3v8h5v-5h4v5h5v-8h3z',
  menu: 'M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z',
  close: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4l5.6 5.6 1.4-1.4L13.4 12 19 6.4 17.6 5 12 10.6z',
  shuffle: 'M16 3h5v5l-2-2-4.6 4.6-1.4-1.4L17.6 4.6zM3 6h4.5l9 12H21v2h-5.5l-9-12H3zm0 12h4l2.2-2.9 1.3 1.7L8.5 20H3zm13.4-4.4 1.4-1.4L21 15v5h-5l2-2z',
  link: 'M10.6 13.4a3 3 0 0 0 4.2 0l3.5-3.5a3 3 0 0 0-4.2-4.2l-1 1 1.4 1.4 1-1a1 1 0 0 1 1.4 1.4l-3.5 3.5a1 1 0 0 1-1.4 0zm2.8-2.8a3 3 0 0 0-4.2 0l-3.5 3.5a3 3 0 0 0 4.2 4.2l1-1-1.4-1.4-1 1a1 1 0 0 1-1.4-1.4l3.5-3.5a1 1 0 0 1 1.4 0z',
  up: 'M12 5 4 13l1.4 1.4L11 8.8V20h2V8.8l5.6 5.6L20 13z',
};
/** Ảnh chung (có chữ NO IMAGE) cho loài chưa có ảnh, để các thẻ đồng nhất. */
export const NO_IMAGE = `${import.meta.env.BASE_URL}img/no-image.svg`;
export const Ico = ({ n, size = 20 }) => <svg className="ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d={ICONS[n]} /></svg>;

export const ErrorBox = ({ error }) => <div className="state err" role="alert">{error?.message || 'Có lỗi xảy ra.'}</div>;
export const Empty = ({ children }) => <div className="state">{children}</div>;

export function Async({ res, children, skeleton }) {
  if (res.loading && res.data === undefined) return skeleton || <Loading />;
  if (res.error) return <ErrorBox error={res.error} />;
  return children(res.data);
}

export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || STATUS.NE;
  return <span className={`badge ${s.cls}`}>{status === 'HERITAGE' ? '' : `${status} · `}{s.label}</span>;
};

/** Ba cột tình trạng bảo tồn: Sách Đỏ Việt Nam 2024 · Thông tư 27/2025/TT-BNNMT · IUCN 2026. */
const iucnOf = (s) => (s.status && s.status !== 'NE' ? s.status : null);
export function ConsBadges({ s }) {
  const cols = [
    ['SĐVN 2024', s.redBook, s.redBook && (['CR', 'EN'].includes(s.redBook) ? 'st-red' : 'st-orange'), 'Sách Đỏ Việt Nam 2024'],
    ['TT 27/2025', s.tt27, s.tt27 && 'st-orange', 'Thông tư 27/2025/TT-BNNMT'],
    ['IUCN 2026', iucnOf(s), iucnOf(s) && STATUS[s.status]?.cls, 'Danh lục Đỏ IUCN 2026'],
  ];
  return (
    <ul className="cons3" aria-label="Tình trạng bảo tồn">
      {cols.map(([label, val, cls, title]) => <li key={label} title={title}><small>{label}</small>{val ? <span className={`badge ${cls}`}>{val}</span> : <span className="none">—</span>}</li>)}
    </ul>
  );
}

export function SpeciesRow({ s }) {
  const g = GROUP[s.group];
  return (
    <Link to={`/loai/${s.id}`} className="card sp-row">
      <div className="sp-th" style={{ '--c': g?.color }}>
        {s.primaryImage ? <img src={mediaUrl(s.primaryImage.thumbUrl)} alt="" loading="lazy" /> : <img className="noimg" src={NO_IMAGE} alt="" loading="lazy" />}
      </div>
      <div className="sp-rb">
        <h3>{s.name}</h3>
        <em>{s.scientificName}</em>
      </div>
      <span className="sp-grp"><i style={{ background: g?.color }} />{g?.label}</span>
      <ConsBadges s={s} />
    </Link>
  );
}

export function SpeciesCard({ s }) {
  const img = s.primaryImage;
  const g = GROUP[s.group];
  return (
    <Link to={`/loai/${s.id}`} className="card sp-card">
      <div className="sp-img" style={{ '--c': g?.color }}>
<<<<<<< Updated upstream
        {img ? <img src={mediaUrl(img.thumbUrl)} alt={s.name} loading="lazy" /> : <img className="noimg" src={NO_IMAGE} alt={`${s.name}: chưa có ảnh`} loading="lazy" />}
=======
        {img ? <img src={mediaUrl(img.thumbUrl)} alt={s.name} loading="lazy" /> : <span aria-hidden="true">{s.tag}</span>}
        {img?.credit && <span className="img-credit">© {img.credit}</span>}
>>>>>>> Stashed changes
      </div>
      <div className="sp-body">
        <h3>{s.name}</h3>
        <em>{s.scientificName}</em>
        <ConsBadges s={s} />
        {s.recordStatus === 'GBIF' && <div className="row"><span className="badge st-grey" title={RECORD.GBIF.hint}>{RECORD.GBIF.label}</span></div>}
      </div>
    </Link>
  );
}

export const PageHead = ({ title, lead, children }) => (
  <header className="page-head">
    <div>
      <h1>{title}</h1>
      {lead && <p className="lead">{lead}</p>}
    </div>
    {children}
  </header>
);

/** Biểu đồ cột ngang đơn giản (SVG-free, đọc được bằng trình đọc màn hình). */
export function BarList({ rows, color = 'var(--blue)', unit = '' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="bl">{r.label}</span>
          <span className="bt"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color || color }} /></span>
          <b>{r.value.toLocaleString('vi-VN')}{unit}</b>
        </li>
      ))}
    </ul>
  );
}

/** Cột đứng theo năm/tháng, có thể xếp chồng theo nhóm. */
export function Columns({ cols, height = 160 }) {
  const max = Math.max(1, ...cols.map((c) => c.parts.reduce((a, p) => a + p.value, 0)));
  return (
    <div className="cols" style={{ '--h': `${height}px` }} role="img" aria-label={cols.map((c) => `${c.label}: ${c.parts.reduce((a, p) => a + p.value, 0)}`).join('; ')}>
      {cols.map((c) => {
        const total = c.parts.reduce((a, p) => a + p.value, 0);
        return (
          <div key={c.label} className="col" title={`${c.label}: ${total.toLocaleString('vi-VN')}`}>
            <div className="stack" style={{ height: `${(total / max) * 100}%` }}>
              {c.parts.map((p) => <i key={p.key} style={{ flex: p.value, background: p.color }} />)}
            </div>
            <span>{c.label}</span>
          </div>
        );
      })}
    </div>
  );
}
