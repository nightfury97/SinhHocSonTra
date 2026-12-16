import { useState } from 'react';
import { mediaUrl } from '../api.js';
import { useApi } from '../useApi.js';
import { Async, Empty } from '../ui.jsx';
import { BASIS, COORD_SRC, EVENT_TYPE, MEASURE, fmtNum, fmtWhen } from '../taxa.js';
import { DocLinks, Snippet } from './Library.jsx';

const f1 = (n) => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const meas = (m) => `${MEASURE[m.type] || m.type}: ${m.valueNum != null ? f1(m.valueNum) : m.valueText}${m.unit ? ` ${m.unit}` : ''}`;

/** Ghi nhận của một loài trong CSDL Darwin Core: số đo thống kê + bảng bản ghi (nguồn, người ghi, độ chính xác toạ độ). */
export function SpeciesRecords({ speciesId }) {
  const res = useApi(`/dwc/species/${speciesId}/records`);
  const [all, setAll] = useState(false);
  return (
    <Async res={res} skeleton={<div className="state">Đang tải ghi nhận…</div>}>{(d) => {
      if (!d.total) return null;
      const items = all ? d.items : d.items.slice(0, 12);
      const stats = d.measurementStats.filter((s) => MEASURE[s.type] && s.n > 0);
      return (
        <section className="card pad records">
          <h2>Ghi nhận trong CSDL Darwin Core <small>({d.total})</small></h2>
          <p className="note">{d.withCoords > 0 ? `${d.withCoords} ghi nhận có toạ độ thực.` : 'Chưa có ghi nhận nào có toạ độ thực; các bản ghi chỉ biết là thuộc bán đảo Sơn Trà.'}</p>
          {stats.length > 0 && (
            <div className="table-wrap"><table>
              <caption>Thống kê số đo</caption>
              <thead><tr><th>Chỉ tiêu</th><th>Số mẫu</th><th>Trung bình</th><th>Nhỏ nhất</th><th>Lớn nhất</th></tr></thead>
              <tbody>{stats.map((s) => <tr key={s.type}><td>{MEASURE[s.type]}{s.unit ? ` (${s.unit})` : ''}</td><td>{fmtNum(s.n)}</td><td>{f1(s.avg)}</td><td>{f1(s.min)}</td><td>{f1(s.max)}</td></tr>)}</tbody>
            </table></div>
          )}
          <div className="table-wrap"><table>
            <thead><tr><th>Thời gian</th><th>Nơi ghi nhận</th><th>Nguồn</th><th>Người ghi</th><th>SL</th><th>Toạ độ</th><th /></tr></thead>
            <tbody>{items.map((o) => (
              <tr key={o.id}>
                <td>{fmtWhen(o)}</td>
                <td>{o.place}{o.habitat ? <small className="muted"> · {o.habitat}</small> : null}{o.measurements?.length > 0 && <small className="muted rec-m">{o.measurements.slice(0, 4).map(meas).join(' · ')}</small>}</td>
                <td>{o.dataset?.name?.split(' – ')[0] || '—'}<small className="muted"> {BASIS[o.basisOfRecord] || ''}</small></td>
                <td>{o.recordedBy || '—'}</td>
                <td>{o.count ?? '—'}</td>
                <td>{o.coordsWithheld ? <small className="muted">Không công bố</small> : o.lat != null ? <small>{COORD_SRC[o.coordSource] || o.coordSource}{o.coordUncertaintyM ? ` · ±${fmtNum(o.coordUncertaintyM)} m` : ''}</small> : <small className="muted">Chưa có</small>}</td>
                <td>{o.photo && <img className="rec-ph" src={mediaUrl(o.photo.thumbUrl)} alt="" loading="lazy" title={o.photo.credit ? `Ảnh: ${o.photo.credit}` : ''} />}</td>
              </tr>
            ))}</tbody>
          </table></div>
          {d.items.length > 12 && <p><button type="button" className="btn alt" onClick={() => setAll((v) => !v)}>{all ? 'Thu gọn' : `Xem thêm ${d.items.length - 12} ghi nhận`}</button>{d.total > d.shown && <small className="muted"> Hiển thị {d.shown}/{d.total} ghi nhận mới nhất.</small>}</p>}
        </section>
      );
    }}</Async>
  );
}

