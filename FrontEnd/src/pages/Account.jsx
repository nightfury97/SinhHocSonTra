import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { PageHead } from '../ui.jsx';
import { USER_ROLE } from '../taxa.js';

/** Tài khoản của tôi: sửa tên, email và đổi mật khẩu. */
export default function AccountPage() {
  const { user, ready, updateProfile } = useAuth();
  const [f, setF] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', again: '' });
  const [msg, setMsg] = useState({});
  if (!ready) return null;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  const form = f || { name: user.name, email: user.email, currentPassword: '' };
  const set = (k, v) => setF({ ...form, [k]: v });
  const emailChanged = form.email.trim().toLowerCase() !== user.email.toLowerCase();

  const saveProfile = async (e) => {
    e.preventDefault(); setMsg({});
    try {
      await updateProfile({ name: form.name, email: form.email, ...(emailChanged ? { currentPassword: form.currentPassword } : {}) });
      setF(null); setMsg({ profile: 'Đã lưu thông tin.' });
    } catch (x) { setMsg({ profileErr: x.message }); }
  };
  const savePw = async (e) => {
    e.preventDefault(); setMsg({});
    if (pw.newPassword !== pw.again) return setMsg({ pwErr: 'Mật khẩu nhập lại không khớp.' });
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', again: '' }); setMsg({ pw: 'Đã đổi mật khẩu.' });
    } catch (x) { setMsg({ pwErr: x.message }); }
  };
  return (
    <>
      <PageHead title="Tài khoản của tôi" lead={`${USER_ROLE[user.role]} · tạo ngày ${new Date(user.createdAt).toLocaleDateString('vi-VN')}`} />
      <div className="acct">
        <section className="card pad">
          <h2>Thông tin</h2>
          <form onSubmit={saveProfile}>
            <label>Họ tên<input value={form.name} onChange={(e) => set('name', e.target.value)} required maxLength={120} /></label>
            <label>Email<input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required /></label>
            {emailChanged && <label>Mật khẩu hiện tại (cần khi đổi email)<input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => set('currentPassword', e.target.value)} required /></label>}
            {msg.profileErr && <p className="err" role="alert">{msg.profileErr}</p>}
            {msg.profile && <p className="ok" role="status">{msg.profile}</p>}
            <button className="btn" style={{ justifySelf: 'start' }} disabled={!f}>Lưu thông tin</button>
          </form>
        </section>
        <section className="card pad">
          <h2>Đổi mật khẩu</h2>
          <form onSubmit={savePw}>
            <label>Mật khẩu hiện tại<input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
            <label>Mật khẩu mới (từ 8 ký tự)<input type="password" autoComplete="new-password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></label>
            <label>Nhập lại mật khẩu mới<input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required /></label>
            {msg.pwErr && <p className="err" role="alert">{msg.pwErr}</p>}
            {msg.pw && <p className="ok" role="status">{msg.pw}</p>}
            <button className="btn" style={{ justifySelf: 'start' }}>Đổi mật khẩu</button>
          </form>
        </section>
      </div>
    </>
  );
}
