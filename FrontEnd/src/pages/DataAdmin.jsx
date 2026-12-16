import { useMemo, useState } from 'react';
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
function ObsEdit({ o, onSave, onCancel }) {
  const [f, setF] = useState({ place: o.place || '', note: o.note || '', count: o.count ?? '', observedAt: (o.observedAt || '').slice(0, 10), lat: o.lat ?? '', lng: o.lng ?? '' });
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    onSave({ place: f.place.trim(), note: f.note.trim() || null, count: f.count === '' ? null : Number(f.count), observedAt: f.observedAt || undefined, lat: f.lat === '' ? null : Number(f.lat), lng: f.lng === '' ? null : Number(f.lng) });
  };
  return (
    <form className="form" onSubmit={submit} style={{ gridColumn: '1 / -1', padding: 12, background: 'var(--sky)', borderRadius: 10 }}>
      <div className="two"><label>Địa điểm<input required value={f.place} onChange={up('place')} /></label><label>Ngày<input type="date" value={f.observedAt} onChange={up('observedAt')} /></label></div>
      <div className="two"><label>Số cá thể<input type="number" min="1" value={f.count} onChange={up('count')} /></label><label>Ghi chú<input value={f.note} onChange={up('note')} /></label></div>
      <div className="two"><label>Vĩ độ<input type="number" step="any" value={f.lat} onChange={up('lat')} /></label><label>Kinh độ<input type="number" step="any" value={f.lng} onChange={up('lng')} /></label></div>
      <div className="act"><button className="btn sm">Lưu</button><button type="button" className="btn sm alt" onClick={onCancel}>Huỷ</button></div>
    </form>
  );
}

function ObsAdmin() {
  const [v, reload] = useReload();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [msg, run] = useRunner(reload);
  const res = useApi('/observations', { status, page, pageSize: 15, v });
  return (
    <section className="card pad">
      <h2>Quản lý ghi nhận</h2>
      <div className="row">{[['PENDING', 'Chờ duyệt'], ['APPROVED', 'Đã duyệt'], ['REJECTED', 'Từ chối']].map(([k, l]) => <button key={k} type="button" className={`chip${status === k ? ' on' : ''}`} onClick={() => { setStatus(k); setPage(1); }}>{l}</button>)}</div>
      <Msg msg={msg} />
      <Async res={res}>{({ items, total, pageSize }) => (
        <>
          <p className="note">{fmtNum(total)} ghi nhận.</p>
          {items.length === 0 ? <p className="muted">Không có ghi nhận.</p> : (
            <ul className="feed" style={{ gap: 12 }}>{items.map((o) => (
              <li key={o.id} style={{ flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <b>{o.species?.name}</b> <small><i>{o.species?.scientificName}</i></small>
                  <span>{o.place} · {fmtDate(o.observedAt)}{o.count ? ` · ${o.count} cá thể` : ''} · {BASIS[o.basisOfRecord]} · {o.observer?.name || o.dataset?.name || 'nhập từ bộ dữ liệu'}</span>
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
                {edit === o.id && <ObsEdit o={o} onCancel={() => setEdit(null)} onSave={async (body) => { if (await run(() => api(`/observations/${o.id}`, { method: 'PATCH', body }), 'Đã sửa ghi nhận.')) setEdit(null); }} />}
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
                <button type="button" className="btn sm danger" onClick={() => window.confirm(d.status === 'ARCHIVED' ? `Xoá HẲN bộ “${d.name}” và các ghi nhận của nó? Không hoàn tác được.` : `Chuyển bộ “${d.name}” sang lưu trữ?`) && run(() => api(`/datasets/${d.id}`, { method: 'DELETE' }), 'Đã xử lý.')}>{d.status === 'ARCHIVED' ? 'Xoá hẳn' : 'Lưu trữ'}</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}</Async>
    </section>
  );
}

export default function DataAdmin() {
  const [sub, setSub] = useState('species');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="row">{SUBS.map(([k, l]) => <button key={k} type="button" className={`chip${sub === k ? ' on' : ''}`} onClick={() => setSub(k)}>{l}</button>)}</div>
      {sub === 'species' && <SpeciesAdmin />}
      {sub === 'obs' && <ObsAdmin />}
      {sub === 'ds' && <DatasetAdmin />}
    </div>
  );
}
