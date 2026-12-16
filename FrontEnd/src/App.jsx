import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import SpeciesList from './pages/SpeciesList.jsx';
import SpeciesDetail from './pages/SpeciesDetail.jsx';
const MapPage = lazy(() => import('./pages/MapPage.jsx')); // tách maplibre (~800 kB) khỏi gói chính
import DataPage from './pages/DataPage.jsx';
import Library from './pages/Library.jsx';
const About = lazy(() => import('./pages/About.jsx')); // trang giới thiệu nhiều ảnh/hiệu ứng: tải riêng
import Contribute from './pages/Contribute.jsx';
import Visit from './pages/Visit.jsx';
import { NewsList, NewsDetail } from './pages/News.jsx';
import Manage from './pages/Manage.jsx';
import Admin from './pages/Admin.jsx';
import LoginPage from './pages/Login.jsx';
import { isStaff, USER_ROLE } from './taxa.js';
import { SearchProvider, useSearch } from './search.jsx';
import { Ico } from './ui.jsx';

// Chế độ nhúng: chạy trong iframe (hoặc ?embed=1) → bỏ đầu/chân trang vì trang cổng đã có,
// và báo chiều cao cho trang cha tự co giãn iframe (xem public/embed.js).
const IN_FRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();
const EMBED = IN_FRAME || new URLSearchParams(window.location.search).get('embed') === '1';

const NAV = [
  ['/', 'Trang chủ', true],
  ['/gioi-thieu', 'Giới thiệu'],
  ['/loai', 'Danh lục loài'],
  ['/ban-do', 'Bản đồ'],
  ['/tham-quan', 'Tham quan'],
  ['/tin-tuc', 'Tin tức'],
  ['/tai-lieu', 'Tài liệu'],
  ['/so-lieu', 'Dữ liệu mở'],
  ['/gui-ghi-nhan', 'Gửi ghi nhận'],
];

const TABS = [
  ['/', 'Trang chủ', 'home', true],
  ['/loai', 'Loài', 'list'],
  ['/ban-do', 'Bản đồ', 'map'],
  ['/gui-ghi-nhan', 'Gửi', 'plus'],
];

function SearchButton() {
  const { open } = useSearch();
  return (
    <button type="button" className="search-btn" onClick={open} aria-label="Tìm kiếm (phím Ctrl K hoặc /)">
      <Ico n="search" /><span>Tìm loài, trang…</span><kbd>Ctrl K</kbd>
    </button>
  );
}

function ToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 700);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return show ? <button type="button" className="to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Lên đầu trang"><Ico n="up" /></button> : null;
}

function Nav() {
  const { user, logout, switchRole } = useAuth();
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  const change = (e) => { setErr(''); switchRole(e.target.value).catch((x) => setErr(x.message)); };
  return (
    <div className="navbar">
    <div className="tabbar" role="navigation" aria-label="Truy cập nhanh">
      {TABS.map(([to, label, ico, end]) => (
        <NavLink key={to} to={to} end={end} className="tab"><Ico n={ico} size={22} /><span>{label}</span></NavLink>
      ))}
      <button type="button" className={`tab ${open ? 'active' : ''}`} aria-expanded={open} aria-controls="nav-main" onClick={() => setOpen((v) => !v)}>
        <Ico n={open ? 'close' : 'menu'} size={22} /><span>{open ? 'Đóng' : 'Menu'}</span>
      </button>
    </div>
    {open && <div className="sheet-back" onClick={() => setOpen(false)} />}
    <nav className={`nav ${open ? 'open' : ''}`} id="nav-main" aria-label="Điều hướng chính">
      {NAV.map(([to, label, end]) => (
        <NavLink key={to} to={to} end={end}>{label}</NavLink>
      ))}
      {isStaff(user) && <NavLink to="/quan-ly">Quản lý</NavLink>}
      {user?.role === 'ADMIN' && <NavLink to="/quan-tri" className="admin-link">Quản trị</NavLink>}
      <span className="navend">
        {user?.roles?.length > 1 && (
          <label className="rolesel">
            <span className="sr">Vai trò đang dùng</span>
            <select value={user.role} onChange={change} aria-label="Vai trò đang dùng" title={err || 'Đổi vai trò làm việc'}>
              {user.roles.map((r) => <option key={r} value={r}>{USER_ROLE[r]}</option>)}
            </select>
          </label>
        )}
        {user ? (
          <button type="button" className="linklike" onClick={logout} title={user.email}>
            Đăng xuất ({user.name})
          </button>
        ) : (
          <NavLink to="/dang-nhap">Đăng nhập</NavLink>
        )}
      </span>
    </nav>
    </div>
  );
}

