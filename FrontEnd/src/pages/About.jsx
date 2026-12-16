import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ico } from '../ui.jsx';
import {
  ECOSYSTEMS, FAUNA, FLORA, FOREST, HERO_FACTS, IMG, LOSS, NAMES, PEAKS, ROLES, SEA, SEASONS, SECTIONS, SOURCES, SPECIES, THREATS, VEG,
} from './aboutData.js';
import './about.css';

const REDUCED = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const FINE = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const vn = (n, d = 0) => Number(n).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Hiện dần khi cuộn tới (kèm chuyển động 3D nhẹ). */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.ab .rv');
    if (REDUCED || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return undefined; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  });
}

/** Nghiêng 3D theo con trỏ chuột (chỉ trên máy có chuột, tắt khi người dùng chọn giảm chuyển động). */
function Tilt({ as: Tag = 'div', max = 8, className = '', children, ...rest }) {
  const ref = useRef(null);
  const move = (e) => {
    if (!FINE || REDUCED) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.setProperty('--ry', `${x * max * 2}deg`);
    ref.current.style.setProperty('--rx', `${-y * max * 2}deg`);
    ref.current.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
    ref.current.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  };
  const leave = () => { ['--rx', '--ry'].forEach((p) => ref.current?.style.setProperty(p, '0deg')); };
  return <Tag ref={ref} className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest}>{children}</Tag>;
}

function CountUp({ to, decimals = 0, suffix = '' }) {
  const [v, setV] = useState(REDUCED ? to : 0);
  const ref = useRef(null);
  useEffect(() => {
    if (REDUCED) return undefined;
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t) => { const p = Math.min(1, (t - t0) / 1400); setV(to * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{vn(v, decimals)}{suffix}</span>;
}

function Fig({ n, cap, className = '' }) {
  return (
    <Tilt as="figure" className={`ab-fig rv ${className}`} max={5}>
      <img src={IMG(n)} alt={cap} loading="lazy" />
      <figcaption>{cap}</figcaption>
    </Tilt>
  );
}

const Head = ({ id, eyebrow, title, lead }) => (
  <header className="ab-head rv" id={id}>
    <p className="eyebrow">{eyebrow}</p>
    <h2>{title}</h2>
    {lead && <p className="lead">{lead}</p>}
  </header>
);

function Hero() {
  const ref = useRef(null);
  const move = (e) => {
    if (!FINE || REDUCED) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.setProperty('--ry', `${x * 10}deg`); ref.current.style.setProperty('--rx', `${-y * 7}deg`);
    ref.current.style.setProperty('--px', `${x * -24}px`); ref.current.style.setProperty('--py', `${y * -16}px`);
  };
  const leave = () => ['--rx', '--ry', '--px', '--py'].forEach((p) => ref.current.style.setProperty(p, p.includes('p') ? '0px' : '0deg'));
  return (
    <section className="ab-hero" onPointerMove={move} onPointerLeave={leave}>
      <div className="ab-stage" ref={ref}>
        <div className="ab-clip" aria-hidden="true">
          <div className="bg" style={{ backgroundImage: `url(${IMG(1)})` }} />
          <div className="shade" />
        </div>
        <div className="ab-layer txt">
          <p className="eyebrow">Giới thiệu</p>
          <h1>Sơn Trà<br /><span>Bán đảo xanh phía Đông thành phố</span></h1>
          <p className="lead">Nằm cách trung tâm Đà Nẵng khoảng 10 km về phía Đông Bắc, ba mặt giáp biển và một mặt giáp đất liền — nơi rừng và biển, đô thị và thiên nhiên, hiện đại và truyền thống hoà quyện.</p>
          <div className="act"><a className="btn" href="#tong-quan" onClick={(e) => { e.preventDefault(); document.getElementById('tong-quan')?.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }); }}>Khám phá</a><Link className="btn alt on-dark" to="/ban-do">Xem bản đồ ghi nhận</Link></div>
        </div>
        <ul className="ab-layer facts">
          {HERO_FACTS.map((f) => <li key={f.l}><b><CountUp to={f.v} suffix={f.s} /></b><span>{f.l}</span></li>)}
        </ul>
      </div>
    </section>
  );
}

function SubNav() {
  const [cur, setCur] = useState(SECTIONS[0][0]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setCur(e.target.id); }), { rootMargin: '-30% 0px -60% 0px' });
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  return (
    <nav className="ab-nav" aria-label="Mục lục trang giới thiệu">
      {SECTIONS.map(([id, label]) => (
        <a key={id} href={`#${id}`} className={cur === id ? 'on' : ''} aria-current={cur === id ? 'true' : undefined}
          onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }); }}>{label}</a>
      ))}
    </nav>
  );
}

