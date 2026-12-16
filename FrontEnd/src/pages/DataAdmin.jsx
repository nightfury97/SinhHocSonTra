import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, mediaUrl } from '../api.js';
import { useApi } from '../useApi.js';
import { Async } from '../ui.jsx';
import { BASIS, DATASET_STATUS, GROUP, GROUPS, STATUS, fmtDate, fmtNum } from '../taxa.js';

const useReload = () => { const [v, set] = useState(0); return [v, () => set((x) => x + 1)]; };
const OBS_STATUS = { PENDING: ['Chờ duyệt', 'st-amber'], APPROVED: ['Đã duyệt', 'st-green'], REJECTED: ['Từ chối', 'st-red'] };
const SUBS = [['species', 'Loài'], ['obs', 'Ghi nhận'], ['ds', 'Bộ dữ liệu']];

/** Gọi API, báo lỗi/thành công, rồi tải lại. */
function useRunner(reload) {
  const [msg, setMsg] = useState({ err: '', ok: '' });
  const run = async (fn, ok) => {
    setMsg({ err: '', ok: '' });
    try { await fn(); setMsg({ err: '', ok: ok || 'Đã lưu.' }); reload(); return true; }
    catch (e) { setMsg({ err: e.message || 'Không thực hiện được', ok: '' }); return false; }
  };
  return [msg, run];
}
const Msg = ({ msg }) => (<>{msg.err && <p className="err" role="alert">{msg.err}</p>}{msg.ok && <p className="okmsg" role="status">{msg.ok}</p>}</>);

// ───────────── Loài ─────────────
const EMPTY_SP = { name: '', scientificName: '', group: 'BIRD', status: 'NE', family: '', genus: '', description: '', habitat: '', published: true, protectionLevel: 3 };