function useEmbedHeight() {
  const loc = useLocation();
  const last = useRef(0);
  useEffect(() => {
    if (!IN_FRAME) return undefined;
    const send = () => {
      const h = Math.ceil(document.documentElement.getBoundingClientRect().height);
      if (Math.abs(h - last.current) > 1) {
        last.current = h;
        window.parent.postMessage({ type: 'sontra-bio:height', height: h }, '*');
      }
    };
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    send();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const cur = NAV.find(([to, , end]) => (end ? loc.pathname === to : loc.pathname.startsWith(to)));
    const page = cur ? cur[1] : loc.pathname === '/dang-nhap' ? 'Đăng nhập' : loc.pathname === '/quan-ly' ? 'Quản lý' : '';
    document.title = page && page !== 'Trang chủ' ? `${page} · Đa dạng sinh học Sơn Trà` : 'Phần mềm quản lý đa dạng sinh học Sơn Trà trực tuyến';
    window.scrollTo(0, 0);
    if (IN_FRAME) window.parent.postMessage({ type: 'sontra-bio:navigate' }, '*');
  }, [loc.pathname]);
}

/** Vừa đăng nhập (hoặc đổi vai trò) thành quản trị → tự chuyển tới trang quản trị.
 *  Không chuyển khi chỉ tải lại trang, và để màn "Chọn vai trò" tự quyết định cho tài khoản nhiều vai trò. */
function AdminRedirect() {
  const { user, ready } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const prev = useRef(undefined);
  useEffect(() => {
    if (!ready) return;
    const role = user?.role ?? null;
    if (prev.current === undefined) { prev.current = role; return; }
    const was = prev.current;
    prev.current = role;
    if (role === 'ADMIN' && was !== 'ADMIN' && !(user.roles?.length > 1 && loc.pathname === '/dang-nhap')) nav('/quan-tri', { replace: true });
  }, [user, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function App() {
  useEmbedHeight();
  return (
    <AuthProvider>
     <SearchProvider>
      <AdminRedirect />
      <div className={`app ${EMBED ? 'embed' : ''}`}>
        {!EMBED && (
          <header className="site-head">
            <div className="wrap head-in">
              <Link to="/" className="brand">
                <img src="./img/logo-sontra.png" alt="" width="54" height="38" />
                <span>
                  <small>Phường Sơn Trà · Đà Nẵng</small>
                  <b>Phần mềm quản lý đa dạng sinh học Sơn Trà trực tuyến</b>
                </span>
              </Link>
              <SearchButton />
            </div>
            <div className="menubar"><div className="wrap"><Nav /></div></div>
          </header>
        )}
        {EMBED && <div className="menubar sub"><div className="wrap"><Nav /></div></div>}
        <main className="wrap" id="main">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/gioi-thieu" element={<Suspense fallback={<div className="state">Đang tải…</div>}><About /></Suspense>} />
            <Route path="/loai" element={<SpeciesList />} />
            <Route path="/loai/:id" element={<SpeciesDetail />} />
            <Route path="/ban-do" element={<Suspense fallback={<div className="state">Đang tải bản đồ…</div>}><MapPage /></Suspense>} />
            <Route path="/so-lieu" element={<DataPage />} />
            <Route path="/tai-lieu" element={<Library />} />
            <Route path="/tham-quan" element={<Visit />} />
            <Route path="/ban-do-tham-quan" element={<Suspense fallback={<div className="state">Đang tải bản đồ…</div>}><MapPage tour /></Suspense>} />
            <Route path="/tin-tuc" element={<NewsList />} />
            <Route path="/tin-tuc/:slug" element={<NewsDetail />} />
            <Route path="/quan-ly" element={<Manage />} />
            <Route path="/quan-tri" element={<Admin />} />
            <Route path="/dang-nhap" element={<LoginPage />} />
            <Route path="/gui-ghi-nhan" element={<Contribute />} />
            <Route path="*" element={<div className="state">Không tìm thấy trang. <Link to="/">Về trang chủ</Link></div>} />
          </Routes>
        </main>
        {!EMBED && (
          <footer className="site-foot">
            <div className="wrap">
              <b>Phần mềm quản lý đa dạng sinh học Sơn Trà trực tuyến</b>
              <p>Dữ liệu công khai phục vụ tra cứu, giáo dục và bảo tồn. Vị trí các loài nhạy cảm có thể được giữ kín.</p>
              <a href="https://sontra.danang.gov.vn/">← Trang thông tin điện tử Phường Sơn Trà</a>
            </div>
          </footer>
        )}
        <ToTop />
      </div>
     </SearchProvider>
    </AuthProvider>
  );
}
