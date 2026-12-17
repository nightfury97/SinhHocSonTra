import { useSearchParams } from 'react-router-dom';
import { PageHead } from '../ui.jsx';
import DataPanel, { OpenData } from './DataPage.jsx';
import LibraryPanel from './Library.jsx';

const TABS = [['du-lieu', 'Số liệu'], ['tai-lieu', 'Thư viện tài liệu']];

/** Một trang cho số liệu (tab Số liệu) và dữ liệu mở + thư viện tài liệu gốc (tab Thư viện tài liệu) (chuyển bằng tab, ?tab=tai-lieu). */
export default function DataHub() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'tai-lieu' ? 'tai-lieu' : 'du-lieu';
  return (
    <>
      <PageHead title="Dữ liệu" lead="Số liệu tổng hợp, bộ dữ liệu Darwin Core tải về, và thư viện tài liệu gốc về đa dạng sinh học Sơn Trà." />
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setSp(k === 'du-lieu' ? {} : { tab: k }, { replace: true })}>{l}</button>)}
      </div>
      <div style={{ display: 'grid', gap: 18 }}>{tab === 'tai-lieu' ? <><OpenData /><LibraryPanel /></> : <DataPanel />}</div>
    </>
  );
}
