import { useApi } from '../useApi.js';
import { mediaUrl } from '../api.js';
import { Async, BarList, Columns, PageHead } from '../ui.jsx';
import { GROUPS, STATUS } from '../taxa.js';
import { SourcesSection } from './Records.jsx';

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
const STATUS_ORDER = ['CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE', 'HERITAGE'];
const LEVEL = { GOOD: 'Tốt', GOOD_2: 'Khá tốt', FAIR: 'Trung bình', POOR: 'Kém' };

export default function DataPage() {
  const charts = useApi('/dashboard/charts');
  const env = useApi('/dashboard/env-stations');
  const sets = useApi('/datasets/public');

  return (
    <>
      <PageHead title="Số liệu và dữ liệu mở" lead="Tổng hợp từ các ghi nhận đã xác thực. Số bản ghi phản ánh công sức khảo sát, không phải độ phong phú của loài." />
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
              <h2>Ghi nhận theo tháng</h2>
              <Columns cols={MONTHS.map((l, i) => ({ label: l, parts: [{ key: 'm', value: c.observationsByMonth.find((m) => m.month === i + 1)?.count || 0, color: 'var(--blue)' }] }))} />
            </section>
            <section className="card pad">
              <h2>Số loài theo mức bảo tồn</h2>
              <BarList rows={[...c.speciesByStatus].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)).map((s) => ({ label: s.status === 'HERITAGE' ? 'Cây di sản' : `${s.status} · ${STATUS[s.status]?.label || ''}`, value: s.count, color: STATUS[s.status]?.threatened ? 'var(--red)' : undefined }))} />
            </section>
            <section className="card pad">
              <h2>Các họ nhiều loài nhất</h2>
              <BarList rows={c.topFamilies.map((f) => ({ label: f.family, value: f.count }))} />
            </section>
          </div>
        </>
      )}</Async>
      <section className="card pad">
        <h2>Dữ liệu mở</h2>
        <p>Tệp <b>Darwin Core</b> (CSV) gồm các ghi nhận đã xác thực của các bộ dữ liệu đã công bố, dùng được với GBIF và các công cụ sinh học. Toạ độ của loài được bảo vệ luôn bị bỏ, chỉ ghi khu vực.</p>
        <p><a className="btn" href={mediaUrl('/api/export/darwin-core.csv')} download>Tải Darwin Core (CSV)</a></p>
        <Async res={sets}>{(list) => list.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>Bộ dữ liệu</th><th>Đơn vị cung cấp</th><th>Giấy phép</th><th>Bản ghi</th></tr></thead>
            <tbody>{list.map((d) => <tr key={d.id}><td>{d.name}</td><td>{d.publisher || '—'}</td><td>{d.license || 'Chưa có thông tin'}</td><td>{d._count.observations + d._count.surveys}</td></tr>)}</tbody>
          </table></div>
        )}</Async>
      </section>
      <SourcesSection />
      <Async res={env}>{(list) => list.length > 0 && (
        <section className="card pad">
          <h2>Giám sát môi trường</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Trạm</th><th>Loại</th><th>Chỉ số</th><th>Đánh giá</th></tr></thead>
              <tbody>{list.map((s) => (
                <tr key={s.id}><td>{s.name}</td><td>{{ WATER: 'Nước', AIR: 'Không khí', SOIL: 'Đất' }[s.type] || s.type}</td><td>{s.metric}</td><td>{LEVEL[s.level] || s.level} ({s.rating} điểm)</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}</Async>
    </>
  );
}
