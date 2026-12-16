import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { api, mediaUrl } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, PageHead } from '../ui.jsx';
import { GROUPS, GROUP, fmtWhen } from '../taxa.js';

const STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || 'https://map.qk4.baga.vn/styles/basic-preview/style.json';
const CENTER = [108.272, 16.118];
// Khung bán đảo Sơn Trà (Tây-Nam, Đông-Bắc): bản đồ luôn mở ở khung này.
const PENINSULA = [[108.19, 16.065], [108.345, 16.17]];
const BBOX = { lat: [15.95, 16.25], lng: [108.05, 108.45] };

// Lớp GeoJSON do máy chủ phát (BackEnd/data/geo). Nguồn là gói bàn giao (minh hoạ, chưa xác minh) nên MẶC ĐỊNH KHÔNG hiển thị:
// bản đồ chỉ vẽ dữ liệu thật (điểm ghi nhận từ File Data). Khi một lớp đã được Hạt Kiểm lâm / GreenViet xác nhận, thêm `verified: true`.
const ALL_LAYERS = [
  { id: 'ranh-gioi-kbt', label: 'Ranh giới khu bảo tồn (minh hoạ)', on: true, kind: 'line', color: '#4a9a5c', dash: [3, 2] },
  { id: 'phan-khu-nghiem-ngat', label: 'Phân khu bảo vệ nghiêm ngặt (minh hoạ)', on: false, kind: 'fill', color: '#c8574f' },
  { id: 'duong-dong-muc', label: 'Đường đồng mức (minh hoạ)', on: false, kind: 'line', color: '#a98f6a' },
  { id: 'tuyen-tham-quan', label: 'Tuyến tham quan', on: true, kind: 'line', color: '#e08a3c' },
  { id: 'diem-tham-quan', label: 'Điểm tham quan', on: true, kind: 'circle', color: '#e08a3c' },
  { id: 'khu-ngam-loai', label: 'Khu ngắm loài (minh hoạ)', on: false, kind: 'circle', color: '#8a6bb0' },
  { id: 'diem-ran', label: 'Điểm rạn san hô', on: false, kind: 'circle', color: '#e07a6d' },
  { id: 'dia-danh', label: 'Địa danh', on: false, kind: 'circle', color: '#6b7c8e' },
];
const OBS_LAYERS = ALL_LAYERS.filter((l) => l.verified);
// Bản đồ tham quan: tuyến, điểm tham quan và ranh giới (không vẽ điểm ghi nhận loài).
const TOUR_LAYERS = ALL_LAYERS.filter((l) => ['ranh-gioi-kbt', 'tuyen-tham-quan', 'diem-tham-quan', 'khu-ngam-loai', 'dia-danh'].includes(l.id)).map((l) => ({ ...l, on: ['ranh-gioi-kbt', 'tuyen-tham-quan', 'diem-tham-quan'].includes(l.id), label: l.label.replace(' (minh hoạ)', '') }));
const OPACITY_PROP = { line: 'line-opacity', fill: 'fill-opacity', circle: 'circle-opacity' };

const GROUP_COLOR_EXPR = ['match', ['get', 'group'], ...GROUPS.flatMap((g) => [g.value, g.color]), '#3f86c8'];

/** "16.1215, 108.2731" hoặc "16,1215 108,2731" (vĩ độ trước, kinh độ sau). */
function parseXY(t) {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(t.replace(/(\d),(\d)/g, '$1.$2').replace(/\s*[,;]\s*/, ' '));
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return { lat, lng, inside: lat >= BBOX.lat[0] && lat <= BBOX.lat[1] && lng >= BBOX.lng[0] && lng <= BBOX.lng[1] };
}
const fold = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

