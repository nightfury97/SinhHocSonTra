import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiFile, mediaUrl } from '../api.js';
import { outboxDel, outboxList, outboxPut, readMine, shrinkImage, writeMine } from '../localStore.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { LoginForm } from './Login.jsx';
import { Async, PageHead } from '../ui.jsx';
import { BASIS, fmtDate } from '../taxa.js';
import SpeciesPicker from './SpeciesPicker.jsx';

const OBS = { PENDING: ['Chờ duyệt', 'st-amber'], APPROVED: ['Đã duyệt', 'st-green'], REJECTED: ['Bị từ chối', 'st-red'] };

const MAX_PHOTOS = 4;
let flushing = false;
const retryable = (e) => !e.status || e.status >= 500;

/** Gửi một ghi nhận trong hàng đợi: tạo ghi nhận (một lần), rồi tải từng ảnh; lưu lại tiến độ sau mỗi bước. */
async function sendItem(item) {
  if (!item.obsId) {
    const o = await api('/observations', { method: 'POST', body: item.body });
    item.obsId = o.id; await outboxPut(item);
  }
  while (item.photos.length) {
    try { await apiFile(`/observations/${item.obsId}/photos`, item.photos[0]); }
    catch (e) { if (retryable(e)) throw e; item.skipped = (item.skipped || 0) + 1; }
    item.photos = item.photos.slice(1); await outboxPut(item);
  }
  await outboxDel(item.key);
}