/** Trang Dữ liệu: nguồn dữ liệu, đợt khảo sát, tuyến, ô tiêu chuẩn, tài liệu tham khảo. */
export function SourcesSection() {
  const ov = useApi('/dwc/overview');
  const refs = useApi('/dwc/references');
  return (
    <>
      <Async res={ov}>{(d) => {
        const transects = d.events.filter((e) => e.type === 'Transect');
        const plots = d.events.filter((e) => e.type === 'Plot');
        const surveys = d.events.filter((e) => ['Survey', 'Project'].includes(e.type));
        return (
          <>
            <section className="card pad">
              <h2>Nguồn dữ liệu: CSDL Darwin Core Sơn Trà</h2>
              <p>Mọi loài, ghi nhận và ảnh trên phần mềm lấy từ CSDL Darwin Core Sơn Trà (chuẩn Darwin Core). Ảnh có tên tác giả; không dùng ảnh từ nguồn không xác định.</p>
              <ul className="tiles">
                <li><b>{fmtNum(d.totals.speciesInDwc)}</b><span>loài trong CSDL</span></li>
                <li><b>{fmtNum(d.datasets.reduce((a, x) => a + x.records, 0))}</b><span>bản ghi ghi nhận</span></li>
                <li><b>{fmtNum(d.totals.images)}</b><span>ảnh có tác giả</span></li>
                <li><b>{fmtNum(d.totals.measurements)}</b><span>số đo</span></li>
              </ul>
              <div className="table-wrap"><table>
                <thead><tr><th>Bộ dữ liệu</th><th>Đơn vị / tác giả</th><th>Bản ghi</th><th>Có toạ độ thực</th></tr></thead>
                <tbody>{d.datasets.map((x) => <tr key={x.id}><td>{x.name}<small className="muted block">{x.description}</small></td><td>{x.publisher || '—'}</td><td>{fmtNum(x.records)}</td><td>{fmtNum(x.mapped)}</td></tr>)}</tbody>
              </table></div>
              <p className="note">“Có toạ độ thực” gồm GPS thực địa, toạ độ chuyển hệ và GPS trong ảnh. Bản ghi chỉ biết thuộc bán đảo Sơn Trà không được vẽ lên bản đồ.</p>
            </section>
            <section className="card pad">
              <h2>Các đợt khảo sát</h2>
              <div className="table-wrap"><table>
                <thead><tr><th>Đợt</th><th>Thời gian</th><th>Phương pháp</th></tr></thead>
                <tbody>{surveys.map((e) => <tr key={e.id}><td>{EVENT_TYPE[e.type]}: {e.locality || e.code}</td><td>{e.dateLabel || '—'}</td><td>{e.protocol || '—'}</td></tr>)}</tbody>
              </table></div>
              {transects.length > 0 && (<>
                <h3>Tuyến điều tra Chà vá chân nâu ({transects.length} tuyến-đợt)</h3>
                <div className="table-wrap"><table>
                  <thead><tr><th>Tuyến</th><th>Năm</th><th>Chiều dài</th><th>Đàn ghi nhận</th></tr></thead>
                  <tbody>{transects.map((e) => <tr key={e.id}><td>{e.locality}</td><td>{e.dateLabel}</td><td>{e.length || '—'}</td><td>{fmtNum(e.records)}</td></tr>)}</tbody>
                </table></div></>)}
              {plots.length > 0 && (<>
                <h3>Ô tiêu chuẩn thực vật thân gỗ ({plots.length} ô)</h3>
                <div className="table-wrap"><table>
                  <thead><tr><th>Ô</th><th>Diện tích</th><th>Toạ độ</th><th>Số cây</th></tr></thead>
                  <tbody>{plots.map((e) => <tr key={e.id}><td>{e.locality}</td><td>{e.sampleSize ? `${fmtNum(e.sampleSize)} ${e.sampleUnit || ''}` : '—'}</td><td>{e.lat != null ? `${e.lat.toFixed(5)}, ${e.lng.toFixed(5)}` : <small className="muted">Chưa có</small>}</td><td>{fmtNum(e.records)}</td></tr>)}</tbody>
                </table></div></>)}
            </section>
          </>
        );
      }}</Async>
      <Async res={refs}>{(list) => (list.length > 0 ? (
        <section className="card pad">
          <h2>Tài liệu tham khảo ({list.length})</h2>
          <p className="note">{list.filter((r) => r.hasFile).length > 0 ? `${list.filter((r) => r.hasFile).length}/${list.length} tài liệu có thể tải về.` : 'Tệp tài liệu gốc đang được bổ sung.'}</p>
          <ul className="refs">{list.map((r) => (
            <li key={r.id}>{r.authors ? `${r.authors}. ` : ''}{r.year ? `(${r.year}). ` : ''}<b>{r.title}</b>{r.publisher ? `. ${r.publisher}` : ''}{r.hasFile && <> · <a className="dl" href={mediaUrl(`/api/dwc/references/${r.id}/file`)} download>Tải tài liệu</a></>}{r.link && /^https?:\/\//.test(r.link) ? <> · <a href={r.link} target="_blank" rel="noopener noreferrer">Liên kết</a></> : ''}</li>
          ))}</ul>
        </section>
      ) : <Empty>Chưa có tài liệu.</Empty>)}</Async>
    </>
  );
}

/** Tài liệu gốc có nhắc đến loài này (tìm tên khoa học trong toàn văn), kèm đoạn trích và link mở đúng trang. */
export function SpeciesDocuments({ speciesId }) {
  const res = useApi(`/dwc/species/${speciesId}/documents`);
  return (
    <Async res={res} skeleton={null}>{(docs) => {
      if (!docs?.length) return null;
      return (
        <section className="card pad">
          <h2>Tài liệu nhắc đến loài này <small>({docs.length})</small></h2>
          <p className="note">Tìm theo tên khoa học trong toàn văn tài liệu gốc.</p>
          <ul className="list-plain" style={{ listStyle: "none", padding: 0, margin: 0, display: 'grid', gap: 12 }}>
            {docs.map((e) => (
              <li key={e.doc.id}>
                <b>{e.doc.title}</b> <small>— trang {e.pages.slice(0, 12).join(', ')}{e.pages.length > 12 ? '…' : ''}</small>
                {e.hits.map((h) => <p key={h.page} className="note" style={{ margin: '4px 0 0' }}>Trang {h.page}: <Snippet text={h.snippet} hit={h.hit} /></p>)}
                <div style={{ marginTop: 4 }}><DocLinks doc={e.doc} page={e.pages[0]} /></div>
              </li>
            ))}
          </ul>
        </section>
      );
    }}</Async>
  );
}
