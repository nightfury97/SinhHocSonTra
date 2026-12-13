import { useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Async, PageHead } from '../ui.jsx';
import { BASIS, fmtDate } from '../taxa.js';

const OBS = { PENDING: ['Chờ duyệt', 'st-amber'], APPROVED: ['Đã duyệt', 'st-green'], REJECTED: ['Bị từ chối', 'st-red'] };

function Login() {
  const { login } = useAuth();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await login(f.email, f.password); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <form className="card pad form narrow" onSubmit={submit}>
      <h2>Đăng nhập</h2>
      <p className="muted">Dành cho cán bộ, cộng tác viên đã được cấp tài khoản. Tài khoản do quản trị viên tạo.</p>
      <label>Email<input type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label>Mật khẩu<input type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form>
  );
}

function ObsForm({ onDone }) {
  const species = useApi('/species');
  const empty = { speciesId: '', place: '', count: '', lat: '', lng: '', observedAt: new Date().toISOString().slice(0, 10), note: '' };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const locate = () => navigator.geolocation?.getCurrentPosition(
    (p) => setF((s) => ({ ...s, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })),
    () => setErr('Không lấy được vị trí. Hãy nhập tay hoặc cho phép truy cập vị trí.')
  );

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(''); setOk(false);
    const body = { speciesId: f.speciesId, place: f.place.trim(), observedAt: f.observedAt };
    if (f.count) body.count = Number(f.count);
    if (f.lat !== '' && f.lng !== '') { body.lat = Number(f.lat); body.lng = Number(f.lng); }
    if (f.note.trim()) body.note = f.note.trim();
    try { await api('/observations', { method: 'POST', body }); setOk(true); setF(empty); onDone(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <form className="card pad form" onSubmit={submit}>
      <h2>Gửi ghi nhận mới</h2>
      <Async res={species}>{(list) => (
        <label>Loài
          <select required value={f.speciesId} onChange={up('speciesId')}>
            <option value="">— Chọn loài —</option>
            {list.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.scientificName})</option>)}
          </select>
        </label>
      )}</Async>
      <label>Địa điểm<input required value={f.place} onChange={up('place')} placeholder="VD: Đường Hải Đăng, gần Bãi Bụt" /></label>
      <div className="two">
        <label>Ngày quan sát<input type="date" required max={new Date().toISOString().slice(0, 10)} value={f.observedAt} onChange={up('observedAt')} /></label>
        <label>Số cá thể<input type="number" min="1" value={f.count} onChange={up('count')} /></label>
      </div>
      <div className="two">
        <label>Vĩ độ<input type="number" step="any" min="-90" max="90" value={f.lat} onChange={up('lat')} /></label>
        <label>Kinh độ<input type="number" step="any" min="-180" max="180" value={f.lng} onChange={up('lng')} /></label>
      </div>
      <button type="button" className="btn alt" onClick={locate}>Lấy vị trí hiện tại</button>
      <label>Ghi chú<textarea rows="3" value={f.note} onChange={up('note')} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      {ok && <p className="okmsg" role="status">Đã gửi. Ghi nhận sẽ hiển thị công khai sau khi cán bộ xác thực.</p>}
      <button className="btn" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi ghi nhận'}</button>
    </form>
  );
}

function Mine({ version }) {
  const res = useApi('/observations', { mine: 'true', pageSize: 20, v: version });
  return (
    <section className="card pad">
      <h2>Ghi nhận của tôi</h2>
      <Async res={res}>{({ items }) => items.length === 0 ? <p className="muted">Bạn chưa gửi ghi nhận nào.</p> : (
        <ul className="feed">{items.map((o) => (
          <li key={o.id}>
            <div><b>{o.species?.name}</b><span>{o.place} · {BASIS[o.basisOfRecord]}</span></div>
            <time>{fmtDate(o.observedAt)}</time>
            <span className={`badge ${OBS[o.status]?.[1]}`}>{OBS[o.status]?.[0]}</span>
          </li>
        ))}</ul>
      )}</Async>
    </section>
  );
}

export default function Contribute() {
  const { user, ready } = useAuth();
  const [version, setVersion] = useState(0);
  return (
    <>
      <PageHead title="Gửi ghi nhận" lead="Gặp một loài ở Sơn Trà? Chia sẻ để góp phần theo dõi đa dạng sinh học. Vui lòng không tiếp cận, quấy nhiễu hay thu bắt loài." />
      {!ready ? null : !user ? <Login /> : (
        <div className="g2">
          <ObsForm onDone={() => setVersion((v) => v + 1)} />
          <Mine version={version} />
        </div>
      )}
    </>
  );
}
