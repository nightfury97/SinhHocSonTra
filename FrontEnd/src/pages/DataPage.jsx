import { useApi } from '../useApi.js';
import { mediaUrl } from '../api.js';
import { Async, BarList, Columns } from '../ui.jsx';
import { GROUPS, STATUS } from '../taxa.js';
import { SourcesSection } from './Records.jsx';

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

/** Lịch mùa vụ sinh học: số loài ra hoa, ra quả, dễ ghi nhận theo tháng (theo đặc điểm sinh học của loài, không theo thời gian điều tra). */
function Phenology() {
  const res = useApi('/dashboard/phenology');
  return (
    <Async res={res}>{(d) => (
      <section className="card pad">
        <h2>Lịch mùa vụ sinh học của loài</h2>
        {d.speciesWithData === 0 ? (
          <p className="note">Chưa có dữ liệu mùa vụ. Mục này tính theo đặc điểm sinh học của loài (tháng ra hoa, ra quả, tháng dễ gặp), do chuyên gia nhập vào hồ sơ từng loài; không tính theo thời gian điều tra.</p>
        ) : (
          <>
            <p className="note">Theo đặc điểm sinh học của {d.speciesWithData} loài đã có dữ liệu mùa vụ (không phải thời gian điều tra).</p>
            <Columns cols={d.months.map((m) => ({ label: MONTHS[m.month - 1], parts: [{ key: 'f', value: m.flower, color: '#d9668a' }, { key: 'q', value: m.fruit, color: '#e0a526' }, { key: 'b', value: m.best, color: '#4a9a5c' }] }))} />
            <ul className="legend"><li><i style={{ background: '#d9668a' }} />Ra hoa</li><li><i style={{ background: '#e0a526' }} />Ra quả</li><li><i style={{ background: '#4a9a5c' }} />Dễ gặp, dễ quan sát</li></ul>
          </>
        )}
      </section>
    )}</Async>
  );
}
const STATUS_ORDER = ['CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE', 'HERITAGE'];
const LEVEL = { GOOD: 'Tốt', GOOD_2: 'Khá tốt', FAIR: 'Trung bình', POOR: 'Kém' };

/** Dữ liệu mở: tải Darwin Core và danh sách bộ dữ liệu đã công bố (hiện ở tab Thư viện tài liệu). */
export function OpenData() {
  const sets = useApi('/datasets/public');
  return (
    <section className="card pad">
        <h2>Dữ liệu mở</h2>
        <p>Tệp <b>Darwin Core</b> (CSV) gồm các ghi nhận đã xác thực của các bộ dữ liệu đã công bố, dùng được với GBIF và các công cụ sinh học. Toạ độ của loài được bảo vệ luôn bị bỏ, chỉ ghi khu vực.</p>
        <p><a className="btn" href={mediaUrl('/api/export/darwin-core.csv')} download>Tải Darwin Core (CSV)</a></p>
        <Async res={sets}>{(list) => list.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>Bộ dữ liệu</th><th>Đơn vị cung cấp</th><th>Bản ghi</th></tr></thead>
            <tbody>{list.map((d) => <tr key={d.id}><td>{d.name}</td><td>{d.publisher || '—'}</td><td>{d._count.observations + d._count.surveys}</td></tr>)}</tbody>
          </table></div>
        )}</Async>
      </section>
  );
}

export default function DataPanel() {
  const charts = useApi('/dashboard/charts');
  const env = useApi('/dashboard/env-stations');

  return (
    <>
      <p className="lead">Tổng hợp từ các ghi nhận đã xác thực. Số bản ghi phản ánh công sức khảo sát, không phải độ phong phú của loài.</p>
      <Async res={charts}>{(c) => (
        <>
          <ul className="legend">{GROUPS.map((g) => <li key={g.value}><i style={{ background: g.color }} />{g.label}</li>)}</ul>
          <div className="g2">
            <section className="card pad">
              <h2>Ghi nhận theo năm</h2>
              <Columns cols={c.observationsByYear.map((y) => ({
                label: String(y.year),
                parts: GROUPS.map((g) => ({ key: g.value, value: y.groups[g.value] || 0, color: g.color })),
              }))} />
            </section>
            <section className="card pad">
              <h2>Số loài theo mức IUCN</h2>
              <BarList rows={[...c.speciesByStatus].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)).map((s) => ({ label: s.status === 'HERITAGE' ? 'Cây di sản' : `${s.status} · ${STATUS[s.status]?.label || ''}`, value: s.count, color: STATUS[s.status]?.threatened ? 'var(--red)' : undefined }))} />
            </section>
            <section className="card pad">
              <h2>Các họ nhiều loài nhất</h2>
              <BarList rows={c.topFamilies.map((f) => ({ label: f.family, value: f.count }))} />
            </section>
            <Async res={env}>{(list) => list.length > 0 && (
              <section className="card pad">
                <h2>Giám sát môi trường</h2>
                <ul className="env-list">{list.map((s) => (
                  <li key={s.id}>
                    <div><b>{s.name}</b><small>{{ WATER: 'Nước', AIR: 'Không khí', SOIL: 'Đất' }[s.type] || s.type} · {s.metric}</small></div>
                    <span className="env-score" title={`${s.score} điểm`}><b>{s.score}</b><small>{LEVEL[s.level] || s.level}</small></span>
                  </li>
                ))}</ul>
              </section>
            )}</Async>
          </div>
        </>
      )}</Async>
      <Phenology />
      <SourcesSection />
    </>
  );
}
