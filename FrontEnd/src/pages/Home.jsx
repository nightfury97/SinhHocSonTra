import { Link } from 'react-router-dom';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useApi } from '../useApi.js';
import { mediaUrl } from '../api.js';
import { Async, StatusBadge, Ico } from '../ui.jsx';
import { useSearch } from '../search.jsx';
import VisitSection from './Visit.jsx';
import { GROUPS, GROUP, fmtDate, fmtNum } from '../taxa.js';

// Phần giới thiệu bán đảo (ảnh, hiệu ứng) tải riêng sau phần số liệu để trang chủ hiện nhanh.
const StoryOverview = lazy(() => import('./About.jsx').then((m) => ({ default: m.StoryOverview })));
const StoryNature = lazy(() => import('./About.jsx').then((m) => ({ default: m.StoryNature })));
const StoryEnd = lazy(() => import('./About.jsx').then((m) => ({ default: m.StoryEnd })));
const Later = ({ children }) => <Suspense fallback={<div className="state">Đang tải…</div>}>{children}</Suspense>;

const TOC = [['tong-quan', 'Tổng quan'], ['lich-su', 'Lịch sử'], ['vai-tro', 'Vai trò'], ['da-dang', 'Đa dạng sinh học'], ['bien', 'Ven biển'], ['tham-quan', 'Tham quan'], ['nguy-co', 'Mối đe doạ']];
const REDUCED = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });

const QUICK = [
  ['/loai', 'list', 'Tra cứu loài', 'Danh lục hơn 800 loài, lọc theo nhóm và mức bảo tồn'],
  ['/ban-do', 'map', 'Bản đồ ghi nhận', 'Xem nơi các loài đã được ghi nhận'],
  ['#tham-quan', 'compass', 'Đi tham quan', 'Điểm dừng, tuyến và lưu ý cho du khách'],
  ['/gui-ghi-nhan', 'plus', 'Gửi ghi nhận', 'Đóng góp quan sát của bạn cho khoa học'],
];

