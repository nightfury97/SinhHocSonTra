import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { PageHead } from '../ui.jsx';
import { USER_ROLE } from '../taxa.js';

const ROLE_HINT = {
  ADMIN: 'Quản trị hệ thống, tài khoản và duyệt dữ liệu.',
  RANGER: 'Kiểm lâm: xem toạ độ loài nhạy cảm, duyệt cấp quyền.',
  EDITOR: 'Nhập dữ liệu, soạn tin bài, gửi phiếu sửa hồ sơ loài.',
  EXPERT: 'Duyệt phiếu sửa hồ sơ loài và nội dung khoa học.',
  VIEWER: 'Xem dữ liệu công khai, gửi ghi nhận.',
};

/** Biểu mẫu đăng nhập dùng chung (trang Đăng nhập và trang Gửi ghi nhận). */
export function LoginForm({ onDone }) {
  const { login } = useAuth();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      // Phải gọi login trước: `onDone?.(await login())` sẽ bỏ qua cả lệnh đăng nhập khi không có onDone (trang Gửi ghi nhận).
      const u = await login(f.email, f.password);
      onDone?.(u);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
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

/** Chọn vai trò làm việc (hiện khi tài khoản có từ 2 vai trò trở lên). */
export function RoleChooser({ onChosen }) {
  const { user, switchRole } = useAuth();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const pick = async (role) => {
    setErr('');
    if (role === user.role) return onChosen?.(user);
    setBusy(role);
    try { onChosen?.(await switchRole(role)); } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };
  return (
    <section className="card pad narrow">
      <h2>Chọn vai trò làm việc</h2>
      <p className="muted">Xin chào {user.name}. Tài khoản của bạn có nhiều vai trò — chọn vai trò muốn dùng cho phiên này. Có thể đổi lại bất cứ lúc nào ở thanh menu.</p>
      <div className="rolelist">
        {user.roles.map((r) => (
          <button key={r} type="button" className={`rolecard ${r === user.role ? 'on' : ''}`} disabled={!!busy} onClick={() => pick(r)}>
            <b>{USER_ROLE[r]}</b>
            <span>{ROLE_HINT[r]}</span>
            {busy === r && <em>Đang chuyển…</em>}
          </button>
        ))}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}

export default function LoginPage() {
  const { user, ready } = useAuth();
  const nav = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const home = (u) => nav(u?.role === 'ADMIN' ? '/quan-tri' : '/', { replace: true });
  if (!ready) return null;
  return (
    <>
      <PageHead title="Đăng nhập" lead="Dành cho cán bộ và cộng tác viên." />
      {!user ? (
        <LoginForm onDone={(u) => (u.roles.length > 1 ? setChoosing(true) : home(u))} />
      ) : choosing || user.roles.length > 1 ? (
        <RoleChooser onChosen={home} />
      ) : (
        <p className="card pad narrow">Bạn đang đăng nhập với tên {user.name} ({USER_ROLE[user.role]}). <Link to="/">Về trang chủ</Link></p>
      )}
    </>
  );
}
