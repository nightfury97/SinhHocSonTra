import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { mediaUrl } from '../api.js';
import { ErrorBox, PageHead } from '../ui.jsx';
import { GROUPS, GROUP, STATUS, fmtDate } from '../taxa.js';

const STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || 'https://map.qk4.baga.vn/styles/basic-preview/style.json';
const CENTER = [108.272, 16.118];

export default function MapPage() {
  const { user } = useAuth();
  const [sp, setSp] = useSearchParams();
  const group = sp.get('group') || '';
  const speciesId = sp.get('species') || '';
  const year = sp.get('year') || '';
  const res = useApi('/map/observations', { group, speciesId, year });
  const years = useMemo(() => Array.from({ length: new Date().getFullYear() - 2004 }, (_, i) => new Date().getFullYear() - i), []);

  // Chính sách bảo vệ loài nhạy cảm: người xem công khai không thấy điểm của loài bị đe doạ.
  const canSeeAll = user && (user.role === 'ADMIN' || user.role === 'RANGER');
  const { points, hidden } = useMemo(() => {
    const all = (res.data || []).filter((p) => p.lat != null && p.lng != null);
    if (canSeeAll) return { points: all, hidden: 0 };
    const vis = all.filter((p) => !STATUS[p.species?.status]?.threatened);
    return { points: vis, hidden: all.length - vis.length };
  }, [res.data, canSeeAll]);

  const el = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const [mapErr, setMapErr] = useState(null);

  useEffect(() => {
    try {
      map.current = new maplibregl.Map({ container: el.current, style: STYLE_URL, center: CENTER, zoom: 11.6, attributionControl: { compact: true } });
      map.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.current.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    } catch (e) { setMapErr(e); }
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((x) => x.remove());
    markers.current = points.map((p) => {
      const dot = document.createElement('span');
      dot.className = 'pin';
      dot.style.background = GROUP[p.species?.group]?.color || '#0f6abe';
      const pop = new maplibregl.Popup({ offset: 10, maxWidth: '240px' }).setDOMContent(popupNode(p));
      return new maplibregl.Marker({ element: dot }).setLngLat([p.lng, p.lat]).setPopup(pop).addTo(m);
    });
    if (points.length) {
      const b = new maplibregl.LngLatBounds();
      points.forEach((p) => b.extend([p.lng, p.lat]));
      m.fitBounds(b, { padding: 50, maxZoom: 14, duration: 400 });
    }
  }, [points]);

  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };

  return (
    <>
      <PageHead title="Bản đồ ghi nhận" lead="Các điểm ghi nhận loài đã được xác thực trên bán đảo Sơn Trà." />
      <div className="filters card pad">
        <label>Nhóm
          <select value={group} onChange={(e) => set('group', e.target.value)}>
            <option value="">Tất cả</option>
            {GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </label>
        <label>Năm
          <select value={year} onChange={(e) => set('year', e.target.value)}>
            <option value="">Tất cả</option>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        {speciesId && <button type="button" className="btn alt" onClick={() => set('species', '')}>Bỏ lọc theo loài</button>}
        <span className="muted" aria-live="polite">{res.loading ? 'Đang tải…' : `${points.length.toLocaleString('vi-VN')} điểm`}</span>
      </div>
      {res.error && <ErrorBox error={res.error} />}
      {mapErr && <ErrorBox error={new Error('Không khởi tạo được bản đồ (trình duyệt không hỗ trợ WebGL).')} />}
      <div className="map-box"><div ref={el} className="map" role="application" aria-label="Bản đồ ghi nhận" /></div>
      <ul className="legend">{GROUPS.map((g) => <li key={g.value}><i style={{ background: g.color }} />{g.label}</li>)}</ul>
      {hidden > 0 && <p className="note">Vị trí của {hidden.toLocaleString('vi-VN')} ghi nhận thuộc loài bị đe doạ được ẩn để bảo vệ loài khỏi săn bắt. Cán bộ có tài khoản <Link to="/gui-ghi-nhan">đăng nhập</Link> để xem.</p>}
    </>
  );
}

function popupNode(p) {
  const d = document.createElement('div');
  d.className = 'pop-card';
  const s = p.species || {};
  if (s.thumbUrl) { const i = document.createElement('img'); i.src = mediaUrl(s.thumbUrl); i.alt = ''; d.append(i); }
  const h = document.createElement('b'); h.textContent = s.name || ''; d.append(h);
  const e = document.createElement('em'); e.textContent = s.scientificName || ''; d.append(e);
  const m = document.createElement('span');
  m.textContent = [p.place, p.count ? `${p.count} cá thể` : '', fmtDate(p.observedAt)].filter(Boolean).join(' · ');
  d.append(m);
  const a = document.createElement('a'); a.href = `#/loai/${s.id}`; a.textContent = 'Xem loài →'; d.append(a);
  return d;
}