function popupNode(p, canEdit) {
  const d = document.createElement('div');
  d.className = 'pop-card';
  if (p.thumbUrl) { const i = document.createElement('img'); i.src = mediaUrl(p.thumbUrl); i.alt = ''; d.append(i); }
  const h = document.createElement('b'); h.textContent = p.name || ''; d.append(h);
  const e = document.createElement('em'); e.textContent = p.scientificName || ''; d.append(e);
  const m = document.createElement('span');
  m.textContent = [p.place, p.count ? `${p.count} cá thể` : '', fmtWhen(p)].filter(Boolean).join(' · ');
  d.append(m);
  const extra = [p.recordedBy ? `Người ghi: ${p.recordedBy}` : '', p.source ? `Nguồn: ${String(p.source).split(' – ')[0]}` : '', p.unc ? `Sai số vị trí ±${p.unc} m` : ''].filter(Boolean);
  if (extra.length) { const x = document.createElement('small'); x.textContent = extra.join(' · '); x.style.display = 'block'; d.append(x); }
  if (p.code) { const c = document.createElement('small'); c.style.display = 'block'; c.textContent = `Mã bản ghi: ${p.code}`; d.append(c); }
  const a = document.createElement('a'); a.href = `#/loai/${p.speciesId}`; a.textContent = 'Xem loài →'; d.append(a);
  if (canEdit && p.code) { const ed = document.createElement('a'); ed.href = `#/quan-tri?tab=data&q=${encodeURIComponent(p.code)}`; ed.textContent = 'Sửa bản ghi'; ed.style.marginLeft = '12px'; d.append(ed); }
  return d;
}
function featureNode(f) {
  const pr = f.properties || {};
  const d = document.createElement('div'); d.className = 'pop-card';
  const h = document.createElement('b'); h.textContent = pr.ten || pr.ma || 'Lớp bản đồ'; d.append(h);
  for (const k of ['mo_ta', 'thoi_diem', 'ban_kinh_m', 'cao_do_m']) if (pr[k]) {
    const s = document.createElement('span'); s.textContent = k === 'ban_kinh_m' ? `Bán kính ${pr[k]} m` : k === 'cao_do_m' ? `Độ cao ${pr[k]} m` : pr[k]; d.append(s);
  }
  return d;
}

