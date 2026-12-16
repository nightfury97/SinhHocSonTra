import { Link } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { Async } from '../ui.jsx';

const KIND = { douc: 'Chà vá', bird: 'Chim', snork: 'Lặn ngắm san hô', sg: 'Cỏ biển' };

/** Phần Tham quan nằm trong Trang chủ (mục #tham-quan). */
export default function VisitSection() {
  const stops = useApi('/map/layers/diem-tham-quan');
  const routes = useApi('/map/layers/tuyen-tham-quan');
  const watch = useApi('/map/layers/khu-ngam-loai');
  const feat = useApi('/species', { profile: 'yes', featured: 'true' });
  return (
    <div className="visit" style={{ display: 'grid', gap: 18 }}>
      <header id="tham-quan" className="sec-intro">
        <p className="eyebrow">Tham quan</p>
        <h2>Tham quan Sơn Trà</h2>
        <p className="muted">Các điểm dừng, tuyến tham quan và nơi có thể ngắm loài. Vị trí các khu ngắm loài là minh hoạ, đang chờ Hạt Kiểm lâm xác nhận.</p>
      </header>
      <section className="card pad tourmap-cta">
        <div>
          <h3>Bản đồ tham quan Sơn Trà</h3>
          <p>Xem tuyến tham quan, điểm dừng chân và địa danh trên bản đồ; chuyển sang ảnh vệ tinh, đo khoảng cách.</p>
        </div>
        <Link className="btn" to="/ban-do-tham-quan">Mở bản đồ tham quan</Link>
      </section>
      <section>
        <div className="sec-head"><h3>Điểm tham quan</h3><Link to="/ban-do-tham-quan">Xem trên bản đồ →</Link></div>
        <Async res={stops}>{(fc) => (
          <div className="grid2">
            {[...fc.features].sort((a, b) => Number(a.properties.stt) - Number(b.properties.stt)).map((f) => (
              <article key={f.properties.stt} className="card pad">
                <p className="muted" style={{ margin: 0 }}>Điểm {f.properties.stt}</p>
                <h3>{f.properties.ten}</h3>
                <p style={{ margin: 0 }}>{f.properties.mo_ta}</p>
              </article>
            ))}
          </div>
        )}</Async>
      </section>
      <section>
        <h3>Tuyến tham quan</h3>
        <Async res={routes}>{(fc) => {
          const names = [...new Set(fc.features.map((f) => f.properties.ten))];
          return (
            <ul className="plain">
              {names.map((n) => {
                const segs = fc.features.filter((f) => f.properties.ten === n);
                return <li key={n}>{n}{segs.some((s) => s.properties.net === 'đứt') ? <span className="muted"> (có đoạn đi bộ hoặc chưa mở)</span> : ''}</li>;
              })}
            </ul>
          );
        }}</Async>
      </section>
      <section>
        <h3>Nơi ngắm loài</h3>
        <Async res={watch}>{(fc) => (
          <div className="grid2">
            {fc.features.map((f) => (
              <article key={f.properties.ma} className="card pad">
                <span className="badge st-green">{KIND[f.properties.loai] || 'Ngắm loài'}</span>
                <h3 style={{ marginTop: 6 }}>{f.properties.ten}</h3>
                <p style={{ margin: '0 0 6px' }}>{f.properties.mo_ta}</p>
                {f.properties.thoi_diem && <p className="note" style={{ margin: 0 }}>Thời điểm: {f.properties.thoi_diem}</p>}
              </article>
            ))}
          </div>
        )}</Async>
      </section>
      <Async res={feat}>{(list) => {
        const rows = list.filter((s) => s.visitNote);
        return rows.length ? (
          <section>
            <h3>Gặp loài ở đâu, ứng xử thế nào</h3>
            <ul className="feed">{rows.map((s) => <li key={s.id}><div><Link to={`/loai/${s.id}`}><b>{s.name}</b></Link><span>{s.visitNote}</span></div></li>)}</ul>
          </section>
        ) : null;
      }}</Async>
    </div>
  );
}
