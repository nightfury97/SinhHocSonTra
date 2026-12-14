import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, apiFile, download } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Async, Empty, PageHead } from '../ui.jsx';
import { DATASET_STATUS, FIELD_LABEL, POST_STATUS, USER_ROLE, fmtDate, isReviewer, isStaff } from '../taxa.js';

const useReload = () => { const [v, set] = useState(0); return [v, () => set((x) => x + 1)]; };
const Badge = ({ map, k }) => <span className={`badge ${map[k]?.[1]}`}>{map[k]?.[0] ?? k}</span>;

/** Chạy một thao tác ghi: báo lỗi chung ở đầu tab, xong thì tải lại danh sách. */
function useAct(reload) {
  const [err, setErr] = useState('');
  const run = async (fn) => { setErr(''); try { await fn(); reload(); } catch (x) { setErr(x.message); } };
  return [err, run];
}
const ask = (msg) => window.prompt(msg)?.trim() || null;

// ───────────── Tin bài ─────────────
function PostForm({ post, onDone }) {
  const [f, setF] = useState({ title: post?.title ?? '', summary: post?.summary ?? '', body: post?.body ?? '', scientific: post?.scientific ?? false });
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try { await api(post ? `/posts/${post.id}` : '/posts', { method: post ? 'PUT' : 'POST', body: f }); onDone(); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="card pad form" onSubmit={save}>
      <h3>{post ? 'Sửa bài' : 'Soạn bài mới'}</h3>
      <label>Tiêu đề<input required minLength={5} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label>Tóm tắt<textarea rows="2" maxLength={600} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
      <label>Nội dung (đoạn cách nhau bằng dòng trống)<textarea rows="8" required minLength={20} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
      <label className="row"><input type="checkbox" checked={f.scientific} onChange={(e) => setF({ ...f, scientific: e.target.checked })} /> Bài có nội dung khoa học (cần chuyên gia duyệt trước)</label>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="act"><button className="btn">Lưu nháp</button><button type="button" className="btn alt" onClick={onDone}>Huỷ</button></div>
    </form>
  );
}

function PostsTab({ user }) {
  const [v, reload] = useReload();
  const [err, run] = useAct(reload);
  const [edit, setEdit] = useState(null);
  const mine = useApi('/posts/manage', { scope: 'mine', v });
  const canQueue = ['EXPERT', 'ADMIN'].includes(user.role);
  const queue = useApi(canQueue ? '/posts/manage' : null, { scope: 'queue', v });
  const review = (p, approve) => run(async () => {
    const note = approve ? undefined : ask('Góp ý trả lại (bắt buộc):'); if (!approve && !note) return;
    await api(`/posts/${p.id}/review`, { method: 'POST', body: { approve, note } });
  });
  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}
      {edit ? <PostForm post={edit === 'new' ? null : edit} onDone={() => { setEdit(null); reload(); }} /> : <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setEdit('new')}>Soạn bài mới</button>}
      <h3>Bài của tôi</h3>
      <Async res={mine}>{(list) => list.length === 0 ? <Empty>Chưa có bài nào.</Empty> : (
        <ul className="feed">{list.map((p) => (
          <li key={p.id}><div><b>{p.title}</b>{p.reviewNote && <span>Góp ý: {p.reviewNote}</span>}</div><Badge map={POST_STATUS} k={p.status} />
            <div className="act">
              {['DRAFT', 'RETURNED'].includes(p.status) && <>
                <button className="btn sm alt" onClick={() => setEdit(p)}>Sửa</button>
                <button className="btn sm" onClick={() => run(() => api(`/posts/${p.id}/submit`, { method: 'POST' }))}>Gửi duyệt</button>
                <button className="btn sm alt" onClick={() => window.confirm('Xoá bài nháp này?') && run(() => api(`/posts/${p.id}`, { method: 'DELETE' }))}>Xoá</button>
              </>}
              {p.status === 'PUBLISHED' && <Link className="btn sm alt" to={`/tin-tuc/${p.slug}`}>Xem</Link>}
            </div></li>
        ))}</ul>
      )}</Async>
      {canQueue && <>
        <h3>Chờ duyệt / đã đăng</h3>
        <Async res={queue}>{(list) => list.length === 0 ? <Empty>Không có bài nào cần xử lý.</Empty> : (
          <ul className="feed">{list.map((p) => (
            <li key={p.id}><div><b>{p.title}</b><span>{p.author?.name} · {fmtDate(p.updatedAt)}{p.scientific ? ' · nội dung khoa học' : ''}</span></div><Badge map={POST_STATUS} k={p.status} />
              <div className="act">
                {p.authorId !== user.id && ['PENDING_EXPERT', 'PENDING_PUBLISH'].includes(p.status) && (p.status === 'PENDING_EXPERT' || user.role === 'ADMIN') && <>
                  <button className="btn sm" onClick={() => review(p, true)}>{p.status === 'PENDING_EXPERT' ? 'Duyệt chuyên môn' : 'Duyệt đăng'}</button>
                  <button className="btn sm alt" onClick={() => review(p, false)}>Trả lại</button>
                </>}
                {p.status === 'PUBLISHED' && user.role === 'ADMIN' && <button className="btn sm alt" onClick={() => { const note = ask('Lý do gỡ bài:'); note && run(() => api(`/posts/${p.id}/takedown`, { method: 'POST', body: { note } })); }}>Gỡ bài</button>}
              </div></li>
          ))}</ul>
        )}</Async>
      </>}
    </>
  );
}