export default function MapPage({ tour = false }) {
  const LAYERS = tour ? TOUR_LAYERS : OBS_LAYERS;
  const { user } = useAuth();
  const canEditRef = useRef(false);
  canEditRef.current = user?.role === 'ADMIN';
  const [sp, setSp] = useSearchParams();
  const group = sp.get('group') || '';
  const speciesId = sp.get('species') || '';
  const year = sp.get('year') || '';
  const res = useApi('/map/observations', { group, speciesId, year });
  const years = useMemo(() => Array.from({ length: new Date().getFullYear() - 2004 }, (_, i) => new Date().getFullYear() - i), []);
  const points = tour ? undefined : res.data?.points;
  // Nhóm / loài thật sự có điểm ghi nhận (không phụ thuộc bộ lọc đang chọn) — để bộ lọc, chú giải và ô tìm chỉ nêu những gì có trên bản đồ.
  const all = useApi('/map/observations');
  const present = useMemo(() => {
    const pts = all.data?.points;
    return pts ? { groups: new Set(pts.map((p) => p.species.group)), species: new Set(pts.map((p) => p.species.id)) } : null;
  }, [all.data]);
  const shownGroups = present ? GROUPS.filter((g) => present.groups.has(g.value)) : GROUPS;
  const withheld = res.data?.withheld;

  const el = useRef(null);
  const map = useRef(null);
  const wrap = useRef(null);
  const geo = useRef({});
  const [ready, setReady] = useState(false);
  const [mapErr, setMapErr] = useState(null);
  const [vis, setVis] = useState(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.on])));
  const [op, setOp] = useState(() => Object.fromEntries(LAYERS.map((l) => [l.id, 100])));
  const [fs, setFs] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);

  // ── Khởi tạo bản đồ + lớp ──
  useEffect(() => {
    let m;
    try {
      m = new maplibregl.Map({ container: el.current, style: STYLE_URL, center: CENTER, zoom: 11.6, bounds: PENINSULA, fitBoundsOptions: { padding: 20 }, attributionControl: { compact: true, customAttribution: '© OpenStreetMap contributors' } });
    } catch (e) { setMapErr(e); return undefined; }
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    m.on('error', () => {});
    m.on('load', async () => {
      for (const l of LAYERS) {
        try {
          const data = await api(`/map/layers/${l.id}`);
          geo.current[l.id] = data;
          m.addSource(`s-${l.id}`, { type: 'geojson', data });
          const layout = { visibility: l.on ? 'visible' : 'none' };
          if (l.kind === 'line') m.addLayer({ id: `ly-${l.id}`, type: 'line', source: `s-${l.id}`, layout, paint: { 'line-color': l.color, 'line-width': l.id === 'duong-dong-muc' ? 0.8 : 2.5, ...(l.dash ? { 'line-dasharray': l.dash } : {}) } });
          else if (l.kind === 'fill') m.addLayer({ id: `ly-${l.id}`, type: 'fill', source: `s-${l.id}`, layout, paint: { 'fill-color': l.color, 'fill-opacity': 0.18 } });
          else m.addLayer({ id: `ly-${l.id}`, type: 'circle', source: `s-${l.id}`, layout, paint: { 'circle-color': l.color, 'circle-radius': 6, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
          if (l.kind !== 'fill') m.on('click', `ly-${l.id}`, (e) => {
            new maplibregl.Popup({ offset: 8, maxWidth: '260px' }).setLngLat(e.lngLat).setDOMContent(featureNode(e.features[0])).addTo(m);
          });
        } catch { /* một lớp lỗi không làm hỏng cả bản đồ */ }
      }
      m.addSource('obs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 52, clusterMaxZoom: 18 });
      m.addLayer({ id: 'obs-cluster', type: 'circle', source: 'obs', filter: ['has', 'point_count'], paint: { 'circle-color': '#3f86c8', 'circle-opacity': 0.85, 'circle-radius': ['step', ['get', 'point_count'], 15, 20, 19, 80, 24], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      m.addLayer({ id: 'obs-count', type: 'symbol', source: 'obs', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#fff' } });
      m.addLayer({ id: 'obs-pt', type: 'circle', source: 'obs', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': GROUP_COLOR_EXPR, 'circle-radius': 6, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
      m.on('click', 'obs-cluster', async (e) => {
        const f = m.queryRenderedFeatures(e.point, { layers: ['obs-cluster'] })[0];
        const src = m.getSource('obs');
        const z = await src.getClusterExpansionZoom(f.properties.cluster_id);
        if (z <= 18 && m.getZoom() < 17.5) { m.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.5, 18) }); return; }
        // Các điểm trùng/gần như trùng toạ độ không tách ra được: liệt kê trong khung thông tin.
        const leaves = await src.getClusterLeaves(f.properties.cluster_id, 30, 0);
        const box = document.createElement('div');
        box.style.cssText = 'max-height:220px;overflow:auto;font-size:13px';
        const head = document.createElement('b'); head.textContent = `${f.properties.point_count} ghi nhận tại vị trí này`; box.appendChild(head);
        const ul = document.createElement('ul'); ul.style.cssText = 'margin:6px 0 0;padding-left:16px';
        for (const lf of leaves) { const li = document.createElement('li'); li.textContent = `${lf.properties.name}${lf.properties.dateLabel ? ` · ${lf.properties.dateLabel}` : ''}`; ul.appendChild(li); }
        box.appendChild(ul);
        new maplibregl.Popup({ offset: 12, maxWidth: '260px' }).setLngLat(f.geometry.coordinates).setDOMContent(box).addTo(m);
      });
      m.on('click', 'obs-pt', (e) => {
        new maplibregl.Popup({ offset: 8, maxWidth: '240px' }).setLngLat(e.features[0].geometry.coordinates).setDOMContent(popupNode(e.features[0].properties, canEditRef.current)).addTo(m);
      });
      for (const id of ['obs-cluster', 'obs-pt']) {
        m.on('mouseenter', id, () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', id, () => { m.getCanvas().style.cursor = ''; });
      }
      setReady(true);
    });
    return () => { m.remove(); map.current = null; };
  }, []);

  // ── Điểm ghi nhận: gom cụm ──
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !points) return;
    const features = points.map((p) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: { id: p.id, code: p.externalId || p.id, group: p.species.group, name: p.species.name, scientificName: p.species.scientificName, speciesId: p.species.id, thumbUrl: p.species.thumbUrl, place: p.place, count: p.count, observedAt: p.observedAt, dateLabel: p.dateLabel, recordedBy: p.recordedBy, coordSource: p.coordSource, unc: p.coordUncertaintyM, source: p.dataset?.name },
    }));
    m.getSource('obs').setData({ type: 'FeatureCollection', features });
  }, [points, ready]);

  // ── Lớp: bật tắt, độ trong suốt ──
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const l of LAYERS) {
      if (!m.getLayer(`ly-${l.id}`)) continue;
      m.setLayoutProperty(`ly-${l.id}`, 'visibility', vis[l.id] ? 'visible' : 'none');
      m.setPaintProperty(`ly-${l.id}`, OPACITY_PROP[l.kind], l.kind === 'fill' ? 0.18 * (op[l.id] / 100) : op[l.id] / 100);
    }
  }, [vis, op, ready]);

  // ── Toàn màn hình ──
  useEffect(() => {
    const m = map.current; if (m) setTimeout(() => { m.resize(); m.fitBounds(PENINSULA, { padding: 20, duration: 0 }); }, 80);
    const esc = (e) => { if (e.key === 'Escape') setFs(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [fs]);

  // ── Tìm kiếm: toạ độ, địa danh/điểm trên lớp, rồi tên loài ──
  const search = async (e) => {
    e.preventDefault();
    const t = q.trim(); if (!t) return;
    const m = map.current;
    const xy = parseXY(t);
    if (xy) {
      if (!xy.inside) { setHits([{ label: 'Toạ độ nằm ngoài vùng bán đảo Sơn Trà', none: true }]); return; }
      m.flyTo({ center: [xy.lng, xy.lat], zoom: 15 });
      new maplibregl.Marker({ color: '#e08a3c' }).setLngLat([xy.lng, xy.lat]).addTo(m);
      setHits(null); return;
    }
    const k = fold(t);
    const found = [];
    for (const l of LAYERS) for (const f of geo.current[l.id]?.features || []) {
      if (f.geometry?.type === 'Point' && fold(f.properties?.ten).includes(k)) found.push({ label: f.properties.ten, sub: l.label, center: f.geometry.coordinates });
    }
    let sps = [];
    try { const sq = (v) => fold(v).replace(/\s+/g, ''); const kq = sq(t);
      sps = (await api('/species', { q: t })).filter((x) => (!present || present.species.has(x.id)) && [x.name, x.scientificName, x.enName].some((n) => sq(n).includes(kq))).slice(0, 6); } catch { /* bỏ qua */ }
    setHits([...found.slice(0, 6), ...sps.map((s) => ({ label: s.name, sub: s.scientificName, species: s.id }))]);
    if (!found.length && !sps.length) setHits([{ label: 'Không tìm thấy', none: true }]);
  };
  const pick = (h) => {
    if (h.none) return;
    if (h.center) map.current.flyTo({ center: h.center, zoom: 15 });
    else { const n = new URLSearchParams(sp); n.set('species', h.species); setSp(n, { replace: true }); }
    setHits(null);
  };

  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const stamp = useMemo(() => new Date().toLocaleString('vi-VN'), [points]);

  return (
    <>
      <PageHead title={tour ? 'Bản đồ tham quan Sơn Trà' : 'Bản đồ ghi nhận'} lead={tour ? 'Tuyến tham quan, điểm dừng chân và các địa danh trên bán đảo. Bấm vào điểm để xem thông tin; vị trí mang tính tham khảo.' : 'Các điểm ghi nhận loài đã được xác thực trên bán đảo Sơn Trà.'} />
      <div className="map-layout">
        <aside className="map-side">
      {!tour && <div className="filters card pad">
        <label>Nhóm
          <select value={group} onChange={(e) => set('group', e.target.value)}>
            <option value="">Tất cả</option>
            {shownGroups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </label>
        <label>Năm
          <select value={year} onChange={(e) => set('year', e.target.value)}>
            <option value="">Tất cả</option>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <form className="search-map" onSubmit={search} role="search" style={{ flex: '2 1 260px', position: 'relative' }}>
          <label>Tìm trên bản đồ
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên loài, địa danh hoặc toạ độ 16.1215, 108.2731" />
          </label>
          {hits && (
            <ul className="hits card" role="listbox">
              {hits.map((h, i) => <li key={i}><button type="button" onClick={() => pick(h)} disabled={h.none}><b>{h.label}</b>{h.sub && <small> · {h.sub}</small>}</button></li>)}
            </ul>
          )}
        </form>
        {speciesId && <button type="button" className="btn alt" onClick={() => set('species', '')}>Bỏ lọc theo loài</button>}
        <span className="muted" aria-live="polite">{res.loading ? 'Đang tải…' : `${(points?.length ?? 0).toLocaleString('vi-VN')} điểm`}</span>
      </div>}
        {LAYERS.length > 0 && <details className="card pad side-details" open>
          <summary><h2>Lớp bản đồ</h2></summary>
          <div className="layer-list">
            {LAYERS.map((l) => (
              <label key={l.id}>
                <input type="checkbox" checked={vis[l.id]} onChange={(e) => setVis({ ...vis, [l.id]: e.target.checked })} />
                <span style={{ flex: 1 }}>{l.label}</span>
                <input type="range" min="10" max="100" value={op[l.id]} aria-label={`Độ trong suốt: ${l.label}`} onChange={(e) => setOp({ ...op, [l.id]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
          <p className="note">Lớp có chữ "minh hoạ" chưa phải ranh giới chính thức, đang chờ Hạt Kiểm lâm xác nhận. Đường bờ, đường giao thông: © OpenStreetMap contributors.</p>
        </details>}
        {!tour && <section className="card pad">
          <h2>Chú giải</h2>
          <ul className="legend">{shownGroups.map((g) => <li key={g.value}><i style={{ background: g.color }} />{g.label}</li>)}</ul>
          {withheld?.total > 0 && (
            <p className="notice" style={{ marginTop: 12 }}>
              {withheld.total.toLocaleString('vi-VN')} ghi nhận của các loài được bảo vệ không hiển thị vị trí để tránh bị săn bắt
              {Object.keys(withheld.byArea).length > 0 && <> (theo khu vực: {Object.entries(withheld.byArea).map(([a, n]) => `${a} ${n}`).join('; ')})</>}.
              {' '}{user ? <>Cán bộ cần xem có thể <Link to="/loai?redBook=any">gửi đề nghị theo từng loài</Link>.</> : <>Cán bộ có tài khoản <Link to="/gui-ghi-nhan">đăng nhập</Link> để gửi đề nghị xem.</>}
            </p>
          )}
        </section>}
        </aside>
        <div className="map-main">
      {!tour && res.error && <ErrorBox error={res.error} />}
      {mapErr && <ErrorBox error={new Error('Không khởi tạo được bản đồ (trình duyệt không hỗ trợ WebGL).')} />}
      <div className={`map-wrap ${fs ? 'fs' : ''}`} ref={wrap}>
        <div className="map-tools" style={{ marginBottom: 8 }}>
          <button type="button" className="btn sm alt" onClick={() => setFs((v) => !v)}>{fs ? 'Thu nhỏ (Esc)' : 'Toàn màn hình'}</button>
        </div>
        <div className="map-box" style={{ position: 'relative' }}>
          <div ref={el} className="map" role="application" aria-label="Bản đồ ghi nhận" />
          {res.data?.watermark && (
            <div className="watermark" aria-hidden="true">
              {Array.from({ length: 40 }, (_, i) => <span key={i}>{user?.name || 'tài khoản'} · {stamp}</span>)}
            </div>
          )}
        </div>
      </div>
      </div>
      </div>
    </>
  );
}