function SpeciesForm({ init, onSave, onCancel, busy }) {
  const [f, setF] = useState({ ...EMPTY_SP, ...init });
  const up = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = (e) => {
    e.preventDefault();
    const body = { name: f.name.trim(), scientificName: f.scientificName.trim(), group: f.group, status: f.status, published: !!f.published, protectionLevel: Number(f.protectionLevel) };
    for (const k of ['family', 'genus', 'description', 'habitat']) body[k] = String(f[k] ?? '').trim() || null;
    onSave(body);
  };
  return (
    <form className="card pad form" onSubmit={submit} style={{ borderColor: 'var(--blue)' }}>
      <h3>{init?.id ? `Sửa loài: ${init.name}` : 'Thêm loài mới'}</h3>
      <div className="two">
        <label>Tên Việt<input required value={f.name} onChange={up('name')} /></label>
        <label>Tên khoa học<input required value={f.scientificName} onChange={up('scientificName')} /></label>
      </div>
      <div className="two">
        <label>Nhóm<select value={f.group} onChange={up('group')}>{GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select></label>
        <label>Mức bảo tồn (IUCN)<select value={f.status} onChange={up('status')}>{Object.entries(STATUS).filter(([k]) => k !== 'HERITAGE').map(([k, v]) => <option key={k} value={k}>{k} · {v.label}</option>)}</select></label>
      </div>
      <div className="two">
        <label>Họ<input value={f.family ?? ''} onChange={up('family')} /></label>
        <label>Chi<input value={f.genus ?? ''} onChange={up('genus')} /></label>
      </div>
      <label>Mô tả<textarea rows="3" value={f.description ?? ''} onChange={up('description')} /></label>
      <label>Nơi sống<input value={f.habitat ?? ''} onChange={up('habitat')} /></label>
      <div className="two">
        <label>Bảo vệ vị trí<select value={f.protectionLevel} onChange={up('protectionLevel')}><option value={3}>3 · Công khai</option><option value={2}>2 · Chỉ khu vực</option><option value={1}>1 · Giữ kín</option></select></label>
        <label className="check"><input type="checkbox" checked={!!f.published} onChange={up('published')} /> Hiển thị công khai</label>
      </div>
      <div className="act"><button className="btn" disabled={busy}>Lưu</button><button type="button" className="btn alt" onClick={onCancel}>Huỷ</button></div>
    </form>
  );
}

function SpeciesAdmin() {
  const [v, reload] = useReload();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // null | {} (mới) | loài
  const [msg, run] = useRunner(reload);
  const res = useApi('/species', { v });
  const rows = useMemo(() => {
    const k = q.trim().toLowerCase();
    const all = res.data || [];
    return (k ? all.filter((s) => `${s.name} ${s.scientificName}`.toLowerCase().includes(k)) : all).slice(0, 80);
  }, [res.data, q]);
  const save = async (body) => { if (await run(() => (edit.id ? api(`/species/${edit.id}`, { method: 'PUT', body }) : api('/species', { method: 'POST', body })), 'Đã lưu loài.')) setEdit(null); };
  return (
    <section className="card pad">
      <div className="sec-head"><h2>Quản lý loài</h2><button type="button" className="btn sm" onClick={() => setEdit({})}>+ Thêm loài</button></div>
      <Msg msg={msg} />
      {edit && <SpeciesForm key={edit.id || 'new'} init={edit} onSave={save} onCancel={() => setEdit(null)} />}
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc theo tên Việt hoặc tên khoa học" aria-label="Lọc loài" />
      <Async res={res}>{(all) => (
        <>
          <p className="note">{fmtNum(all.length)} loài{q ? ` · khớp ${rows.length}` : ''}{rows.length === 80 ? ' · hiện 80 dòng đầu, hãy lọc thêm' : ''}.</p>
          <div className="table-wrap"><table>
            <thead><tr><th>Tên Việt</th><th>Tên khoa học</th><th>Nhóm</th><th>Bảo tồn</th><th>Hiển thị</th><th></th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td><td><i>{s.scientificName}</i></td><td>{GROUP[s.group]?.label}</td><td>{s.status}</td>
                <td>{s.published ? 'Có' : <span className="badge st-grey">Ẩn</span>}</td>
                <td><div className="obs-act">
                  <button type="button" className="btn sm" onClick={() => { setEdit(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Sửa</button>
                  <button type="button" className="btn sm alt" onClick={() => run(() => api(`/species/${s.id}`, { method: 'PUT', body: { published: !s.published } }), s.published ? 'Đã ẩn loài.' : 'Đã hiện loài.')}>{s.published ? 'Ẩn' : 'Hiện'}</button>
                  <button type="button" className="btn sm danger" onClick={() => window.confirm(`Xoá hẳn loài “${s.name}” cùng ảnh và dữ liệu liên quan? Không hoàn tác được.`) && run(() => api(`/species/${s.id}`, { method: 'DELETE' }), 'Đã xoá loài.')}>Xoá</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        </>
      )}</Async>
    </section>
  );
}

// ───────────── Ghi nhận ─────────────
const COORD_SRC = ['GPS_field', 'EXIF_GPS', 'converted_UTM49N', 'converted_VN2000_assumed'];
const toNum = (v) => (v === '' || v == null ? null : Number(v));
const toStr = (v) => (v.trim() === '' ? null : v.trim());

/** Sửa chi tiết một bản ghi: loài, thời gian, địa điểm, toạ độ, người ghi, sinh cảnh, nguồn và ảnh. */
function ObsEdit({ o, onSave, onCancel, onPhotoRemoved }) {
  const species = useApi('/species');
  const init = {
    speciesId: o.speciesId, place: o.place || '', area: o.area || '', note: o.note || '', count: o.count ?? '',
    observedAt: (o.observedAt || '').slice(0, 10), dateLabel: o.dateLabel || '',
    lat: o.lat ?? '', lng: o.lng ?? '', coordSource: o.coordSource || '', coordUncertaintyM: o.coordUncertaintyM ?? '',
    basisOfRecord: o.basisOfRecord || 'HUMAN_OBSERVATION', recordedBy: o.recordedBy || '', identifiedBy: o.identifiedBy || '',
    preparations: o.preparations || '', habitat: o.habitat || '', sourceRef: o.sourceRef || '', sensitive: !!o.sensitive,
  };
  const [f, setF] = useState(init);
  const [sp, setSp] = useState(o.species ? `${o.species.name} (${o.species.scientificName})` : '');
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const list = species.data || [];
  const pick = (text) => {
    setSp(text);
    const hit = list.find((x) => `${x.name} (${x.scientificName})` === text);
    if (hit) setF((cur) => ({ ...cur, speciesId: hit.id }));
  };
  const payload = (f) => ({
      speciesId: f.speciesId, place: f.place.trim(), area: toStr(f.area), note: toStr(f.note), count: toNum(f.count),
      observedAt: f.observedAt || null, dateLabel: toStr(f.dateLabel), lat: toNum(f.lat), lng: toNum(f.lng),
      coordSource: toStr(f.coordSource), coordUncertaintyM: toNum(f.coordUncertaintyM), basisOfRecord: f.basisOfRecord,
      recordedBy: toStr(f.recordedBy), identifiedBy: toStr(f.identifiedBy), preparations: toStr(f.preparations),
      habitat: toStr(f.habitat), sourceRef: toStr(f.sourceRef), sensitive: f.sensitive,
  });
  const submit = (e) => {
    e.preventDefault();
    // Chỉ gửi trường đã đổi: tránh ghi đè bằng giá trị đã bị che (địa điểm/toạ độ/ghi chú của loài được bảo vệ).
    const now = payload(f); const base = payload(init);
    const body = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== base[k]));
    if (Object.keys(body).length === 0) return onCancel();
    onSave(body);
  };
  const hid = !!o.coordsWithheld;
  const rmPhoto = async (p) => { if (window.confirm('Xoá ảnh này khỏi bản ghi?')) { await api(`/observations/${o.id}/photos/${p.id}`, { method: 'DELETE' }); onPhotoRemoved(); } };
  return (
    <form className="form obs-edit" onSubmit={submit}>
      {hid && <p className="note">Loài thuộc diện bảo vệ vị trí: địa điểm, toạ độ và ghi chú đang bị che nên không sửa ở đây (cần quyền Kiểm lâm/xem toạ độ).</p>}
      <p className="rec-code">Đang sửa bản ghi <code>{o.externalId || o.id}</code></p>
      <h4>Loài và thời gian</h4>
      <label>Loài<input list={`sp-${o.id}`} value={sp} onChange={(e) => pick(e.target.value)} placeholder="Gõ tên loài rồi chọn trong gợi ý" required />
        <datalist id={`sp-${o.id}`}>{list.map((x) => <option key={x.id} value={`${x.name} (${x.scientificName})`} />)}</datalist></label>
      <div className="two"><label>Ngày ghi nhận<input type="date" value={f.observedAt} onChange={up('observedAt')} /></label><label>Nhãn thời gian gốc (vd 2012-03/2012-12)<input value={f.dateLabel} onChange={up('dateLabel')} /></label></div>
      <h4>Địa điểm và toạ độ</h4>
      <div className="two"><label>Địa điểm<input required disabled={hid} value={f.place} onChange={up('place')} /></label><label>Khu vực công bố<input value={f.area} onChange={up('area')} /></label></div>
      <div className="two"><label>Vĩ độ<input type="number" disabled={hid} step="any" value={f.lat} onChange={up('lat')} /></label><label>Kinh độ<input type="number" disabled={hid} step="any" value={f.lng} onChange={up('lng')} /></label></div>
      <div className="two"><label>Nguồn toạ độ<input list="coord-src" value={f.coordSource} onChange={up('coordSource')} /><datalist id="coord-src">{COORD_SRC.map((c) => <option key={c} value={c} />)}</datalist></label><label>Sai số toạ độ (m)<input type="number" min="0" value={f.coordUncertaintyM} onChange={up('coordUncertaintyM')} /></label></div>
      <h4>Ghi nhận</h4>
      <div className="two"><label>Số cá thể<input type="number" min="1" value={f.count} onChange={up('count')} /></label><label>Loại bản ghi<select value={f.basisOfRecord} onChange={up('basisOfRecord')}>{Object.entries(BASIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
      <div className="two"><label>Người ghi nhận<input value={f.recordedBy} onChange={up('recordedBy')} /></label><label>Người định danh<input value={f.identifiedBy} onChange={up('identifiedBy')} /></label></div>
      <div className="two"><label>Sinh cảnh<input value={f.habitat} onChange={up('habitat')} /></label><label>Mẫu vật<input value={f.preparations} onChange={up('preparations')} /></label></div>
      <label>Nguồn tham chiếu<input value={f.sourceRef} onChange={up('sourceRef')} /></label>
      <label>Ghi chú<textarea rows={3} disabled={hid} value={f.note} onChange={up('note')} /></label>
      <label className="chk"><input type="checkbox" checked={f.sensitive} onChange={(e) => setF({ ...f, sensitive: e.target.checked })} /> Ghi nhận nhạy cảm (loài cần bảo vệ vị trí)</label>
      {o.photos?.length > 0 && <div><h4>Ảnh ({o.photos.length})</h4><span className="mine-ph">{o.photos.map((p) => <span key={p.id} className="ph-rm"><img src={mediaUrl(p.thumbUrl)} alt="Ảnh ghi nhận" loading="lazy" /><button type="button" className="btn sm danger" onClick={() => rmPhoto(p)}>Xoá</button></span>)}</span></div>}
      {o.externalId && <p className="note">Mã gốc: {o.externalId}</p>}
      <div className="act"><button className="btn sm">Lưu thay đổi</button><button type="button" className="btn sm alt" onClick={onCancel}>Huỷ</button></div>
    </form>
  );
}

function ObsAdmin() {
  const [v, reload] = useReload();
  const [sp] = useSearchParams();
  const [status, setStatus] = useState(sp.get('q') ? '' : 'PENDING');
  const [q, setQ] = useState(sp.get('q') || '');
  const [qq, setQq] = useState(sp.get('q') || '');
  const [ds, setDs] = useState(sp.get('ds') || '');
  const dsList = useApi('/datasets');
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [msg, run] = useRunner(reload);
  const res = useApi('/observations', { status: status || undefined, q: qq || undefined, datasetId: ds || undefined, page, pageSize: 15, v });
  return (
    <section className="card pad">
      <h2>Quản lý ghi nhận</h2>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setQq(q.trim()); setPage(1); }}>
        <label className="lsearch" style={{ maxWidth: 360 }}><span className="sr">Tìm bản ghi</span><input type="search" placeholder="Tìm theo mã bản ghi, loài, địa điểm, người ghi…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label className="lsort"><span className="sr">Lọc theo bộ dữ liệu</span>
          <select value={ds} onChange={(e) => { setDs(e.target.value); setPage(1); }}>
            <option value="">Tất cả bộ dữ liệu</option>
            {(dsList.data || []).filter((d) => d.status !== 'ARCHIVED').map((d) => <option key={d.id} value={d.id}>{d.name} ({fmtNum(d._count.observations)})</option>)}
          </select>
        </label>
        <button className="btn sm">Tìm</button>
      </form>
      <div className="row">{[['', 'Tất cả'], ['PENDING', 'Chờ duyệt'], ['APPROVED', 'Đã duyệt'], ['REJECTED', 'Từ chối']].map(([k, l]) => <button key={k} type="button" className={`chip${status === k ? ' on' : ''}`} onClick={() => { setStatus(k); setPage(1); }}>{l}</button>)}</div>
      <Msg msg={msg} />
      <Async res={res}>{({ items, total, pageSize }) => (
        <>
          <p className="note">{fmtNum(total)} ghi nhận.</p>
          {items.length === 0 ? <p className="muted">Không có ghi nhận.</p> : (
            <ul className="feed" style={{ gap: 12 }}>{items.map((o) => (
              <li key={o.id} style={{ flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <b>{o.species?.name}</b> <small><i>{o.species?.scientificName}</i></small>
                  <span className="rec-code">Mã bản ghi: <code>{o.externalId || o.id}</code></span>
                  <span>{o.place} · {fmtDate(o.observedAt)}{o.count ? ` · ${o.count} cá thể` : ''} · {BASIS[o.basisOfRecord]} · {o.dataset?.name ? `${o.dataset.name}${o.observer?.name ? ` · ${o.observer.name}` : ''}` : (o.observer?.name || 'nhập từ bộ dữ liệu')}</span>
                  {o.note && <span>Ghi chú: {o.note}</span>}
                  {o.photos?.length > 0 && <span className="mine-ph">{o.photos.map((p) => <a key={p.id} href={mediaUrl(p.url)} target="_blank" rel="noopener noreferrer"><img src={mediaUrl(p.thumbUrl)} alt="Ảnh ghi nhận" loading="lazy" /></a>)}</span>}
                </div>
                <span className={`badge ${OBS_STATUS[o.status]?.[1]}`}>{OBS_STATUS[o.status]?.[0]}</span>
                <div className="obs-act">
                  {o.status !== 'APPROVED' && <button type="button" className="btn sm" onClick={() => run(() => api(`/observations/${o.id}/status`, { method: 'PATCH', body: { status: 'APPROVED' } }), 'Đã duyệt.')}>Duyệt</button>}
                  {o.status !== 'REJECTED' && <button type="button" className="btn sm alt" onClick={() => run(() => api(`/observations/${o.id}/status`, { method: 'PATCH', body: { status: 'REJECTED' } }), 'Đã từ chối.')}>Từ chối</button>}
                  <button type="button" className="btn sm alt" onClick={() => setEdit(edit === o.id ? null : o.id)}>Sửa</button>
                  <button type="button" className="btn sm danger" onClick={() => window.confirm('Xoá hẳn ghi nhận này (kèm ảnh)? Không hoàn tác được.') && run(() => api(`/observations/${o.id}`, { method: 'DELETE' }), 'Đã xoá.')}>Xoá</button>
                </div>
                {edit === o.id && <ObsEdit o={o} onCancel={() => setEdit(null)} onPhotoRemoved={reload} onSave={async (body) => { if (await run(() => api(`/observations/${o.id}`, { method: 'PATCH', body }), 'Đã sửa ghi nhận.')) setEdit(null); }} />}
              </li>
            ))}</ul>
          )}
          {total > pageSize && (
            <div className="act"><button type="button" className="btn sm alt" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Trước</button><span className="muted">Trang {page}/{Math.ceil(total / pageSize)}</span><button type="button" className="btn sm alt" disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Sau →</button></div>
          )}
        </>
      )}</Async>
    </section>
  );
}

// ───────────── Bộ dữ liệu ─────────────
function DatasetAdmin() {
  const [v, reload] = useReload();
  const [msg, run] = useRunner(reload);
  const res = useApi('/datasets', { v });
  return (
    <section className="card pad">
      <h2>Quản lý bộ dữ liệu</h2>
      <p className="note">Bộ đã công bố hoặc chờ duyệt khi xoá sẽ chuyển sang “Lưu trữ” (ẩn, khôi phục được); xoá lần nữa mới xoá hẳn cùng các ghi nhận của bộ đó. Nhập bộ dữ liệu mới ở trang Quản lý nghiệp vụ.</p>
      <Msg msg={msg} />
      <Async res={res}>{(list) => (
        <div className="table-wrap"><table>
          <thead><tr><th>Tên</th><th>Đơn vị</th><th>Trạng thái</th><th>Bản ghi</th><th></th></tr></thead>
          <tbody>{list.map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td><td>{d.publisher || '—'}</td>
              <td><span className={`badge ${DATASET_STATUS[d.status]?.[1] || 'st-grey'}`}>{DATASET_STATUS[d.status]?.[0] || d.status}</span></td>
              <td>{fmtNum(d._count.observations + d._count.surveys)}</td>
              <td><div className="obs-act">
                {d.status === 'ARCHIVED' && <button type="button" className="btn sm" onClick={() => run(() => api(`/datasets/${d.id}/restore`, { method: 'POST' }), 'Đã khôi phục.')}>Khôi phục</button>}
                {d.code !== 'WEB-CONTRIBUTION' && <button type="button" className="btn sm danger" onClick={() => window.confirm(d.status === 'ARCHIVED' ? `Xoá HẲN bộ “${d.name}” và các ghi nhận của nó? Không hoàn tác được.` : `Chuyển bộ “${d.name}” sang lưu trữ?`) && run(() => api(`/datasets/${d.id}`, { method: 'DELETE' }), 'Đã xử lý.')}>{d.status === 'ARCHIVED' ? 'Xoá hẳn' : 'Lưu trữ'}</button>}
              </div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}</Async>
    </section>
  );
}

export default function DataAdmin() {
  const [sp] = useSearchParams();
  const [sub, setSub] = useState(sp.get('q') ? 'obs' : 'species');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="row">{SUBS.map(([k, l]) => <button key={k} type="button" className={`chip${sub === k ? ' on' : ''}`} onClick={() => setSub(k)}>{l}</button>)}</div>
      {sub === 'species' && <SpeciesAdmin />}
      {sub === 'obs' && <ObsAdmin />}
      {sub === 'ds' && <DatasetAdmin />}
    </div>
  );
}
