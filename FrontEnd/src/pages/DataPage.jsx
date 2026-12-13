import { useApi } from '../useApi.js';
import { Async, BarList, Columns, PageHead } from '../ui.jsx';
import { GROUPS, STATUS } from '../taxa.js';

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
const LEVEL = { GOOD: 'Tốt', GOOD_2: 'Khá tốt', FAIR: 'Trung bình', POOR: 'Kém' };

export default function DataPage() {
  const charts = useApi('/dashboard/charts');
  const env = useApi('/dashboard/env-stations');

  return (
    <>
      <PageHead title="Số liệu" lead="Tổng hợp từ các ghi nhận đã xác thực. Số bản ghi phản ánh công sức khảo sát, không phải độ phong phú của loài." />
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
              <BarList rows={c.speciesByStatus.map((s) => ({ label: s.status === 'HERITAGE' ? 'Cây di sản' : `${s.status} · ${STATUS[s.status]?.label || ''}`, value: s.count, color: STATUS[s.status]?.threatened ? 'var(--red)' : undefined }))} />
            </section>
            <section className="card pad">
              <h2>Các họ nhiều loài nhất</h2>
              <BarList rows={c.topFamilies.map((f) => ({ label: f.family, value: f.count }))} />
            </section>
          </div>
        </>
      )}</Async>
      <Async res={env}>{(list) => list.length > 0 && (
        <section className="card pad">
          <h2>Giám sát môi trường</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Trạm</th><th>Loại</th><th>Chỉ số</th><th>Đánh giá</th></tr></thead>
              <tbody>{list.map((s) => (
                <tr key={s.id}><td>{s.name}</td><td>{{ WATER: 'Nước', AIR: 'Không khí', SOIL: 'Đất' }[s.type] || s.type}</td><td>{s.metric}</td><td>{s.rating} · {LEVEL[s.level] || s.level}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}</Async>
    </>
  );
}
