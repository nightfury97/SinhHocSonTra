import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Async, PageHead } from '../ui.jsx';
import { USER_ROLE, fmtDate, fmtNum } from '../taxa.js';

const ROLE_KEYS = Object.keys(USER_ROLE);
const useReload = () => { const [v, set] = useState(0); return [v, () => set((x) => x + 1)]; };
const fmtUptime = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} ngày ${Math.floor((s % 86400) / 3600)} giờ` : s >= 3600 ? `${Math.floor(s / 3600)} giờ ${Math.floor((s % 3600) / 60)} phút` : `${Math.floor(s / 60)} phút`);

// ───────────── Tổng quan ─────────────
function Overview() {
  const res = useApi('/admin/overview');
  return (
    <Async res={res}>{(o) => {
      const todo = [
        ['Ghi nhận chờ duyệt', o.pending.observations],
        ['Phiếu sửa hồ sơ chờ duyệt', o.pending.proposals],
        ['Đề nghị xem toạ độ chờ duyệt', o.pending.coordGrants],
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
              <p><Link className="btn alt" to="/quan-ly">Mở trang Quản lý nghiệp vụ</Link></p>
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

function UserRow({ u, me, onDone, setErr }) {
  const [role, setRole] = useState(u.role);
  const [extra, setExtra] = useState(u.roles.filter((r) => r !== u.role));
  const dirty = role !== u.role || [...extra].sort().join() !== u.roles.filter((r) => r !== u.role).sort().join();
  const toggle = (r) => setExtra((s) => (s.includes(r) ? s.filter((x) => x !== r) : [...s, r]));
  const save = async () => {
    setErr('');
    try { await api(`/users/${u.id}/role`, { method: 'PATCH', body: { role, extraRoles: extra.filter((r) => r !== role) } }); onDone(); } catch (x) { setErr(x.message); }
  };
  const reset = async () => {
    const pw = window.prompt(`Mật khẩu mới cho ${u.email} (từ 8 ký tự):`)?.trim();
    if (!pw) return;
    if (pw.length < 8) return setErr('Mật khẩu phải từ 8 ký tự.');
    setErr('');
    try { await api(`/users/${u.id}/password`, { method: 'POST', body: { password: pw } }); window.alert('Đã đặt lại mật khẩu. Hãy nhắn người dùng đổi lại sau khi đăng nhập.'); } catch (x) { setErr(x.message); }
  };
  return (
    <tr>
      <td><b>{u.name}</b>{u.id === me && <span className="badge st-green" style={{ marginLeft: 6 }}>Bạn</span>}<br /><small className="muted">{u.email}</small></td>
      <td>
        <select value={role} onChange={(e) => { setRole(e.target.value); setExtra((s) => s.filter((x) => x !== e.target.value)); }} aria-label={`Vai trò chính của ${u.name}`}>
          {ROLE_KEYS.map((r) => <option key={r} value={r}>{USER_ROLE[r]}</option>)}
        </select>
      </td>
      <td>{ROLE_KEYS.filter((r) => r !== role).map((r) => <label key={r} className="chk sm"><input type="checkbox" checked={extra.includes(r)} onChange={() => toggle(r)} /> {USER_ROLE[r]}</label>)}</td>
      <td>{fmtDate(u.createdAt)}</td>
      <td><div className="act"><button type="button" className="btn sm" disabled={!dirty} onClick={save}>Lưu</button><button type="button" className="btn sm alt" onClick={reset}>Đặt lại mật khẩu</button></div></td>
    </tr>
  );
}

function Users({ me }) {
  const [v, reload] = useReload();
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const res = useApi('/users', { v });
  return (
    <>
      <NewUser onDone={reload} />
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
              <tbody>{rows.map((u) => <UserRow key={`${u.id}-${u.role}-${u.roles.join()}`} u={u} me={me} onDone={reload} setErr={setErr} />)}</tbody>
            </table></div>
          );
        }}</Async>
        <p className="note">Thu hồi vai trò chỉ có hiệu lực đầy đủ khi phiên đăng nhập hiện tại của người đó hết hạn (tối đa 7 ngày).</p>
      </section>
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

const TABS = [['over', 'Tổng quan'], ['users', 'Tài khoản'], ['sys', 'Hệ thống']];

export default function Admin() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState('over');
  if (!ready) return null;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return (
    <>
      <PageHead title="Quản trị hệ thống" lead={`Xin chào ${user.name}. Trang này chỉ hiển thị với tài khoản quản trị.`} />
      <div className="tabs" role="tablist">{TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div>
      <div style={{ display: 'grid', gap: 18 }}>
        {tab === 'over' && <Overview />}
        {tab === 'users' && <Users me={user.id} />}
        {tab === 'sys' && <System />}
      </div>
    </>
  );
}
