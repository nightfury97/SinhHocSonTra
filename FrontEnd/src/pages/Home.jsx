import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useApi } from '../useApi.js';
import { Async, SpeciesCard, BarList } from '../ui.jsx';
import { GROUPS, GROUP, fmtDate, fmtNum } from '../taxa.js';

export default function Home() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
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
          <p className="lead">Tra cứu các loài động, thực vật, xem nơi ghi nhận trên bản đồ và đóng góp quan sát của bạn.</p>
          <form className="search" onSubmit={(e) => { e.preventDefault(); nav(`/loai?q=${encodeURIComponent(q)}`); }} role="search">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm loài: chà vá chân nâu, san hô…" aria-label="Tìm loài" />
            <button type="submit" className="btn">Tìm loài</button>
          </form>
        </div>
        <div className="hero-fig" aria-hidden="true" />
      </section>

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

      <section>
        <div className="sec-head"><h2>Gương mặt Sơn Trà</h2><Link to="/loai">Xem toàn bộ danh lục →</Link></div>
        <Async res={featured}>{(list) => (
          list.length ? <div className="grid four">{[...list].sort((a, b) => !!b.primaryImage - !!a.primaryImage).slice(0, 4).map((x) => <SpeciesCard key={x.id} s={x} />)}</div>
            : <p className="muted">Chưa có loài tiêu biểu.</p>
        )}</Async>
      </section>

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
    </>
  );
}
