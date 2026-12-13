import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { Async, Columns, StatusBadge } from '../ui.jsx';
import { mediaUrl } from '../api.js';
import { GROUP } from '../taxa.js';

export default function SpeciesDetail() {
  const { id } = useParams();
  const res = useApi(`/species/${id}`);
  const [idx, setIdx] = useState(0);

  return (
    <Async res={res}>{(s) => {
      const imgs = s.images || [];
      const cur = imgs[Math.min(idx, imgs.length - 1)];
      const tax = [['Lớp', s.taxonClass], ['Bộ', s.taxonOrder], ['Họ', s.family], ['Chi', s.genus]].filter((r) => r[1]);
      const threats = Array.isArray(s.threats) ? s.threats : [];
      return (
        <article className="detail">
          <p className="crumb"><Link to="/loai">Danh lục loài</Link> › {s.name}</p>
          <div className="d-top">
            <div className="gallery">
              <div className="g-main" style={{ '--c': GROUP[s.group]?.color }}>
                {cur ? <img src={mediaUrl(cur.url)} alt={cur.caption || s.name} /> : <span aria-hidden="true">{s.tag}</span>}
              </div>
              {cur && (cur.caption || cur.credit) && <p className="cap">{cur.caption} {cur.credit && <small>© {cur.credit}{cur.license ? ` · ${cur.license}` : ''}</small>}</p>}
              {imgs.length > 1 && (
                <div className="thumbs">
                  {imgs.map((im, i) => (
                    <button key={im.id} type="button" className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} aria-label={`Ảnh ${i + 1}`}>
                      <img src={mediaUrl(im.thumbUrl)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h1>{s.name}</h1>
              <p className="sci"><em>{s.scientificName}</em> {s.authorship}</p>
              <div className="row"><StatusBadge status={s.status} /> <span className="badge st-grey">{GROUP[s.group]?.label}</span></div>
              {s.populationLabel && <p className="pop">Quần thể: <b>{s.populationLabel}</b></p>}
              {tax.length > 0 && <dl className="tax">{tax.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
              <p><Link className="btn alt" to={`/ban-do?species=${s.id}`}>Xem nơi ghi nhận ({s._count?.observations ?? 0})</Link></p>
            </div>
          </div>
          {s.description && <section><h2>Mô tả</h2><p className="prose">{s.description}</p></section>}
          {s.habitat && <section><h2>Sinh cảnh</h2><p className="prose">{s.habitat}</p></section>}
          {threats.length > 0 && <section><h2>Đe doạ chính</h2><ul className="plain">{threats.map((t) => <li key={t}>{t}</li>)}</ul></section>}
          {s.populationRecords?.length > 0 && (
            <section className="card pad">
              <h2>Số lượng theo năm</h2>
              <Columns cols={s.populationRecords.map((r) => ({ label: String(r.year), parts: [{ key: 'v', value: r.value, color: 'var(--blue)' }] }))} />
            </section>
          )}
        </article>
      );
    }}</Async>
  );
}