/** Loài trong ngày: cố định theo ngày (mọi người cùng thấy một loài), bấm “Loài khác” để xem ngẫu nhiên. */
function Spotlight({ list }) {
  const pool = useMemo(() => {
    const withImg = list.filter((x) => x.primaryImage);
    const rich = withImg.filter((x) => (x.description || x.identification || x.ecology || '').length > 40);
    return rich.length ? rich : withImg;
  }, [list]);
  const day = Math.floor(Date.now() / 86400000);
  const [shift, setShift] = useState(0);
  if (!pool.length) return null;
  const s = pool[(day + shift) % pool.length];
  const g = GROUP[s.group];
  const blurb = [s.description, s.identification, s.ecology, s.habitat].find((t) => t && t.length > 40) || '';
  return (
    <section className="spot card" style={{ '--c': g?.color }}>
      <Link to={`/loai/${s.id}`} className="spot-img" aria-label={s.name}><img src={mediaUrl(s.primaryImage.url || s.primaryImage.thumbUrl)} alt={s.name} /></Link>
      <div className="spot-tx">
        <p className="eyebrow">Loài hôm nay · {g?.label}</p>
        <h2><Link to={`/loai/${s.id}`}>{s.name}</Link></h2>
        <p className="sci"><em>{s.scientificName}</em></p>
        <div className="row"><StatusBadge status={s.status} />{s.redBook && <span className="badge st-orange">Sách Đỏ VN · {s.redBook}</span>}</div>
        {blurb && <p className="blurb">{blurb.length > 220 ? `${blurb.slice(0, 220).trim()}…` : blurb}</p>}
        <div className="act">
          <Link className="btn" to={`/loai/${s.id}`}>Xem hồ sơ</Link>
          <button type="button" className="btn alt" onClick={() => setShift((v) => v + 1 + Math.floor(Math.random() * (pool.length - 1)))}><Ico n="shuffle" size={16} /> Loài khác</button>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { open } = useSearch();
  const summary = useApi('/dashboard/summary');
  const filters = useApi('/map/filters');
  const featured = useApi('/species', { featured: 'true' });
  const recent = useApi('/dashboard/recent-observations', { limit: 6 });

  const s = summary.data;
  const counts = Object.fromEntries((filters.data || []).map((f) => [f.group, f.count]));

  return (
    <>
      <section className="hero">
        <div className="hero-txt">
          <p className="eyebrow">Rừng gặp biển ngay giữa lòng thành phố</p>
          <h1>Đa dạng sinh học bán đảo Sơn Trà</h1>
          <p className="lead">Bán đảo rộng khoảng 4.370 ha, cách trung tâm Đà Nẵng chừng 10 km, ba mặt giáp biển. Tra cứu các loài động, thực vật, xem nơi ghi nhận trên bản đồ và đóng góp quan sát của bạn.</p>
          <button type="button" className="hero-search" onClick={open}>
            <Ico n="search" size={22} /><span>Tìm loài: chà vá chân nâu, san hô, Cu li…</span><kbd>Ctrl K</kbd>
          </button>
        </div>
        <div className="hero-fig" aria-hidden="true" />
      </section>

      <nav className="quick" aria-label="Truy cập nhanh">
        {QUICK.map(([to, ico, t, d]) => (to.startsWith('#') ? (
          <button key={to} type="button" className="card qk" onClick={() => goTo(to.slice(1))}><span className="qk-ic"><Ico n={ico} size={26} /></span><b>{t}</b><small>{d}</small></button>
        ) : (
          <Link key={to} to={to} className="card qk"><span className="qk-ic"><Ico n={ico} size={26} /></span><b>{t}</b><small>{d}</small></Link>
        )))}
      </nav>

      <section className="stats" aria-label="Số liệu chính">
        <Async res={summary}>{() => (
          <>
            <div><b>{fmtNum(s.totalSpecies)}</b><span>loài trong danh lục</span></div>
            <div><b className="warn">{fmtNum(s.threatenedSpecies)}</b><span>loài bị đe doạ (VU, EN, CR)</span></div>
            <div><b>{fmtNum(s.observations?.approved)}</b><span>ghi nhận đã xác thực</span></div>
            {s.observationsThisMonth > 0
              ? <div><b>{fmtNum(s.observationsThisMonth)}</b><span>ghi nhận trong tháng này</span></div>
              : <div><b>{recent.data?.[0] ? fmtDate(recent.data[0].observedAt) : '—'}</b><span>ngày có ghi nhận mới nhất</span></div>}
          </>
        )}</Async>
      </section>

      <Async res={featured}>{(list) => <Spotlight list={list} />}</Async>

      <nav className="toc" aria-label="Giới thiệu bán đảo">
        <span>Giới thiệu bán đảo:</span>
        {TOC.map(([id, label]) => <button key={id} type="button" className="chip" onClick={() => goTo(id)}>{label}</button>)}
      </nav>
      <Later><StoryOverview /></Later>
      <Later><StoryNature /></Later>

      <section>
        <h2>Duyệt theo nhóm sinh vật</h2>
        <div className="chips">
          {GROUPS.map((g) => (
            <Link key={g.value} to={`/loai?group=${g.value}`} className="chip" style={{ '--c': g.color }}>
              <i /> {g.label} <b>{counts[g.value] ?? 0}</b>
            </Link>
          ))}
        </div>
      </section>

      <VisitSection />

      <div className="g2">
        <section className="card pad">
          <div className="sec-head"><h2>Ghi nhận mới nhất</h2><Link to="/ban-do">Xem bản đồ →</Link></div>
          <Async res={recent}>{(list) => (
            <ul className="feed">
              {list.map((o) => (
                <li key={o.id}>
                  <i style={{ background: GROUP[o.species?.group]?.color }} aria-hidden="true" />
                  <div>
                    <Link to={`/loai/${o.species?.id}`}><b>{o.species?.name}</b></Link>
                    <span>{o.place}{o.count ? ` · ${o.count} cá thể` : ''}</span>
                  </div>
                  <time>{fmtDate(o.observedAt)}</time>
                </li>
              ))}
            </ul>
          )}</Async>
        </section>

        <section className="card pad care">
          <h2>Tham quan có trách nhiệm</h2>
          <ul>
            <li>Không cho thú hoang ăn, không đến quá gần và không đuổi bắt.</li>
            <li>Không xả rác, không bẻ cành, hái hoa hay lấy mẫu vật trong rừng.</li>
            <li>Giữ yên lặng, đi đúng đường mòn và tuyến tham quan.</li>
            <li>Thấy hành vi săn bắt, bẫy, phá rừng: báo ngay cho đơn vị quản lý.</li>
          </ul>
          <Link to="/gui-ghi-nhan" className="btn alt">Gửi ghi nhận của bạn</Link>
        </section>
      </div>

      <Later><StoryEnd /></Later>
    </>
  );
}