function FlipCard({ front, sub, children, c }) {
  const [on, setOn] = useState(false);
  return (
    <button type="button" className={`flip rv ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setOn((v) => !v)} style={{ '--c': c }}>
      <span className="flip-in">
        <span className="flip-f"><small>{sub}</small><b>{front}</b><i aria-hidden="true">Chạm để lật ↻</i></span>
        <span className="flip-b">{children}</span>
      </span>
    </button>
  );
}

function Roles() {
  const [id, setId] = useState(ROLES[0].id);
  const r = ROLES.find((x) => x.id === id);
  return (
    <>
      <div className="role-grid">
        {ROLES.map((x) => (
          <Tilt as="button" type="button" key={x.id} className={`role rv ${x.id === id ? 'on' : ''}`} aria-pressed={x.id === id} onClick={() => setId(x.id)} max={9}>
            <span className="role-ic" aria-hidden="true">{x.ico}</span>
            <b>{x.t}</b>
            <span>{x.short}</span>
          </Tilt>
        ))}
      </div>
      <article className="role-detail card" key={r.id} aria-live="polite">
        <div className="rd-tx">
          <h3>{r.ico} {r.t}</h3>
          {r.body.map((p, i) => <p key={i}>{p}</p>)}
          {r.link && <p><a href={r.link[0]} target="_blank" rel="noopener noreferrer">{r.link[1]} →</a></p>}
        </div>
        {r.img && <figure className="rd-img"><img src={IMG(r.img)} alt={r.cap} loading="lazy" /><figcaption>{r.cap}</figcaption></figure>}
      </article>
    </>
  );
}

function Rare({ d, label }) {
  const max = Math.max(...d.rows.map((r) => r[1]));
  return (
    <div className="rare">
      <p><b>{vn(d.rare)}</b> loài {label} nguy cấp, quý, hiếm</p>
      <ul>{d.rows.map(([l, v]) => <li key={l}><span>{l}</span><i><u style={{ width: `${Math.max(3, (v / max) * 100)}%` }} /></i><b>{v}</b></li>)}</ul>
    </div>
  );
}

function Biodiversity() {
  const total = FOREST.reduce((a, f) => a + f.v, 0);
  return (
    <>
      <div className="bio-grid">
        <Tilt className="bio card rv" max={4} style={{ '--c': '#b9783f' }}>
          <p className="eyebrow">Khu hệ động vật</p>
          <p className="bio-n"><CountUp to={FAUNA.total} /><small> loài</small></p>
          <p className="muted">thuộc {FAUNA.families} họ, {FAUNA.orders} bộ của {FAUNA.classes} lớp — một phần của vùng sinh thái Trường Sơn, 1 trong 200 vùng sinh thái tiêu biểu toàn cầu.</p>
          <Rare d={FAUNA} label="động vật" />
        </Tilt>
        <Tilt className="bio card rv" max={4} style={{ '--c': '#3f9a5c' }}>
          <p className="eyebrow">Khu hệ thực vật</p>
          <p className="bio-n"><CountUp to={FLORA.total} /><small> loài</small></p>
          <p className="muted">thuộc {FLORA.families} họ, {FLORA.classes} lớp và {String(FLORA.phyla).padStart(2, '0')} ngành — nơi giao thoa giữa hệ thực vật hai miền Nam – Bắc.</p>
          <Rare d={FLORA} label="thực vật" />
        </Tilt>
      </div>

      <div className="card pad rv forest">
        <h3>Diện tích rừng và đất quy hoạch phát triển rừng: {vn(total, 2)} ha</h3>
        <div className="stack" role="img" aria-label={FOREST.map((f) => `${f.l}: ${vn(f.v, 2)} ha`).join('; ')}>
          {FOREST.map((f) => <i key={f.l} style={{ flex: f.v, background: f.c }} title={`${f.l}: ${vn(f.v, 2)} ha`} />)}
        </div>
        <ul className="fl-legend">
          {FOREST.map((f) => <li key={f.l}><i style={{ background: f.c }} />{f.l}<b>{vn(f.v, 2)} ha <small>({vn((f.v / total) * 100, 1)}%)</small></b></li>)}
        </ul>
        <p className="note">Số liệu năm 2025: đất có rừng 3.316,74 ha (rừng tự nhiên 3.201,07 ha; rừng trồng 115,67 ha); đất chưa có rừng 175,18 ha. Nguồn: Báo cáo hiện trạng đa dạng sinh học KBTTN Sơn Trà, TP Đà Nẵng, lần thứ ba (2023 – 2025).</p>
      </div>

      <div className="eco-grid">
        {ECOSYSTEMS.map((e, i) => (
          <Tilt key={e.t} className="eco card pad rv" max={7} style={{ '--d': `${i * 80}ms` }}><span className="eco-n">0{i + 1}</span><h3>{e.t}</h3><p>{e.text}</p></Tilt>
        ))}
      </div>
      <div className="card pad rv"><h3>4 kiểu thảm thực vật</h3><ol className="veg">{VEG.map((v) => <li key={v}>{v}</li>)}</ol></div>
    </>
  );
}

/** Băng chuyền coverflow 3D: kéo/vuốt, nút trái phải hoặc phím mũi tên. */
function Coverflow() {
  const [tab, setTab] = useState('animal');
  const list = SPECIES.filter((s) => s.k === tab);
  const [i, setI] = useState(0);
  const drag = useRef(null);
  const go = useCallback((d) => setI((v) => Math.min(list.length - 1, Math.max(0, v + d))), [list.length]);
  useEffect(() => setI(0), [tab]);
  const sp = list[i];
  const onKey = (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } };
  return (
    <>
      <div className="seg ab-tabs" role="group" aria-label="Nhóm loài">
        <button type="button" aria-pressed={tab === 'animal'} onClick={() => setTab('animal')}>Động vật</button>
        <button type="button" aria-pressed={tab === 'plant'} onClick={() => setTab('plant')}>Thực vật</button>
      </div>
      <div className="cf" tabIndex={0} role="group" aria-roledescription="băng chuyền" aria-label="Loài tiêu biểu — dùng phím mũi tên để chuyển" onKeyDown={onKey}
        onPointerDown={(e) => { drag.current = e.clientX; }}
        onPointerUp={(e) => { if (drag.current != null) { const dx = e.clientX - drag.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); drag.current = null; } }}>
        <div className="cf-track">
          {list.map((s, n) => {
            const o = n - i; const a = Math.abs(o);
            return (
              <button type="button" key={s.n} className={`cf-item ${o === 0 ? 'on' : ''}`} tabIndex={-1} aria-hidden={a > 2} onClick={() => setI(n)}
                style={{ '--o': o, '--a': a, zIndex: 10 - a, opacity: a > 2 ? 0 : 1 - a * 0.22, pointerEvents: a > 2 ? 'none' : 'auto' }}>
                <img src={IMG(s.img)} alt={s.n} loading="lazy" draggable="false" />
                <span>{s.n}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="cf-btn l" onClick={() => go(-1)} disabled={i === 0} aria-label="Loài trước">‹</button>
        <button type="button" className="cf-btn r" onClick={() => go(1)} disabled={i === list.length - 1} aria-label="Loài sau">›</button>
      </div>
      {sp && (
        <article className="cf-info card pad" key={sp.n} aria-live="polite">
          <p className="eyebrow">{sp.tag}</p>
          <h3>{sp.n}</h3>
          <p>{sp.text}</p>
          <p className="note">{sp.cap}</p>
          <div className="act"><Link className="btn" to={`/loai?q=${encodeURIComponent(sp.q)}`}>Xem hồ sơ trong danh lục</Link><Link className="btn alt" to="/ban-do">Nơi ghi nhận</Link></div>
        </article>
      )}
    </>
  );
}

function Threats() {
  return (
    <>
      <div className="loss">
        {LOSS.map((l) => (
          <div key={l.l} className="rv">
            <div className="gauge" style={{ '--p': l.v, '--c': l.c }} role="img" aria-label={`${l.v}% ${l.l}`}><b><CountUp to={l.v} suffix="%" /></b></div>
            <p>{l.l}</p>
          </div>
        ))}
      </div>
      <div className="cards3d">
        {THREATS.map((t, i) => (
          <article key={t.t} className="thr card rv" style={{ '--i': i }}>
            {t.img && <figure><img src={IMG(t.img)} alt={t.cap} loading="lazy" /><figcaption>{t.cap}</figcaption></figure>}
            <div className="thr-tx">
              <span className="thr-n">{String(i + 1).padStart(2, '0')}</span>
              <h3>{t.t}</h3>
              <p className="thr-lead">{t.lead}</p>
              <details><summary>Đọc thêm</summary><p>{t.more}</p></details>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default function About() {
  useReveal();
  const [prog, setProg] = useState(0);
  useEffect(() => {
    document.title = 'Giới thiệu bán đảo Sơn Trà · Đa dạng sinh học Sơn Trà';
    const on = () => { const h = document.documentElement; setProg(h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)); };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className="ab">
      <div className="ab-prog" style={{ transform: `scaleX(${prog})` }} aria-hidden="true" />
      <Hero />
      <SubNav />

      <section className="ab-sec">
        <Head id="tong-quan" eyebrow="Phần 1" title="Sơn Trà – Bán đảo xanh phía Đông thành phố" />
        <div className="ab-split">
          <div className="rv">
            <p>Sơn Trà là tên một bán đảo thuộc quận Sơn Trà, thành phố Đà Nẵng, có diện tích khoảng <b>4.370 ha</b>. Bán đảo nằm cách trung tâm thành phố khoảng 10 km về phía Đông Bắc với ba mặt giáp biển và một mặt giáp đất liền: phía Tây Bắc giáp vịnh Đà Nẵng, phía Đông Bắc và Đông Nam giáp biển Đông, phía Tây Nam tiếp giáp đất liền và cảng Sông Hàn.</p>
            <p>Bán đảo hình thành cách đây khoảng <b>2 tỷ năm</b> với kiểu địa hình đồi và núi thấp: dài 13 km, rộng 3 km, chu vi khoảng 60 km, chỗ rộng nhất 5 km, chỗ hẹp nhất khoảng 1,5 km. Sơn Trà không quá rộng, không quá cao nhưng đảm đương nhiều vai trò quan trọng trong tự nhiên và đời sống con người.</p>
          </div>
          <Fig n={1} cap="Toàn cảnh bán đảo Sơn Trà. Ảnh: Như Mai" />
        </div>
      </section>

      <section className="ab-sec">
        <Head id="lich-su" eyebrow="Hành trình chuyển mình" title="Từ đảo đến bán đảo" lead="Tương truyền, thuở xa xưa Sơn Trà là một hòn đảo gồm ba ngọn núi nhô cao." />
        <div className="flip-grid">
          {PEAKS.map((p, i) => <FlipCard key={p.name} front={p.name} sub={`Ngọn ${p.where}`} c={['#3f86c8', '#2f9a8f', '#b9783f'][i]}>{p.text}</FlipCard>)}
        </div>
        <div className="ab-split rev">
          <Fig n={2} cap="Bản đồ Bán đảo Sơn Trà. Nguồn: GreenViet" />
          <div className="rv">
            <p>Theo thời gian, dòng nước biển chảy từ Đông Bắc xuống đã tải theo phù sa sông Cu Đê bồi đắp dần thành doi đất cát nối liền đất liền với biển. Bán đảo Sơn Trà hình thành từ đó, với những nét đặc trưng mà không nơi nào khác có được.</p>
            <p>Cuộc chuyển mình ấy đem đảo núi Sơn Trà đến gần hơn với người dân bản xứ — nơi gắn kết độc đáo và hài hoà giữa màu xanh của rừng và biển, giữa đô thị và thiên nhiên, giữa hiện đại và truyền thống.</p>
          </div>
        </div>
        <Fig n={3} cap="Bán đảo Sơn Trà – nơi giao thoa giữa biển và núi. Ảnh: Lê Phước Chín" className="wide" />

        <h3 className="ab-h3 rv">Những cái tên theo thời gian</h3>
        <ol className="names">
          {NAMES.map((n, i) => (
            <Tilt as="li" key={n.name} className="name card rv" max={8} style={{ '--d': `${i * 90}ms` }}>
              <small>{n.era}</small><b>{n.name}</b><p>{n.text}</p>
            </Tilt>
          ))}
        </ol>

        <h3 className="ab-h3 rv">Rừng Sơn Trà – bốn mùa thay áo</h3>
        <p className="rv lead">Sơn Trà thuộc vùng khí hậu đồng bằng duyên hải và biển đảo; thời tiết quanh năm khá mát mẻ, trong lành. Mỗi mùa, cây rừng lại khoác một tấm áo màu sắc thú vị.</p>
        <div className="ab-split">
          <div className="seasons">
            {SEASONS.map((s, i) => <Tilt key={s.t} className="season rv" max={6} style={{ '--c': s.c, '--d': `${i * 90}ms` }}><b>{s.t}</b><span>{s.text}</span></Tilt>)}
          </div>
          <Fig n={4} cap="Đường lên Sơn Trà lúc giao mùa. Ảnh: Internet" />
        </div>
      </section>

      <section className="ab-sec">
        <Head id="vai-tro" eyebrow="Sơn Trà – bà mẹ thiên nhiên nuôi nấng Đà thành" title="Vai trò quan trọng của bán đảo" lead="Chọn một vai trò để xem chi tiết." />
        <Roles />
      </section>

      <section className="ab-sec">
        <Head id="da-dang" eyebrow="Phần 2" title="Đa dạng sinh học Khu Bảo tồn Thiên nhiên Bán đảo Sơn Trà" lead="Theo Báo cáo hiện trạng đa dạng sinh học tại Khu bảo tồn thiên nhiên Sơn Trà, thành phố Đà Nẵng, lần thứ ba (giai đoạn 2023 – 2025)." />
        <Biodiversity />
      </section>

      <section className="ab-sec">
        <Head id="loai" eyebrow="Gương mặt Sơn Trà" title="Một số loài đặc trưng" lead="Kéo, vuốt hoặc dùng phím mũi tên để duyệt qua các loài." />
        <Coverflow />
      </section>

      <section className="ab-sec">
        <Head id="bien" eyebrow="Dưới mặt nước" title="Hệ sinh thái ven biển Sơn Trà" lead="Theo nghiên cứu của Viện Hải dương học Nha Trang năm 2006, khu vực quanh bán đảo và vùng biển ven bờ Đà Nẵng có:" />
        <div className="sea">
          {SEA.map((s, i) => (
            <Tilt key={s.l} className="sea-i card rv" max={8} style={{ '--d': `${i * 80}ms` }}><b><CountUp to={s.v} suffix={s.s} /></b><span>{s.l}</span><small>{s.n}</small></Tilt>
          ))}
        </div>
        <p className="rv">Ngoài ra còn có 3 giống san hô mềm, 53 loài động vật thân mềm, 23 loài da gai kích thước lớn, 221 loài thực vật phù du… Rạn san hô và thảm cỏ biển là nơi cư trú, sinh đẻ, nuôi ấu trùng, con non của nhiều loài sinh vật biển có giá trị; giúp bảo vệ đa dạng sinh học, nguồn gen và đường bờ, đồng thời mở ra cơ hội phát triển du lịch lặn ngắm san hô.</p>
        <div className="ab-split rev">
          <Fig n={17} cap="Một rạn san hô ở Sơn Trà. Ảnh: Đào Định Công Trung" />
          <div className="rv">
            <h3>Khảo sát cá rạn san hô</h3>
            <ul className="ticks">
              <li>Tại 8 điểm rạn ven bờ ghi nhận <b>130 loài cá</b>; Bãi Bụt có nhiều loài nhất (63 loài, 25 họ, 44 giống).</li>
              <li>Các điểm rạn phía nam có mật độ nhóm cá cảnh và cá thực phẩm cao hơn phía bắc; Bãi Nồm có mật độ cao nhất, chủ yếu cá kích thước nhỏ (đặc biệt họ cá Thia). Hục Lỡ mật độ thấp nhất nhưng có nhiều cá lớn hơn 21 cm nhất.</li>
              <li>Mật độ các loài giá trị kinh tế cao (cá Mú, cá Hè, cá Hồng, cá Bò da…) rất thấp và vắng nhiều loài họ cá Bướm, cá Thiên thần — dấu hiệu nguồn lợi bị khai thác cạn kiệt và chất lượng rạn suy giảm.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="ab-sec">
        <Head id="nguy-co" eyebrow="Phần 3" title="Kho báu mong manh" lead="Thiên nhiên Sơn Trà ban tặng một kho báu độc đáo, đa dạng và đầy tiềm năng. Nhưng khi tiềm năng ấy bị lấy đi quá mức, chỉ vay mà không trả, kho báu sẽ không thể hồi phục. Dưới đây là những mối đe doạ đang tác động từng ngày." />
        <Threats />
        <p className="rv lead center-t">Tất cả những gì đã xảy ra cả trên cạn lẫn dưới nước đã làm kho báu Sơn Trà càng thêm mong manh. Rất cần tất cả chúng ta suy xét thấu đáo để cùng hành động vì sự phát triển bền vững.</p>
      </section>

      <section className="ab-sec ab-end">
        <Head id="ket" eyebrow="Lời kết" title="Cùng gìn giữ kho báu Sơn Trà" />
        <blockquote className="rv">Thiên nhiên Sơn Trà có nhiều nét độc đáo “có một không hai” trong cả nước và trên thế giới, đóng vai trò quan trọng về môi trường, an ninh, kinh tế và xã hội, góp phần giúp Đà Nẵng trở thành “thành phố đáng sống”. Đây cũng là “kho báu mong manh” dễ bị tác động nếu không có giải pháp phát triển bền vững thích hợp và sự đồng lòng, chung sức của những đứa con Đà thành.</blockquote>
        <div className="cta rv">
          <Tilt as={Link} to="/loai" className="cta-i card" max={9}><Ico n="list" size={26} /><b>Tra cứu danh lục loài</b><span>Hàng trăm loài đã ghi nhận</span></Tilt>
          <Tilt as={Link} to="/ban-do" className="cta-i card" max={9}><Ico n="map" size={26} /><b>Bản đồ ghi nhận</b><span>Nơi các loài được thấy</span></Tilt>
          <Tilt as={Link} to="/tham-quan" className="cta-i card" max={9}><Ico n="compass" size={26} /><b>Tham quan có trách nhiệm</b><span>Điểm dừng, tuyến, lưu ý</span></Tilt>
          <Tilt as={Link} to="/gui-ghi-nhan" className="cta-i card" max={9}><Ico n="plus" size={26} /><b>Gửi ghi nhận</b><span>Đóng góp quan sát của bạn</span></Tilt>
        </div>
        <details className="card pad rv src"><summary>Nguồn tham khảo</summary>
          <ul>{SOURCES.map((s) => <li key={s}>{s}</li>)}<li>Website: <a href="https://sontra.danang.vn/" target="_blank" rel="noopener noreferrer">sontra.danang.vn</a> · <a href="https://greenviet.org/" target="_blank" rel="noopener noreferrer">greenviet.org</a></li></ul>
          <p className="note">Ảnh và số liệu theo tài liệu “Giới thiệu về Bán đảo Sơn Trà”; tên tác giả ảnh ghi ở chú thích từng ảnh.</p>
        </details>
        <p className="tags rv">{['#sontra', '#tongquan', '#thiennhienSonTra', '#tainguyenthiennhien', '#dadangsinhhoc', '#danang'].map((t) => <span key={t}>{t}</span>)}</p>
      </section>
    </div>
  );
}
