import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChangePasswordDrawer } from './PasswordDrawers.jsx';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useApi } from '../api/useApi.js';
import { DATA_CHANGED } from '../api/client.js';
import { ROLES } from '../lib/taxa.js';

// Mỗi nhóm là một cụm trên thanh ngang, ngăn cách bằng vạch mảnh.
const GROUPS = [
  {
    label: 'Theo dõi',
    items: [
      { to: '/', label: 'Tổng quan', end: true, public: true },
      { to: '/ban-do', label: 'Bản đồ', public: true },
    ],
  },
  {
    label: 'Dữ liệu',
    items: [
      { to: '/loai', label: 'Danh mục loài', badge: 'curation' },
      { to: '/quan-sat', label: 'Quan sát', badge: 'pending' },
      { to: '/khao-sat', label: 'Khảo sát tuyến', badge: 'flagged' },
      { to: '/bo-du-lieu', label: 'Bộ dữ liệu' },
    ],
  },
  {
    label: 'Hệ thống',
    admin: true,
    items: [{ to: '/nguoi-dung', label: 'Người dùng', admin: true }],
  },
];

/** Menu tài khoản ở góc phải thanh (desktop): thông tin, đổi mật khẩu, đăng xuất. */
function UserMenu({ user, onChangePassword, onLogout }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const act = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div className="nav__user" ref={wrap}>
      <button ref={btn} type="button" className="nav__user-btn" aria-expanded={open} aria-controls="user-pop" onClick={() => setOpen((v) => !v)}>
        <span>{user.name}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="nav__pop" id="user-pop">
          <div className="nav__who">
            <strong>{user.name}</strong>
            <span>
              {ROLES[user.role]} · {user.email}
            </span>
          </div>
          <button type="button" className="nav__pop-item" onClick={act(onChangePassword)}>
            <Icon name="key" size={16} />
            Đổi mật khẩu
          </button>
          <button type="button" className="nav__pop-item" onClick={act(onLogout)}>
            <Icon name="logout" size={16} />
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

export default function Shell() {
  const { user, logout, can } = useAuth();
  const [changingPw, setChangingPw] = useState(false);
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const [tick, setTick] = useState(0);
  // Bộ đếm việc cần xử lý chỉ dành cho người đã đăng nhập.
  const pending = useApi(user ? '/observations' : null, { status: 'pending', pageSize: 1, _: tick });
  const flagged = useApi(user ? '/surveys/sightings' : null, { flagged: 'true', _: tick });
  const species = useApi(user ? '/species' : null, { _: tick });

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener(DATA_CHANGED, bump);
    return () => window.removeEventListener(DATA_CHANGED, bump);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const counts = {
    pending: pending.data?.total,
    flagged: flagged.data?.length,
    curation: species.data?.filter((s) => s.name === s.scientificName || s.status === 'NE').length,
  };
  const loginTo = `/dang-nhap?tiep=${encodeURIComponent(location.pathname)}`;

  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => (user ? !n.admin || can.admin : n.public)) })).filter((g) => g.items.length > 0 && (user ? !g.admin || can.admin : true));

  return (
    <div className="shell">
      <header className="nav" data-open={open}>
        <div className="nav__bar">
          <Link to="/" className="nav__brand">
            <strong>Sơn Trà</strong>
            <span>Quản lý đa dạng sinh học</span>
          </Link>

          <button type="button" className="nav__toggle" aria-label={open ? 'Đóng menu' : 'Mở menu'} aria-expanded={open} aria-controls="nav-links" onClick={() => setOpen((v) => !v)}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>

          <nav className="nav__links" id="nav-links" aria-label="Điều hướng chính">
            {groups.map((g) => (
              <div key={g.label} className="nav__group" role="group" aria-label={g.label}>
                <span className="nav__label">{g.label}</span>
                {g.items.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.end} className="nav__link">
                    {n.label}
                    {n.badge && counts[n.badge] > 0 && (
                      <span className="nav__count" title="Số mục cần xử lý">
                        {counts[n.badge]}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}

            <div className="nav__sheet-user">
              {user ? (
                <>
                  <div className="nav__who">
                    <strong>{user.name}</strong>
                    <span>
                      {ROLES[user.role]} · {user.email}
                    </span>
                  </div>
                  <button type="button" className="btn" onClick={() => setChangingPw(true)}>
                    <Icon name="key" size={16} />
                    Đổi mật khẩu
                  </button>
                  <button type="button" className="btn" onClick={logout}>
                    <Icon name="logout" size={16} />
                    Đăng xuất
                  </button>
                </>
              ) : (
                <Link to={loginTo} className="btn btn--primary">
                  Đăng nhập
                </Link>
              )}
            </div>
          </nav>

          <div className="nav__end">
            {user ? (
              <UserMenu user={user} onChangePassword={() => setChangingPw(true)} onLogout={logout} />
            ) : (
              <Link to={loginTo} className="btn btn--sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>
      {open && <button type="button" className="scrim" aria-label="Đóng menu" onClick={() => setOpen(false)} />}

      <main className="main">
        <Outlet />
      </main>
      {changingPw && <ChangePasswordDrawer onClose={() => setChangingPw(false)} />}
    </div>
  );
}