function ObsForm({ userId, onDone }) {
  const species = useApi('/species');
  const empty = { sp: {}, place: '', count: '', lat: '', lng: '', observedAt: new Date().toISOString().slice(0, 10), note: '' };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState([]);
  const fileRef = useRef(null);
  const [queued, setQueued] = useState(false);
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const locate = () => navigator.geolocation?.getCurrentPosition(
    (p) => setF((s) => ({ ...s, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })),
    () => setErr('Không lấy được vị trí. Hãy nhập tay hoặc cho phép truy cập vị trí.')
  );

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(''); setOk(false);
    if (!f.sp.speciesId && !f.sp.unlisted?.name?.trim()) { setBusy(false); setErr('Hãy chọn loài trong danh sách, hoặc chọn “Loài chưa có trong danh lục” và nhập tên.'); return; }
    const body = { place: f.place.trim(), observedAt: f.observedAt };
    if (f.sp.speciesId) body.speciesId = f.sp.speciesId; else body.unlisted = { name: f.sp.unlisted.name.trim(), group: f.sp.unlisted.group };
    if (f.count) body.count = Number(f.count);
    if (f.lat !== '' && f.lng !== '') { body.lat = Number(f.lat); body.lng = Number(f.lng); }
    if (f.note.trim()) body.note = f.note.trim();
    const item = { key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, userId, createdAt: Date.now(), body, photos: photos.map((p) => p.blob), label: { place: body.place, observedAt: body.observedAt } };
    try {
      await sendItem(item);
      setOk(true); setQueued(false); setF(empty); setPhotos([]); onDone();
    } catch (x) {
      if (retryable(x)) { await outboxPut(item); setQueued(true); setF(empty); setPhotos([]); onDone(); } // mất mạng: giữ trên máy, gửi lại sau
      else setErr(x.message);
    } finally { setBusy(false); }
  };

  const pick = async (e) => {
    const files = [...e.target.files].filter((x) => x.type.startsWith('image/')).slice(0, MAX_PHOTOS - photos.length);
    e.target.value = '';
    const add = await Promise.all(files.map(async (file) => { const blob = await shrinkImage(file); return { blob, url: URL.createObjectURL(blob) }; }));
    setPhotos((p) => [...p, ...add].slice(0, MAX_PHOTOS));
  };
  const dropPhoto = (i) => setPhotos((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

  return (
    <form className="card pad form" onSubmit={submit}>
      <h2>Gửi ghi nhận mới</h2>
      <Async res={species}>{(list) => <SpeciesPicker list={list} value={f.sp} onChange={(sp) => setF((x) => ({ ...x, sp }))} />}</Async>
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
      <div className="photo-pick">
        <span>Ảnh minh chứng <small className="muted">(tối đa {MAX_PHOTOS} ảnh, không bắt buộc)</small></span>
        {photos.length > 0 && <ul className="pp-list">{photos.map((p, i) => (
          <li key={p.url}><img src={p.url} alt={`Ảnh ${i + 1}`} /><button type="button" aria-label={`Bỏ ảnh ${i + 1}`} onClick={() => dropPhoto(i)}>×</button></li>
        ))}</ul>}
        {photos.length < MAX_PHOTOS && <><input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pick} /><button type="button" className="btn alt" onClick={() => fileRef.current?.click()}>Chọn / chụp ảnh</button></>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {queued && <p className="okmsg" role="status">Chưa kết nối được máy chủ. Ghi nhận đã được lưu trên máy và sẽ tự gửi khi có mạng (xem mục “Ghi nhận của tôi”).</p>}
      {ok && <p className="okmsg" role="status">Đã gửi. Ghi nhận sẽ hiển thị công khai sau khi cán bộ xác thực.</p>}
      <button className="btn" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi ghi nhận'}</button>
    </form>
  );
}

function Mine({ userId, version, onChanged }) {
  const res = useApi('/observations', { mine: 'true', pageSize: 20, v: version });
  const [queue, setQueue] = useState([]);
  const [sending, setSending] = useState(false);
  const cached = readMine(userId);
  const species = useApi('/species');
  const spName = (id) => species.data?.find((x) => x.id === id)?.name || 'Loài đã chọn';

  const refresh = useCallback(() => outboxList(userId).then(setQueue), [userId]);
  useEffect(() => { refresh(); }, [refresh, version]);
  useEffect(() => { if (res.data?.items) writeMine(userId, res.data.items); }, [res.data, userId]);

  const flush = useCallback(async () => {
    if (flushing) return; // tránh gửi trùng khi nhiều sự kiện (online, mở trang, bấm nút) cùng kích hoạt
    flushing = true; setSending(true);
    let sent = false;
    try {
      for (const it of await outboxList(userId)) {
        try { await sendItem(it); sent = true; } catch { break; }
      }
    } finally { flushing = false; }
    setSending(false); await refresh(); if (sent) onChanged();
  }, [userId, refresh, onChanged]);
  useEffect(() => { window.addEventListener('online', flush); return () => window.removeEventListener('online', flush); }, [flush]);
  useEffect(() => { if (queue.length && navigator.onLine !== false) flush(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const items = res.data?.items ?? (res.error ? cached?.items : null);
  return (
    <section className="card pad">
      <h2>Ghi nhận của tôi</h2>
      <p className="note">Lưu theo tài khoản trên máy chủ và có bản sao trên thiết bị này để xem lại khi mất mạng.</p>
      {queue.length > 0 && (
        <div className="notice">
          <b>{queue.length} ghi nhận chưa gửi</b> — đang lưu trên máy này.{' '}
          <button type="button" className="btn sm" disabled={sending} onClick={flush}>{sending ? 'Đang gửi…' : 'Gửi lại'}</button>
          <ul className="feed">{queue.map((q) => (
            <li key={q.key}><div><b>{q.body.unlisted ? `${q.body.unlisted.name} (chưa có trong danh lục)` : spName(q.body.speciesId)}</b><span>{q.body.place}{q.photos.length ? ` · ${q.photos.length} ảnh chờ tải` : ''}</span></div><time>{fmtDate(q.body.observedAt)}</time><span className="badge st-grey">Chưa gửi</span></li>
          ))}</ul>
        </div>
      )}
      {res.error && cached && <p className="note">Không kết nối được máy chủ — đang hiện bản đã lưu trên máy lúc {new Date(cached.at).toLocaleString('vi-VN')}.</p>}
      {res.loading && !items ? <p className="muted">Đang tải…</p> : !items || items.length === 0 ? (queue.length ? null : <p className="muted">Bạn chưa gửi ghi nhận nào.</p>) : (
        <ul className="feed">{items.map((o) => (
          <li key={o.id}>
            <div><b>{o.species?.name}</b><span>{o.place} · {BASIS[o.basisOfRecord]}</span>
              {o.photos?.length > 0 && <span className="mine-ph">{o.photos.map((p) => <img key={p.id} src={mediaUrl(p.thumbUrl)} alt="" loading="lazy" />)}</span>}
            </div>
            <time>{fmtDate(o.observedAt)}</time>
            <span className={`badge ${OBS[o.status]?.[1]}`}>{OBS[o.status]?.[0]}</span>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

export default function Contribute() {
  const { user, ready } = useAuth();
  const [version, setVersion] = useState(0);
  return (
    <>
      <PageHead title="Gửi ghi nhận" lead="Gặp một loài ở Sơn Trà? Chia sẻ để góp phần theo dõi đa dạng sinh học. Vui lòng không tiếp cận, quấy nhiễu hay thu bắt loài." />
      {!ready ? null : !user ? (
        <div className="g2">
          <section className="card pad">
            <h2>Cách gửi ghi nhận</h2>
            <ol className="steps">
              <li><b>Đăng nhập</b> bằng tài khoản do quản trị viên cấp (cán bộ, cộng tác viên).</li>
              <li><b>Điền thông tin</b>: loài, địa điểm, ngày quan sát, số cá thể; có thể lấy vị trí hiện tại từ điện thoại.</li>
              <li><b>Chờ xác thực</b>: cán bộ chuyên môn kiểm tra, ghi nhận hợp lệ mới hiện công khai. Vị trí loài nhạy cảm luôn được giữ kín.</li>
            </ol>
            <p className="note">Chưa có tài khoản? Liên hệ đơn vị quản lý để được cấp quyền cộng tác viên.</p>
          </section>
          <LoginForm />
        </div>
      ) : (
        <div className="g2">
          <ObsForm userId={user.id} onDone={() => setVersion((v) => v + 1)} />
          <Mine userId={user.id} version={version} onChanged={() => setVersion((v) => v + 1)} />
        </div>
      )}
    </>
  );
}
