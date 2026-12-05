import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChangePasswordDrawer } from './PasswordDrawers.jsx';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useApi } from '../api/useApi.js';
import { DATA_CHANGED } from '../api/client.js';
import { ROLES } from '../lib/taxa.js';

// Sidebar chia 3 cụm: theo dõi công khai, dữ liệu nội bộ, quản trị hệ thống.
const GROUPS = [
  {
    label: 'Theo dõi',
    items: [
      { to: '/', label: 'Tổng quan', icon: 'overview', end: true, public: true },
      { to: '/ban-do', label: 'Bản đồ', icon: 'map', public: true },
    ],
  },
  {
    label: 'Dữ liệu',
    items: [
      { to: '/loai', label: 'Danh mục loài', icon: 'species', badge: 'curation' },
      { to: '/quan-sat', label: 'Quan sát', icon: 'observations', badge: 'pending' },
      { to: '/khao-sat', label: 'Khảo sát tuyến', icon: 'surveys', badge: 'flagged' },
      { to: '/bo-du-lieu', label: 'Bộ dữ liệu', icon: 'datasets' },
    ],
  },
  {
    label: 'Hệ thống',
    admin: true,
    items: [{ to: '/nguoi-dung', label: 'Người dùng', icon: 'users', admin: true }],
  },
];

/** Menu tài khoản: thông tin, đổi mật khẩu, đăng xuất. Mở hướng lên trên vì nằm đáy sidebar. */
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
        <span className="nav__avatar" aria-hidden="true">{initials(user.name)}</span>
        <span className="nav__user-name">{user.name}</span>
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

const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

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
    <div className="shell" data-open={open}>
      {/* Thanh trên cùng cho màn hình hẹp: nút mở sidebar + nhãn ứng dụng */}
      <header className="topbar">
        <button type="button" className="topbar__toggle" aria-label={open ? 'Đóng menu' : 'Mở menu'} aria-expanded={open} aria-controls="sidebar-nav" onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? 'close' : 'menu'} />
        </button>
        <Link to="/" className="topbar__brand">
          <strong>Sơn Trà</strong>
          <span>Đa dạng sinh học</span>
        </Link>
        <div className="topbar__end">
          {user ? (
            <button type="button" className="btn btn--sm" onClick={() => setChangingPw(true)} aria-label="Đổi mật khẩu">
              <Icon name="key" size={14} />
            </button>
          ) : (
            <Link to={loginTo} className="btn btn--sm btn--primary">
              Đăng nhập
            </Link>
          )}
        </div>
      </header>

      <aside className="sidebar" id="sidebar-nav" aria-label="Điều hướng chính">
        <Link to="/" className="sidebar__brand" onClick={() => setOpen(false)}>
          <span className="sidebar__mark" aria-hidden="true">
            <Icon name="leaf" size={18} />
          </span>
          <span className="sidebar__brand-text">
            <strong>Sơn Trà</strong>
            <span>Quản lý đa dạng sinh học</span>
          </span>
        </Link>

        <nav className="sidebar__nav">
          {groups.map((g) => (
            <div key={g.label} className="sidebar__group" role="group" aria-label={g.label}>
              <span className="sidebar__label">{g.label}</span>
              {g.items.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className="sidebar__link">
                  <Icon name={n.icon} size={17} />
                  <span className="sidebar__link-text">{n.label}</span>
                  {n.badge && counts[n.badge] > 0 && (
                    <span className="sidebar__count" title="Số mục cần xử lý">
                      {counts[n.badge]}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar__foot">
          {user ? (
            <>
              <div className="sidebar__who">
                <span className="nav__avatar" aria-hidden="true">{initials(user.name)}</span>
                <span className="sidebar__who-text">
                  <strong>{user.name}</strong>
                  <span>{ROLES[user.role]}</span>
                </span>
                <button type="button" className="icon-btn sidebar__logout" onClick={logout} aria-label="Đăng xuất" title="Đăng xuất">
                  <Icon name="logout" size={16} />
                </button>
              </div>
              {/* Desktop: menu đầy đủ (đổi mật khẩu, đăng xuất) mở từ khối tài khoản */}
              <div className="sidebar__user-desktop">
                <UserMenu user={user} onChangePassword={() => setChangingPw(true)} onLogout={logout} />
              </div>
            </>
          ) : (
            <Link to={loginTo} className="btn btn--primary sidebar__login" onClick={() => setOpen(false)}>
              <Icon name="logout" size={16} />
              Đăng nhập
            </Link>
          )}
        </div>
      </aside>

      {open && <button type="button" className="scrim" aria-label="Đóng menu" onClick={() => setOpen(false)} />}

      <main className="main">
        <Outlet />
      </main>
      {changingPw && <ChangePasswordDrawer onClose={() => setChangingPw(false)} />}
    </div>
  );
}
