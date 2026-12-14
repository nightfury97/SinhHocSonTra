import { Link } from 'react-router-dom';
import { GROUP, STATUS, RECORD } from './taxa.js';
import { mediaUrl } from './api.js';

export const Loading = () => <div className="state" role="status">Đang tải dữ liệu…</div>;
export const ErrorBox = ({ error }) => <div className="state err" role="alert">{error?.message || 'Có lỗi xảy ra.'}</div>;
export const Empty = ({ children }) => <div className="state">{children}</div>;

export function Async({ res, children }) {
  if (res.loading && res.data === undefined) return <Loading />;
  if (res.error) return <ErrorBox error={res.error} />;
  return children(res.data);
}

export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || STATUS.NE;
  return <span className={`badge ${s.cls}`}>{status === 'HERITAGE' ? '' : `${status} · `}{s.label}</span>;
};

export function SpeciesCard({ s }) {
  const img = s.primaryImage;
  const g = GROUP[s.group];
  return (
    <Link to={`/loai/${s.id}`} className="card sp-card">
      <div className="sp-img" style={{ '--c': g?.color }}>
        {img ? <img src={mediaUrl(img.thumbUrl)} alt={s.name} loading="lazy" /> : <span aria-hidden="true">{s.tag}</span>}
      </div>
      <div className="sp-body">
        <h3>{s.name}</h3>
        <em>{s.scientificName}</em>
        <div className="row">
          <StatusBadge status={s.status} />
          {s.redBook && <span className="badge st-orange" title="Sách Đỏ Việt Nam">SĐVN · {s.redBook}</span>}
          {s.recordStatus === 'GBIF' && <span className="badge st-grey" title={RECORD.GBIF.hint}>{RECORD.GBIF.label}</span>}
        </div>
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
