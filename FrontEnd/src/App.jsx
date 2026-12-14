import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import SpeciesList from './pages/SpeciesList.jsx';
import SpeciesDetail from './pages/SpeciesDetail.jsx';
const MapPage = lazy(() => import('./pages/MapPage.jsx')); // tách maplibre (~800 kB) khỏi gói chính
import DataPage from './pages/DataPage.jsx';
import Contribute from './pages/Contribute.jsx';
import Visit from './pages/Visit.jsx';
import { NewsList, NewsDetail } from './pages/News.jsx';
import Manage from './pages/Manage.jsx';
import { LANGS, initLang, setLang, getLang, onLang } from './i18n.js';
import { isStaff } from './taxa.js';

// Chế độ nhúng: chạy trong iframe (hoặc ?embed=1) → bỏ đầu/chân trang vì trang cổng đã có,
// và báo chiều cao cho trang cha tự co giãn iframe (xem public/embed.js).
const IN_FRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();
const EMBED = IN_FRAME || new URLSearchParams(window.location.search).get('embed') === '1';

const NAV = [
  ['/', 'Trang chủ', true],
  ['/loai', 'Danh lục loài'],
  ['/ban-do', 'Bản đồ'],
  ['/tham-quan', 'Tham quan'],
  ['/tin-tuc', 'Tin tức'],
  ['/so-lieu', 'Dữ liệu mở'],
  ['/gui-ghi-nhan', 'Gửi ghi nhận'],
];

function LangSwitch() {
  const [cur, setCur] = useState(getLang());
  useEffect(() => onLang(setCur), []);
  return (
    <label className="lang" translate="no">
      <span className="sr">Ngôn ngữ</span>
      <select value={cur} aria-label="Ngôn ngữ" onChange={(e) => setLang(e.target.value)}>
        {LANGS.map(([c, name, flag]) => <option key={c} value={c}>{flag} {name}</option>)}
      </select>
    </label>
  );
}

function Nav() {
  const { user, logout } = useAuth();
  return (
    <nav className="nav" aria-label="Điều hướng chính">
      {NAV.map(([to, label, end]) => (
        <NavLink key={to} to={to} end={end}>{label}</NavLink>
      ))}
      {isStaff(user) && <NavLink to="/quan-ly">Quản lý</NavLink>}
      <LangSwitch />
      {user && (
        <button type="button" className="linklike" onClick={logout} title={user.email}>
          Đăng xuất ({user.name})
        </button>
      )}
    </nav>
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
    window.scrollTo(0, 0);
    if (IN_FRAME) window.parent.postMessage({ type: 'sontra-bio:navigate' }, '*');
  }, [loc.pathname]);
}

export default function App() {
  useEmbedHeight();
  useEffect(() => { initLang(); }, []);
  return (
    <AuthProvider>
      <div className={`app ${EMBED ? 'embed' : ''}`}>
        {!EMBED && (
          <header className="site-head">
            <div className="wrap head-in">
              <Link to="/" className="brand">
                <img src="./img/logo-sontra.png" alt="" width="54" height="38" />
                <span>
                  <small>Phường Sơn Trà · Đà Nẵng</small>
                  <b>Cơ sở dữ liệu Đa dạng sinh học Sơn Trà</b>
                </span>
              </Link>
            </div>
            <div className="menubar"><div className="wrap"><Nav /></div></div>
          </header>
        )}
        {EMBED && <div className="menubar sub"><div className="wrap"><Nav /></div></div>}
        <main className="wrap" id="main">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/loai" element={<SpeciesList />} />
            <Route path="/loai/:id" element={<SpeciesDetail />} />
            <Route path="/ban-do" element={<Suspense fallback={<div className="state">Đang tải bản đồ…</div>}><MapPage /></Suspense>} />
            <Route path="/so-lieu" element={<DataPage />} />
            <Route path="/tham-quan" element={<Visit />} />
            <Route path="/tin-tuc" element={<NewsList />} />
            <Route path="/tin-tuc/:slug" element={<NewsDetail />} />
            <Route path="/quan-ly" element={<Manage />} />
            <Route path="/gui-ghi-nhan" element={<Contribute />} />
            <Route path="*" element={<div className="state">Không tìm thấy trang. <Link to="/">Về trang chủ</Link></div>} />
          </Routes>
        </main>
        {!EMBED && (
          <footer className="site-foot">
            <div className="wrap">
              <b>Cơ sở dữ liệu Đa dạng sinh học bán đảo Sơn Trà</b>
              <p>Dữ liệu công khai phục vụ tra cứu, giáo dục và bảo tồn. Vị trí các loài nhạy cảm có thể được giữ kín.</p>
              <a href="https://sontra.danang.gov.vn/">← Trang thông tin điện tử Phường Sơn Trà</a>
            </div>
          </footer>
        )}
      </div>
    </AuthProvider>
  );
}