// ───────────── Nhập dữ liệu + bộ dữ liệu ─────────────
function ImportWizard({ onDone }) {
  const [file, setFile] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [prev, setPrev] = useState(null);
  const [meta, setMeta] = useState({ code: '', name: '', publisher: '', license: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const check = async (f, map) => {
    setBusy(true); setErr(''); setDone('');
    try {
      const d = await apiFile('/datasets/template/preview', f, map ? { mapping: JSON.stringify(map) } : {});
      setPrev(d); setMapping(d.columns.map((c) => c.mappedTo));
    } catch (x) { setErr(x.message); setPrev(null); } finally { setBusy(false); }
  };
  const importNow = async () => {
    setBusy(true); setErr('');
    try {
      const r = await apiFile('/datasets/template/import', file, { ...meta, mapping: JSON.stringify(mapping) });
      setDone(`Đã nhập ${r.imported} bản ghi vào bộ "${r.dataset.name}". Bộ ở trạng thái chờ duyệt.`);
      setPrev(null); setFile(null); onDone();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const errCsv = () => {
    const rows = [['dong', 'cot', 'gia_tri', 'loi'], ...prev.errors.map((e) => [e.row, e.column, e.value, e.message])];
    const blob = new Blob(['﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'loi-nhap-lieu.csv' }); a.click();
  };
  return (
    <section className="card pad form">
      <h3>Nhập ghi nhận loài từ file</h3>
      <div className="act">
        <button type="button" className="btn alt sm" onClick={() => download('/datasets/template.xlsx', 'mau-nhap-ghi-nhan-loai.xlsx').catch((x) => setErr(x.message))}>Tải file mẫu (Excel)</button>
      </div>
      <label>Chọn file Excel (.xlsx) hoặc CSV
        <input type="file" accept=".xlsx,.csv,text/csv" onChange={(e) => { const f = e.target.files[0]; setFile(f || null); setPrev(null); if (f) check(f); }} />
      </label>
      {busy && <p className="muted" role="status">Đang xử lý…</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {done && <p className="okmsg" role="status">{done}</p>}
      {prev && (
        <>
          <p><b>{prev.summary.rows}</b> dòng · <b>{prev.summary.species}</b> loài · {prev.summary.from ?? '—'} đến {prev.summary.to ?? '—'} · <b>{prev.summary.withCoords}</b> có toạ độ{prev.summary.protectedRows > 0 && <> · <b>{prev.summary.protectedRows}</b> thuộc loài được bảo vệ (toạ độ chỉ người có quyền xem)</>}</p>
          <details open={prev.missingRequired.length > 0}>
            <summary>Ghép cột ({prev.columns.filter((c) => c.mappedTo).length}/{prev.columns.length} cột được nhận)</summary>
            <table><thead><tr><th>Cột trong file</th><th>Ghép với</th></tr></thead><tbody>
              {prev.columns.map((c, i) => (
                <tr key={i}><td>{c.header || <em>(trống)</em>}</td><td>
                  <select value={mapping?.[i] ?? ''} onChange={(e) => { const m = [...mapping]; m[i] = e.target.value || null; setMapping(m); }}>
                    <option value="">— bỏ qua —</option>
                    {prev.fields.map((f) => <option key={f.key} value={f.key}>{f.header}{f.required ? ' *' : ''}</option>)}
                  </select></td></tr>
              ))}</tbody></table>
            <button type="button" className="btn sm alt" onClick={() => check(file, mapping)}>Kiểm tra lại với cách ghép này</button>
          </details>
          {prev.missingRequired.length > 0 && <p className="err">Thiếu cột bắt buộc: {prev.missingRequired.join(', ')}</p>}
          {prev.errorCount > 0 && (
            <>
              <p className="err"><b>{prev.errorCount}</b> lỗi cần sửa trong file (hiện {prev.errors.length} lỗi đầu). <button type="button" className="linklike" onClick={errCsv}>Tải danh sách lỗi (CSV)</button></p>
              <div className="table-wrap"><table><thead><tr><th>Dòng</th><th>Cột</th><th>Giá trị</th><th>Lỗi</th></tr></thead><tbody>
                {prev.errors.slice(0, 50).map((e, i) => <tr key={i}><td>{e.row}</td><td>{e.column}</td><td>{e.value}</td><td>{e.message}</td></tr>)}</tbody></table></div>
            </>
          )}
          {prev.warningCount > 0 && <p className="note">{prev.warningCount} cảnh báo (không chặn nhập): {prev.warnings.slice(0, 3).map((w) => `dòng ${w.row} ${w.column}: ${w.message}`).join('; ')}</p>}
          {prev.sample.length > 0 && (
            <details><summary>Xem trước {prev.sample.length} dòng đầu sẽ được lưu</summary>
              <div className="table-wrap"><table><thead><tr><th>Dòng</th><th>Loài</th><th>Ngày</th><th>Khu vực</th><th>Số lượng</th></tr></thead><tbody>
                {prev.sample.map((s) => <tr key={s.row}><td>{s.row}</td><td><em className="sci">{s.species}</em></td><td>{s.date}</td><td>{s.area}</td><td>{s.count ?? ''}</td></tr>)}</tbody></table></div>
            </details>
          )}
          {prev.canImport && (
            <fieldset className="form" style={{ border: 0, padding: 0 }}>
              <div className="two">
                <label>Mã bộ dữ liệu (chữ thường, số, dấu -)<input value={meta.code} pattern="[a-z0-9-]+" minLength={2} onChange={(e) => setMeta({ ...meta, code: e.target.value })} /></label>
                <label>Tên bộ dữ liệu<input value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} /></label>
              </div>
              <div className="two">
                <label>Đơn vị cung cấp<input value={meta.publisher} onChange={(e) => setMeta({ ...meta, publisher: e.target.value })} /></label>
                <label>Giấy phép sử dụng<input value={meta.license} placeholder="VD: CC BY 4.0" onChange={(e) => setMeta({ ...meta, license: e.target.value })} /></label>
              </div>
              <button type="button" className="btn" disabled={busy || !meta.code || !meta.name} onClick={importNow}>Nhập {prev.summary.rows} dòng và gửi duyệt</button>
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}

function DatasetsTab({ user }) {
  const [v, reload] = useReload();
  const [err, run] = useAct(reload);
  const list = useApi('/datasets', { v });
  const writer = ['ADMIN', 'RANGER', 'EDITOR'].includes(user.role);
  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}
      {writer && <ImportWizard onDone={reload} />}
      <h3>Các bộ dữ liệu</h3>
      <Async res={list}>{(items) => (
        <div className="table-wrap"><table><thead><tr><th>Bộ dữ liệu</th><th>Bản ghi</th><th>Trạng thái</th><th></th></tr></thead><tbody>
          {items.map((d) => (
            <tr key={d.id}>
              <td><b>{d.name}</b><br /><small className="muted">{d.code} · {d.importedBy?.name ?? '—'} · {fmtDate(d.importedAt)}{d.reviewNote ? ` · Góp ý: ${d.reviewNote}` : ''}</small></td>
              <td>{d._count.observations + d._count.surveys}</td>
              <td><Badge map={DATASET_STATUS} k={d.status} /></td>
              <td className="act">
                {d.status === 'PENDING' && isReviewer(user) && d.importedById !== user.id && <>
                  <button className="btn sm" onClick={() => run(() => api(`/datasets/${d.id}/review`, { method: 'POST', body: { action: 'publish' } }))}>Công bố</button>
                  <button className="btn sm alt" onClick={() => { const note = ask('Góp ý trả lại (bắt buộc):'); note && run(() => api(`/datasets/${d.id}/review`, { method: 'POST', body: { action: 'return', note } })); }}>Trả lại</button>
                </>}
                {['DRAFT', 'RETURNED'].includes(d.status) && (d.importedById === user.id || user.role === 'ADMIN') && writer && <button className="btn sm" onClick={() => run(() => api(`/datasets/${d.id}/submit`, { method: 'POST' }))}>Gửi duyệt lại</button>}
                {user.role === 'ADMIN' && d.status === 'ARCHIVED' && <button className="btn sm alt" onClick={() => run(() => api(`/datasets/${d.id}/restore`, { method: 'POST' }))}>Khôi phục</button>}
                {user.role === 'ADMIN' && <button className="btn sm alt" onClick={() => window.confirm(d.status === 'ARCHIVED' ? 'Xoá hẳn bộ dữ liệu và toàn bộ bản ghi của nó?' : 'Lưu trữ bộ dữ liệu này (ẩn khỏi khách, khôi phục được)?') && run(() => api(`/datasets/${d.id}`, { method: 'DELETE' }))}>{d.status === 'ARCHIVED' ? 'Xoá hẳn' : 'Lưu trữ'}</button>}
              </td>
            </tr>
          ))}</tbody></table></div>
      )}</Async>
    </>
  );
}

// ───────────── Phiếu sửa hồ sơ ─────────────
const show = (v) => (Array.isArray(v) ? v.join('; ') : v == null || v === '' ? '(trống)' : String(v));
function ProposalsTab({ user }) {
  const [v, reload] = useReload();
  const [err, run] = useAct(reload);
  const reviewer = ['ADMIN', 'RANGER', 'EXPERT'].includes(user.role);
  const pending = useApi(reviewer ? '/proposals' : null, { scope: 'pending', v });
  const mine = useApi('/proposals', { scope: 'mine', v });
  const Row = ({ p, canDecide }) => (
    <li key={p.id} style={{ alignItems: 'flex-start' }}>
      <div>
        <Link to={`/loai/${p.species.id}`}><b>{p.species.name}</b></Link>
        <span>{p.author?.name} · {fmtDate(p.createdAt)} · {p.reason}</span>
        <div className="diff">{Object.entries(p.changes).map(([k, c]) => <div key={k}><b>{FIELD_LABEL[k] || k}:</b> <del>{show(c.from)}</del> → <ins>{show(c.to)}</ins></div>)}</div>
        {p.decisionNote && <span>Góp ý: {p.decisionNote}</span>}
      </div>
      <span className={`badge ${{ PENDING: 'st-amber', APPROVED: 'st-green', REJECTED: 'st-red' }[p.status]}`}>{{ PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' }[p.status]}</span>
      {canDecide && p.status === 'PENDING' && p.author?.id !== user.id && (
        <div className="act">
          <button className="btn sm" onClick={() => run(() => api(`/proposals/${p.id}/decide`, { method: 'POST', body: { approve: true } }))}>Duyệt</button>
          <button className="btn sm alt" onClick={() => { const note = ask('Lý do từ chối (bắt buộc):'); note && run(() => api(`/proposals/${p.id}/decide`, { method: 'POST', body: { approve: false, note } })); }}>Từ chối</button>
        </div>
      )}
    </li>
  );
  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="note">Để gửi phiếu, mở trang một loài trong <Link to="/loai">Danh lục loài</Link> và chọn "Đề xuất sửa hồ sơ".</p>
      {reviewer && <><h3>Phiếu chờ duyệt</h3><Async res={pending}>{(l) => l.length === 0 ? <Empty>Không có phiếu nào chờ duyệt.</Empty> : <ul className="feed">{l.map((p) => <Row key={p.id} p={p} canDecide />)}</ul>}</Async></>}
      <h3>Phiếu của tôi</h3>
      <Async res={mine}>{(l) => l.length === 0 ? <Empty>Bạn chưa gửi phiếu nào.</Empty> : <ul className="feed">{l.map((p) => <Row key={p.id} p={p} />)}</ul>}</Async>
    </>
  );
}

// ───────────── Toạ độ loài ─────────────
const GRANT = { PENDING: ['Chờ duyệt', 'st-amber'], APPROVED: ['Đang có hiệu lực', 'st-green'], REJECTED: ['Từ chối', 'st-red'], REVOKED: ['Đã thu hồi', 'st-dark'] };
function CoordsTab({ user }) {
  const [v, reload] = useReload();
  const [err, run] = useAct(reload);
  const approver = ['ADMIN', 'RANGER'].includes(user.role);
  const all = useApi(approver ? '/coords/requests' : null, { scope: 'all', v });
  const mine = useApi('/coords/requests', { scope: 'mine', v });
  const audit = useApi(approver ? '/coords/audit' : null, { v });
  const now = Date.now();
  const active = (g) => g.status === 'APPROVED' && new Date(g.expiresAt).getTime() > now;
  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="note">Loài mức 1 (bị săn bắt, buôn bán): chỉ Kiểm lâm xem được toạ độ, không cấp theo đề nghị. Loài mức 2: cấp theo từng loài, có thời hạn, người khác duyệt. Mọi lượt xem đều ghi nhật ký.</p>
      {approver && <>
        <h3>Đề nghị chờ duyệt và quyền đang hiệu lực</h3>
        <Async res={all}>{(l) => {
          const rows = l.filter((g) => g.status === 'PENDING' || active(g));
          return rows.length === 0 ? <Empty>Không có đề nghị nào.</Empty> : (
            <ul className="feed">{rows.map((g) => (
              <li key={g.id} style={{ alignItems: 'flex-start' }}>
                <div><b>{g.user.name}</b> <span>({USER_ROLE[g.user.role]}) → <Link to={`/loai/${g.species.id}`}>{g.species.name}</Link></span><span>{g.purpose}</span>{g.expiresAt && <span>Hết hạn {fmtDate(g.expiresAt)}</span>}</div>
                <Badge map={GRANT} k={g.status} />
                <div className="act">
                  {g.status === 'PENDING' && g.user.id !== user.id && <>
                    <button className="btn sm" onClick={() => { const d = window.prompt('Cấp trong bao nhiêu ngày? (tối đa 90)', '30'); d && run(() => api(`/coords/requests/${g.id}/decide`, { method: 'POST', body: { approve: true, days: Number(d) } })); }}>Duyệt</button>
                    <button className="btn sm alt" onClick={() => { const note = ask('Lý do từ chối (bắt buộc):'); note && run(() => api(`/coords/requests/${g.id}/decide`, { method: 'POST', body: { approve: false, note } })); }}>Từ chối</button>
                  </>}
                  {active(g) && <button className="btn sm alt" onClick={() => run(() => api(`/coords/requests/${g.id}/revoke`, { method: 'POST' }))}>Thu hồi</button>}
                </div>
              </li>
            ))}</ul>
          );
        }}</Async>
        <h3>Lượt xem toạ độ được bảo vệ (7 ngày)</h3>
        <Async res={audit}>{(a) => a.users.length === 0 ? <Empty>Chưa có lượt xem nào.</Empty> : (
          <div className="table-wrap"><table><thead><tr><th>Tài khoản</th><th>Vai trò</th><th>24 giờ</th><th>7 ngày</th><th>Số điểm</th><th></th></tr></thead><tbody>
            {a.users.map((u) => <tr key={u.userId ?? 'x'}><td>{u.name}</td><td>{USER_ROLE[u.role] ?? u.role}</td><td>{u.day}</td><td>{u.week}</td><td>{u.points}</td><td>{u.suspicious && <span className="badge st-red">Bất thường (&gt;{a.alertPerDay}/ngày)</span>}</td></tr>)}</tbody></table></div>
        )}</Async>
      </>}
      <h3>Đề nghị của tôi</h3>
      <Async res={mine}>{(l) => l.length === 0 ? <Empty>Bạn chưa gửi đề nghị nào. Mở trang một loài mức 2 (VD loài trong Sách Đỏ) để gửi.</Empty> : (
        <ul className="feed">{l.map((g) => <li key={g.id}><div><Link to={`/loai/${g.species.id}`}><b>{g.species.name}</b></Link><span>{g.purpose}{g.decisionNote ? ` · Góp ý: ${g.decisionNote}` : ''}</span></div><Badge map={GRANT} k={g.status} />{g.expiresAt && <time>đến {fmtDate(g.expiresAt)}</time>}</li>)}</ul>
      )}</Async>
    </>
  );
}

const TABS = [
  ['posts', 'Tin bài', PostsTab],
  ['data', 'Nhập dữ liệu', DatasetsTab],
  ['prop', 'Phiếu sửa hồ sơ', ProposalsTab],
  ['coords', 'Toạ độ loài', CoordsTab],
];

export default function Manage() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState('posts');
  if (!ready) return null;
  if (!isStaff(user)) return <><PageHead title="Quản lý" /><Empty>Trang dành cho cán bộ có tài khoản. <Link to="/gui-ghi-nhan">Đăng nhập</Link></Empty></>;
  const Cur = TABS.find((t) => t[0] === tab)[2];
  return (
    <>
      <PageHead title="Quản lý" lead={`Xin chào ${user.name} · ${USER_ROLE[user.role]}`} />
      <div className="tabs" role="tablist">{TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div>
      <div style={{ display: 'grid', gap: 14 }}><Cur user={user} /></div>
    </>
  );
}
