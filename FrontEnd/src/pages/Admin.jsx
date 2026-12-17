import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { HS_TABS } from './Manage.jsx';
import { api } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Async, Empty, Ico, PageHead } from '../ui.jsx';
import { POST_STATUS, USER_ROLE, fmtDate, fmtNum, isStaff } from '../taxa.js';
import { mediaUrl } from '../api.js';
import { Markdown } from '../markdown.jsx';
import PostEditor from './PostEditor.jsx';
import DataAdmin from './DataAdmin.jsx';

const ROLE_KEYS = Object.keys(USER_ROLE);
const useReload = () => { const [v, set] = useState(0); return [v, () => set((x) => x + 1)]; };
function useAct(reload) {
  const [err, setErr] = useState('');
  const run = async (fn) => { setErr(''); try { await fn(); reload(); } catch (x) { setErr(x.message); } };
  return [err, run];
}
const fmtUptime = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} ngày ${Math.floor((s % 86400) / 3600)} giờ` : s >= 3600 ? `${Math.floor(s / 3600)} giờ ${Math.floor((s % 3600) / 60)} phút` : `${Math.floor(s / 60)} phút`);

// ───────────── Tổng quan ─────────────
function Overview({ goNews }) {
  const res = useApi('/admin/overview');
  return (
    <Async res={res}>{(o) => {
      const todo = [
        ['Ghi nhận chờ duyệt', o.pending.observations],
        ['Phiếu sửa hồ sơ chờ duyệt', o.pending.proposals],
        ['Đề nghị xem toạ độ chờ duyệt', o.pending.coordGrants],
        ['Tin bài chờ duyệt', o.pending.posts],
      ];
      const waiting = todo.reduce((a, t) => a + t[1], 0);
      return (
        <>
          <div className="stats">
            <div><b>{fmtNum(o.users.total)}</b><span>tài khoản</span></div>
            <div><b>{fmtNum(o.species.published)}</b><span>loài đang hiển thị{o.species.hidden ? ` (${o.species.hidden} đang ẩn)` : ''}</span></div>
            <div><b>{fmtNum(o.observations.APPROVED ?? 0)}</b><span>ghi nhận đã duyệt</span></div>
            <div><b className={waiting ? 'warn' : ''}>{fmtNum(waiting)}</b><span>việc đang chờ xử lý</span></div>
          </div>
          <div className="g2">
            <section className="card pad">
              <h2>Việc cần xử lý</h2>
              <ul className="feed">
                {todo.map(([t, n]) => <li key={t}><div><b>{t}</b></div><span className={`badge ${n ? 'st-amber' : 'st-green'}`}>{n ? `${n} mục` : 'Không có'}</span></li>)}
              </ul>
              <div className="act">
                <button type="button" className="btn" onClick={goNews}>Xử lý tin bài</button>
                <Link className="btn alt" to="/quan-tri?tab=hs-data">Xử lý hồ sơ</Link>
              </div>
            </section>
            <section className="card pad">
              <h2>Tài khoản theo vai trò</h2>
              <ul className="feed">
                {ROLE_KEYS.map((r) => <li key={r}><div><b>{USER_ROLE[r]}</b></div><span>{o.users.byRole[r] ?? 0}</span></li>)}
              </ul>
            </section>
          </div>
          <section className="card pad">
            <h2>Nhật ký truy cập toạ độ gần đây</h2>
            {o.audit.length === 0 ? <p className="muted">Chưa có lượt nào.</p> : (
              <div className="table-wrap"><table>
                <thead><tr><th>Thời gian</th><th>Người dùng</th><th>Thao tác</th><th>Số điểm</th></tr></thead>
                <tbody>{o.audit.map((a) => <tr key={a.id}><td>{new Date(a.at).toLocaleString('vi-VN')}</td><td>{a.user || '—'}</td><td>{a.action}</td><td>{a.count}</td></tr>)}</tbody>
              </table></div>
            )}
          </section>
        </>
      );
    }}</Async>
  );
}

// ───────────── Tài khoản ─────────────
function NewUser({ onDone }) {
  const empty = { name: '', email: '', password: '', role: 'VIEWER', extraRoles: [] };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const toggle = (r) => setF((s) => ({ ...s, extraRoles: s.extraRoles.includes(r) ? s.extraRoles.filter((x) => x !== r) : [...s.extraRoles, r] }));
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setOk('');
    try { await api('/users', { method: 'POST', body: f }); setOk(`Đã tạo tài khoản ${f.email}.`); setF(empty); onDone(); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="card pad form" onSubmit={submit}>
      <h2>Tạo tài khoản mới</h2>
      <div className="two">
        <label>Họ tên<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      </div>
      <div className="two">
        <label>Mật khẩu ban đầu (từ 8 ký tự)<input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <label>Vai trò chính
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, extraRoles: f.extraRoles.filter((x) => x !== e.target.value) })}>
            {ROLE_KEYS.map((r) => <option key={r} value={r}>{USER_ROLE[r]}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="roleset"><legend>Vai trò bổ sung (người dùng tự chọn khi đăng nhập)</legend>
        {ROLE_KEYS.filter((r) => r !== f.role).map((r) => <label key={r} className="chk"><input type="checkbox" checked={f.extraRoles.includes(r)} onChange={() => toggle(r)} /> {USER_ROLE[r]}</label>)}
      </fieldset>
      {err && <p className="err" role="alert">{err}</p>}
      {ok && <p className="okmsg" role="status">{ok}</p>}
      <div><button className="btn">Tạo tài khoản</button></div>
    </form>
  );
}

/** Hộp thoại sửa tài khoản: tên, email, vai trò chính, vai trò bổ sung, mật khẩu mới (tuỳ chọn). */
function UserModal({ u, me, onClose, onDone }) {
  const ref = useRef(null);
  const [f, setF] = useState({ name: u.name, email: u.email, role: u.role, extra: u.roles.filter((r) => r !== u.role), password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const toggle = (r) => setF((c) => ({ ...c, extra: c.extra.includes(r) ? c.extra.filter((x) => x !== r) : [...c.extra, r] }));
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password && f.password.length < 8) return setErr('Mật khẩu mới phải từ 8 ký tự.');
    setBusy(true);
    try {
      if (f.name.trim() !== u.name || f.email.trim() !== u.email) await api(`/users/${u.id}`, { method: 'PATCH', body: { name: f.name.trim(), email: f.email.trim() } });
      const extra = f.extra.filter((r) => r !== f.role);
      if (f.role !== u.role || [...extra].sort().join() !== u.roles.filter((r) => r !== u.role).sort().join()) await api(`/users/${u.id}/role`, { method: 'PATCH', body: { role: f.role, extraRoles: extra } });
      if (f.password) await api(`/users/${u.id}/password`, { method: 'POST', body: { password: f.password } });
      onDone();
    } catch (x) { setErr(x.message || 'Không lưu được'); setBusy(false); }
  };
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <form className="form" onSubmit={submit}>
        <h3>Sửa tài khoản{u.id === me && <span className="badge st-green" style={{ marginLeft: 8 }}>Bạn</span>}</h3>
        <label>Họ tên<input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Email<input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Vai trò chính<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, extra: f.extra.filter((x) => x !== e.target.value) })}>{ROLE_KEYS.map((r) => <option key={r} value={r}>{USER_ROLE[r]}</option>)}</select></label>
        <fieldset className="modal-roles"><legend>Vai trò bổ sung</legend>{ROLE_KEYS.filter((r) => r !== f.role).map((r) => <label key={r} className="chk"><input type="checkbox" checked={f.extra.includes(r)} onChange={() => toggle(r)} /> {USER_ROLE[r]}</label>)}</fieldset>
        <label>Mật khẩu mới (bỏ trống nếu không đổi)<input type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="act"><button className="btn" disabled={busy}>Lưu</button><button type="button" className="btn alt" onClick={onClose}>Huỷ</button></div>
      </form>
    </dialog>
  );
}

function UserRow({ u, me, onEdit }) {
  return (
    <tr>
      <td><b>{u.name}</b>{u.id === me && <span className="badge st-green" style={{ marginLeft: 6 }}>Bạn</span>}<br /><small className="muted">{u.email}</small></td>
      <td>{USER_ROLE[u.role]}</td>
      <td>{u.roles.filter((r) => r !== u.role).map((r) => USER_ROLE[r]).join(', ') || '—'}</td>
      <td>{fmtDate(u.createdAt)}</td>
      <td><div className="act"><button type="button" className="btn sm" onClick={() => onEdit(u)}>Sửa</button></div></td>
    </tr>
  );
}

function Users({ me }) {
  const [v, reload] = useReload();
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const res = useApi('/users', { v });
  const [editing, setEditing] = useState(null);
  return (
    <>
      <NewUser onDone={reload} />
      {editing && <UserModal u={editing} me={me} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
      <section className="card pad">
        <div className="sec-head"><h2>Danh sách tài khoản</h2>
          <label className="lsearch" style={{ maxWidth: 280 }}><span className="sr">Tìm tài khoản</span><input type="search" placeholder="Tìm theo tên hoặc email" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <Async res={res}>{(list) => {
          const k = q.trim().toLowerCase();
          const rows = list.filter((u) => !k || `${u.name} ${u.email}`.toLowerCase().includes(k));
          return (
            <div className="table-wrap"><table>
              <thead><tr><th>Tài khoản</th><th>Vai trò chính</th><th>Vai trò bổ sung</th><th>Ngày tạo</th><th></th></tr></thead>
              <tbody>{rows.map((u) => <UserRow key={u.id} u={u} me={me} onEdit={setEditing} />)}</tbody>
            </table></div>
          );
        }}</Async>
        <p className="note">Thu hồi vai trò chỉ có hiệu lực đầy đủ khi phiên đăng nhập hiện tại của người đó hết hạn (tối đa 7 ngày).</p>
      </section>
    </>
  );
}

// ───────────── Tin tức ─────────────
const STATUS_ORDER = ['PENDING_EXPERT', 'PENDING_PUBLISH', 'DRAFT', 'RETURNED', 'PUBLISHED', 'TAKEN_DOWN'];

function PostRow({ p, me, open, onToggle, onEdit, run }) {
  const own = p.authorId === me;
  const note = (msg) => window.prompt(msg)?.trim() || null;
  const review = async (approve) => {
    const n = approve ? undefined : note('Góp ý trả lại cho tác giả (bắt buộc):');
    if (!approve && !n) return;
    await run(() => api(`/posts/${p.id}/review`, { method: 'POST', body: { approve, note: n } }));
  };
  const waiting = ['PENDING_EXPERT', 'PENDING_PUBLISH'].includes(p.status);
  return (
    <li className="prow">
      <div className="prow-main">
        {p.cover ? <img className="prow-th" src={mediaUrl(p.cover)} alt="" loading="lazy" /> : <span className="prow-th ph" aria-hidden="true">Aa</span>}
        <div className="prow-tx">
          <b>{p.title}</b>
          <span>{p.author?.name}{own ? ' (bạn)' : ''} · cập nhật {fmtDate(p.updatedAt)}{p.publishedAt ? ` · đăng ${fmtDate(p.publishedAt)}` : ''}{p.scientific ? ' · nội dung khoa học' : ''}</span>
          {p.reviewNote && <span className="prow-note">Góp ý/lý do: {p.reviewNote}</span>}
        </div>
        <span className={`badge ${POST_STATUS[p.status]?.[1]}`}>{POST_STATUS[p.status]?.[0] ?? p.status}</span>
      </div>
      <div className="act">
        <button type="button" className="btn sm alt" onClick={onToggle}>{open ? 'Ẩn nội dung' : 'Xem nội dung'}</button>
        {waiting && !own && <>
          <button type="button" className="btn sm" onClick={() => review(true)}>{p.status === 'PENDING_EXPERT' ? 'Duyệt chuyên môn' : 'Duyệt đăng'}</button>
          <button type="button" className="btn sm alt" onClick={() => review(false)}>Trả lại</button>
        </>}
        {waiting && own && <span className="muted sm-note">Bài của bạn — cần người khác duyệt</span>}
        {p.status === 'PUBLISHED' && <Link className="btn sm alt" to={`/tin-tuc/${p.slug}`}>Xem trên web</Link>}
        {p.status === 'PUBLISHED' && <button type="button" className="btn sm alt" onClick={() => { const n = note('Lý do gỡ bài (từ 5 ký tự):'); n && run(() => api(`/posts/${p.id}/takedown`, { method: 'POST', body: { note: n } })); }}>Gỡ bài</button>}
        {p.status === 'TAKEN_DOWN' && <button type="button" className="btn sm" onClick={() => window.confirm('Đăng lại bài này?') && run(() => api(`/posts/${p.id}/republish`, { method: 'POST' }))}>Đăng lại</button>}
        {['DRAFT', 'RETURNED'].includes(p.status) && own && <button type="button" className="btn sm" onClick={() => window.confirm('Đăng bài này? Bài sẽ hiển thị ngay trên trang Tin tức.') && run(() => api(`/posts/${p.id}/submit`, { method: 'POST' }))}>Đăng bài</button>}
        <button type="button" className="btn sm alt" onClick={onEdit}>{own || ['DRAFT', 'RETURNED'].includes(p.status) ? 'Sửa' : 'Sửa nội dung'}</button>
        <button type="button" className="btn sm danger" onClick={() => window.confirm(`Xoá hẳn bài “${p.title}”? Không hoàn tác được.`) && run(() => api(`/posts/${p.id}`, { method: 'DELETE' }))}>Xoá</button>
      </div>
      {open && <div className="prow-prev"><Markdown text={p.body} /></div>}
    </li>
  );
}

function News({ user }) {
  const [v, reload] = useReload();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // null | 'new' | post
  const [openId, setOpenId] = useState(null);
  const [msg, setMsg] = useState({ err: '', ok: '' });
  const counts = useApi('/posts/manage/counts', { v });
  const res = useApi('/posts/manage', { scope: 'all', status, q: q.trim(), v });
  const run = async (fn) => { setMsg({ err: '', ok: '' }); try { await fn(); reload(); } catch (x) { setMsg({ err: x.message, ok: '' }); } };
  const total = Object.values(counts.data || {}).reduce((a, b) => a + b, 0);

  if (edit) {
    return <PostEditor post={edit === 'new' ? null : edit} user={user} onDone={(ok) => { setEdit(null); setMsg({ err: '', ok: ok || '' }); reload(); }} />;
  }
  return (
    <>
      <div className="sec-head">
        <h2>Tin tức</h2>
        <button type="button" className="btn" onClick={() => setEdit('new')}><Ico n="plus" size={16} /> Soạn bài mới</button>
      </div>
      <div className="gtabs" role="group" aria-label="Lọc theo trạng thái">
        <button type="button" aria-pressed={!status} onClick={() => setStatus('')}>Tất cả <small>{total}</small></button>
        {STATUS_ORDER.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(status === s ? '' : s)}>{POST_STATUS[s][0]} <small>{counts.data?.[s] ?? 0}</small></button>
        ))}
      </div>
      <label className="lsearch" style={{ maxWidth: 360 }}><span className="sr">Tìm bài</span><input type="search" placeholder="Tìm theo tiêu đề hoặc tác giả" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {msg.err && <p className="err" role="alert">{msg.err}</p>}
      {msg.ok && <p className="okmsg" role="status">{msg.ok}</p>}
      <Async res={res}>{(list) => list.length === 0 ? <p className="state">Không có bài nào{status || q ? ' khớp bộ lọc' : ''}.</p> : (
        <ul className="plist card">
          {list.map((p) => <PostRow key={p.id} p={p} me={user.id} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} onEdit={() => setEdit(p)} run={run} />)}
        </ul>
      )}</Async>
      <p className="note">Quy trình: Nháp → Đã đăng (hiển thị ngay, không qua duyệt). Quản trị có thể gỡ bài khi cần. Bài đã đăng sửa được nội dung mà không đổi trạng thái.</p>
    </>
  );
}

// ───────────── Hệ thống ─────────────
function System() {
  const [v, reload] = useReload();
  const res = useApi('/admin/overview', { v });
  const [msg, setMsg] = useState('');
  const clear = async () => {
    setMsg('');
    try { await api('/admin/cache/clear', { method: 'POST' }); setMsg('Đã xoá bộ nhớ đệm máy chủ.'); reload(); } catch (x) { setMsg(x.message); }
  };
  return (
    <Async res={res}>{({ system: s }) => {
      const total = s.cache.hit + s.cache.miss + s.cache.shared;
      return (
        <div className="g2">
          <section className="card pad">
            <h2>Máy chủ</h2>
            <dl className="kv">
              <dt>Node.js</dt><dd>{s.node}</dd>
              <dt>Thời gian chạy</dt><dd>{fmtUptime(s.uptimeSec)}</dd>
              <dt>Bộ nhớ</dt><dd>{s.memoryMb} MB</dd>
              <dt>Lưu trữ ảnh</dt><dd>{s.storage}</dd>
            </dl>
          </section>
          <section className="card pad">
            <h2>Bộ nhớ đệm phản hồi</h2>
            <dl className="kv">
              <dt>Trúng đệm</dt><dd>{fmtNum(s.cache.hit)}{total ? ` (${Math.round((s.cache.hit / total) * 100)}%)` : ''}</dd>
              <dt>Dùng chung truy vấn</dt><dd>{fmtNum(s.cache.shared)}</dd>
              <dt>Trượt đệm</dt><dd>{fmtNum(s.cache.miss)}</dd>
            </dl>
            <p className="note">Số đếm tính từ lần máy chủ khởi động. Mọi thao tác ghi đã tự xoá đệm; chỉ cần xoá tay khi sửa dữ liệu trực tiếp trong CSDL.</p>
            <div className="act"><button type="button" className="btn alt" onClick={clear}>Xoá bộ nhớ đệm</button><button type="button" className="btn alt" onClick={reload}>Làm mới số liệu</button></div>
            {msg && <p className="okmsg" role="status">{msg}</p>}
          </section>
        </div>
      );
    }}</Async>
  );
}

const QA_LABEL = {
  eventDate_rebuilt_from_year_month_day: 'Ngày dựng lại từ năm/tháng/ngày', vernacular_not_resolved: 'Tên Việt chưa tra được tên khoa học', filename_fuzzy_match: 'Ảnh khớp tên file gần đúng',
  media_unidentified: 'Ảnh chưa định danh', image_from_excel_embedded: 'Ảnh nhúng trong Excel (độ phân giải thấp)', person_name_normalised: 'Tên người đã chuẩn hoá', duplicate_plot_tree_number: 'Trùng số thứ tự cây trong ô',
  name_from_vernacular_lookup: 'Tên khoa học tra từ tên Việt', duplicate_of_existing_record: 'Trùng bản ghi đã có', media_not_found: 'Không tìm thấy file ảnh', coordinate_invalid_generalised: 'Toạ độ sai, dùng toạ độ đại diện',
  exif_gps_outside_SonTra: 'GPS trong ảnh nằm ngoài Sơn Trà', record_from_filename_only: 'Bản ghi chỉ dựa vào tên file', elevation_suspicious: 'Độ cao bất thường', plot_coordinate_invalid: 'Toạ độ ô không hợp lệ',
  vernacular_match_not_exact: 'Tên Việt khớp không chính xác', internet_image_not_used_as_evidence: 'Ảnh Internet không dùng làm bằng chứng',
};

/** Các vấn đề dữ liệu do CSDL Darwin Core ghi nhận, để chủ dữ liệu soát lại. */
function Quality() {
  const [flag, setFlag] = useState('');
  const [status, setStatus] = useState('open');
  const [v, reload] = useReload();
  const [err, run] = useAct(reload);
  const res = useApi('/admin/qa', { flag, status, v });
  const resolve = (body, n, what) => window.confirm(`Xử lý theo đề xuất ${n} cờ (${what})? Cờ sẽ chuyển sang "Đã xử lý", dữ liệu gốc không bị sửa.`) && run(() => api('/admin/qa/resolve', { method: 'POST', body }));
  return (
    <Async res={res}>{(d) => {
      const total = d.byFlag.reduce((a, f) => a + f.count, 0);
      const cur = d.byFlag.find((f) => f.flag === flag);
      return (
        <section className="card pad">
          <h2>Chất lượng dữ liệu (CSDL Darwin Core)</h2>
          <p className="note">Các cờ do người lập CSDL ghi nhận. Mỗi loại có đề xuất xử lý; bấm "Xử lý theo đề xuất" để ghi nhận đã xử lý. Việc này không sửa dữ liệu gốc; muốn sửa thật thì sửa ở file gốc rồi nạp lại.</p>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="qa-layout">
            <aside className="qa-side" aria-label="Lọc theo loại cờ">
              <div className="seg">
                <button type="button" className={status === 'open' ? 'on' : ''} onClick={() => { setStatus('open'); setFlag(''); }}>Chưa xử lý ({fmtNum(d.openCount)})</button>
                <button type="button" className={status === 'done' ? 'on' : ''} onClick={() => { setStatus('done'); setFlag(''); }}>Đã xử lý ({fmtNum(d.doneCount)})</button>
              </div>
              <ul className="qa-flags">
                <li><button type="button" className={flag === '' ? 'on' : ''} onClick={() => setFlag('')}><span>Tất cả</span><b>{fmtNum(total)}</b></button></li>
                {d.byFlag.map((f) => <li key={f.flag}><button type="button" className={flag === f.flag ? 'on' : ''} onClick={() => setFlag(f.flag)}><span>{QA_LABEL[f.flag] || f.flag}</span><b>{fmtNum(f.count)}</b></button></li>)}
              </ul>
            </aside>
            <div className="qa-main">
              {status === 'open' && cur && (
                <div className="qa-advice">
                  <div><b>Đề xuất:</b> {cur.action}</div>
                  <button type="button" className="btn sm" onClick={() => resolve({ flag: cur.flag }, cur.count, QA_LABEL[cur.flag] || cur.flag)}>Xử lý cả nhóm ({fmtNum(cur.count)})</button>
                </div>
              )}
              {d.items.length === 0 ? <Empty>{status === 'open' ? 'Không còn cờ nào cần xử lý.' : 'Chưa có cờ nào được xử lý.'}</Empty> : (
                <ul className="qa-list">
                  {d.items.map((q) => (
                    <li key={q.id}>
                      <div className="qa-top"><b>{QA_LABEL[q.flag] || q.flag}</b><small>{q.tableName} · {q.recordCode}</small></div>
                      <p>{q.detail}</p>
                      <div className="qa-bot">
                        <span className="muted">{status === 'done' ? `Đã xử lý: ${q.resolution || ''}` : `Đề xuất: ${q.action}`}</span>
                        {q.tableName === 'occurrence' && <Link className="btn sm alt" to={`/quan-tri?tab=data&q=${encodeURIComponent(q.recordCode)}`}>Mở bản ghi</Link>}
                        {status === 'open'
                          ? <button type="button" className="btn sm" onClick={() => run(() => api('/admin/qa/resolve', { method: 'POST', body: { ids: [q.id] } }))}>Xử lý theo đề xuất</button>
                          : <button type="button" className="btn sm alt" onClick={() => run(() => api('/admin/qa/reopen', { method: 'POST', body: { ids: [q.id] } }))}>Mở lại</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {d.items.length >= 300 && <p className="note">Chỉ hiển thị 300 dòng đầu; lọc theo loại để xem các dòng còn lại.</p>}
            </div>
          </div>
        </section>
      );
    }}</Async>
  );
}

const KIND_LABEL = { flower: 'Ra hoa', fruit: 'Ra quả', best: 'Thời điểm dễ gặp' };

/** Gợi ý mùa vụ do máy trích từ tài liệu; chuyên gia duyệt thì mới vào lịch mùa vụ của loài. */
function Phenology() {
  const [status, setStatus] = useState('PENDING');
  const [v, reload] = useReload();
  const res = useApi('/admin/phenology', { status, v });
  const [err, setErr] = useState('');
  const decide = async (id, approve) => {
    setErr('');
    try { await api(`/admin/phenology/${id}/decide`, { method: 'POST', body: { approve } }); reload(); }
    catch (e) { setErr(e.message || 'Không thực hiện được'); }
  };
  return (
    <Async res={res}>{(d) => (
      <section className="card pad">
        <h2>Mùa vụ gợi ý từ tài liệu</h2>
        <p className="note">Máy chỉ gợi ý từ câu có nêu tháng ra hoa/ra quả. Hãy đối chiếu câu trích rồi mới duyệt; chỉ các gợi ý được duyệt mới vào lịch mùa vụ của loài.</p>
        <div className="row">
          {[['PENDING', 'Chờ duyệt'], ['APPROVED', 'Đã duyệt'], ['REJECTED', 'Đã loại']].map(([k, l]) => <button key={k} type="button" className={`chip${status === k ? ' on' : ''}`} onClick={() => setStatus(k)}>{l} ({d.counts[k] || 0})</button>)}
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        {d.items.length === 0 ? <p className="note">Không có gợi ý.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Loài</th><th>Loại</th><th>Tháng</th><th>Câu trích</th><th></th></tr></thead>
            <tbody>{d.items.map((x) => (
              <tr key={x.id}>
                <td><i>{x.species.scientificName}</i><br /><small>{x.species.name}</small></td>
                <td>{KIND_LABEL[x.kind] || x.kind}</td>
                <td>{x.months}</td>
                <td><small>{x.quote}<br />— {x.reference.title}, tr. {x.page}</small></td>
                <td style={{ whiteSpace: 'nowrap' }}>{status === 'PENDING' && <><button type="button" className="btn" onClick={() => decide(x.id, true)}>Duyệt</button> <button type="button" className="btn ghost" onClick={() => decide(x.id, false)}>Loại</button></>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    )}</Async>
  );
}

// Nhóm theo mục đích: giám sát hệ thống · nội dung và dữ liệu · tài khoản.
const TAB_GROUPS = [
  ['Xử lý hồ sơ', HS_TABS.map(([k, l]) => [k, l])],
  ['Giám sát', [['over', 'Tổng quan'], ['qa', 'Chất lượng dữ liệu'], ['sys', 'Hệ thống']]],
  ['Nội dung và dữ liệu', [['news', 'Tin tức'], ['data', 'Danh mục dữ liệu'], ['phen', 'Mùa vụ gợi ý']]],
  ['Người dùng', [['users', 'Tài khoản']]],
];

export default function Admin() {
  const { user, ready } = useAuth();
  const [sp, setSp] = useSearchParams();
  if (!ready) return null;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  const admin = user.role === 'ADMIN';
  if (!isStaff(user)) return <Navigate to="/" replace />;
  // Cán bộ không phải quản trị chỉ thấy nhóm "Xử lý hồ sơ".
  const groups = admin ? TAB_GROUPS : TAB_GROUPS.filter(([g]) => g === 'Xử lý hồ sơ');
  const first = groups[0][1][0][0];
  const defTab = admin ? 'over' : first;
  const tab = groups.some(([, t]) => t.some(([k]) => k === sp.get('tab'))) ? sp.get('tab') : defTab;
  const setTab = (k) => setSp(k === defTab ? {} : { tab: k }, { replace: true });
  const Hs = HS_TABS.find((t) => t[0] === tab)?.[2];
  return (
    <>
      <PageHead title={admin ? 'Quản trị hệ thống' : 'Xử lý hồ sơ'} lead={admin ? `Xin chào ${user.name}. Xử lý hồ sơ chuyên môn, giám sát và cấu hình toàn hệ thống: tài khoản, danh mục dữ liệu, chất lượng dữ liệu.` : `Xin chào ${user.name} · ${USER_ROLE[user.role]}. Nhập bộ dữ liệu, xử lý phiếu sửa hồ sơ loài, phân quyền toạ độ.`} />
      <div className="admin-layout">
        <nav className="admin-menu" aria-label="Chức năng quản trị">
          {groups.map(([g, tabs]) => (
            <div key={g} className="am-group">{admin && <small>{g}</small>}
              <ul>{tabs.map(([k, label]) => <li key={k}><button type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{label}</button></li>)}</ul>
            </div>
          ))}
        </nav>
        <div className="admin-main" style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
          {Hs && <Hs user={user} />}
          {admin && tab === 'over' && <Overview goNews={() => setTab('news')} />}
          {admin && tab === 'news' && <News user={user} />}
          {admin && tab === 'users' && <Users me={user.id} />}
          {admin && tab === 'data' && <DataAdmin />}
          {admin && tab === 'qa' && <Quality />}
          {admin && tab === 'phen' && <Phenology />}
          {admin && tab === 'sys' && <System />}
        </div>
      </div>
    </>
  );
}
