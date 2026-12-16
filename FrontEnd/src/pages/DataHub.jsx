import { useSearchParams } from 'react-router-dom';
import { PageHead } from '../ui.jsx';
import DataPanel from './DataPage.jsx';
import LibraryPanel from './Library.jsx';

const TABS = [['du-lieu', 'Dữ liệu mở'], ['tai-lieu', 'Thư viện tài liệu']];

/** Một trang cho cả số liệu/dữ liệu mở và thư viện tài liệu gốc (chuyển bằng tab, ?tab=tai-lieu). */
export default function DataHub() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'tai-lieu' ? 'tai-lieu' : 'du-lieu';
  return (
    <>
      <PageHead title="Dữ liệu và tài liệu" lead="Số liệu tổng hợp, bộ dữ liệu Darwin Core tải về, và thư viện tài liệu gốc về đa dạng sinh học Sơn Trà." />
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setSp(k === 'du-lieu' ? {} : { tab: k }, { replace: true })}>{l}</button>)}
      </div>
      <div style={{ display: 'grid', gap: 18 }}>{tab === 'tai-lieu' ? <LibraryPanel /> : <DataPanel />}</div>
    </>
  );
}
