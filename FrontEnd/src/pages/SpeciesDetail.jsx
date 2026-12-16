import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, mediaUrl } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Async, Columns, StatusBadge, SpeciesCard, Ico, NO_IMAGE } from '../ui.jsx';
import { FIELD_LABEL, GROUP, RECORD, ROLE_TAG, STATUS, isStaff, fmtWhen } from '../taxa.js';
import { SpeciesRecords, SpeciesDocuments } from './Records.jsx';

const EDIT_FIELDS = ['name', 'enName', 'synonyms', 'description', 'habitat', 'identification', 'ecology', 'uses', 'visitNote', 'populationLabel', 'flowerMonths', 'fruitMonths', 'bestMonths'];
const LONG = new Set(['synonyms', 'description', 'habitat', 'identification', 'ecology', 'uses', 'visitNote']);

function CopyLink() {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setDone(true); setTimeout(() => setDone(false), 2000); } catch { window.prompt('Sao chép liên kết:', window.location.href); }
  };
  return <button type="button" className="btn alt" onClick={copy}><Ico n="link" size={16} /> {done ? 'Đã sao chép' : 'Sao chép liên kết'}</button>;
}

/** Gợi ý khám phá tiếp: các loài cùng họ (ưu tiên có ảnh), nếu ít thì thêm loài cùng chi/nhóm. */
function Related({ s }) {
  const all = useApi('/species');
  const list = (all.data || []).filter((x) => x.id !== s.id && ((s.family && x.family === s.family) || (s.genus && x.genus === s.genus)));
  const pick = list.sort((a, b) => !!b.primaryImage - !!a.primaryImage).slice(0, 4);
  if (!pick.length) return null;
  return (
    <section className="related">
      <div className="sec-head"><h2>Loài cùng họ {s.family}</h2></div>
      <div className="grid four">{pick.map((x) => <SpeciesCard key={x.id} s={x} />)}</div>
    </section>
  );
}

const MON = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
const monthsOf = (v) => new Set((v || '').split(',').map(Number).filter((n) => n >= 1 && n <= 12));

/** Ba cột tình trạng bảo tồn: Sách Đỏ VN 2024 · Thông tư 27/2025/TT-BNNMT · IUCN 2026. */
function ConservationPanel({ s }) {
  const iucn = s.status && s.status !== 'NE' ? s.status : null;
  return (
    <section>
      <h2>Tình trạng bảo tồn</h2>
      <div className="cons-panel">
        <div><h4>Sách Đỏ Việt Nam 2024</h4>{s.redBook ? <span className={`badge ${['CR', 'EN'].includes(s.redBook) ? 'st-red' : 'st-orange'}`}>{s.redBook} · {STATUS[s.redBook]?.label}</span> : <span className="none">Không thuộc</span>}{s.redBookText && <p>{s.redBookText}</p>}</div>
        <div><h4>Thông tư 27/2025/TT-BNNMT</h4>{s.tt27 ? <span className="badge st-orange">Nhóm {s.tt27}</span> : <span className="none">Không thuộc</span>}</div>
        <div><h4>IUCN 2026</h4>{iucn ? <StatusBadge status={iucn} /> : <span className="none">Chưa đánh giá</span>}{s.iucnText && iucn && <p>{s.iucnText}</p>}</div>
      </div>
    </section>
  );
}

/** Mùa vụ sinh học: tháng ra hoa, ra quả, dễ gặp loài (chỉ hiện khi đã có dữ liệu). */
function Phenology({ s }) {
  const f = monthsOf(s.flowerMonths), q = monthsOf(s.fruitMonths), b = monthsOf(s.bestMonths);
  if (!f.size && !q.size && !b.size) return null;
  return (
    <section>
      <h2>Mùa vụ sinh học</h2>
      <div className="phen" role="img" aria-label="Các tháng ra hoa, ra quả, dễ gặp loài">
        {MON.map((m, i) => <span key={m} className={f.has(i + 1) ? 'f' : q.has(i + 1) ? 'q' : b.has(i + 1) ? 'b' : ''}>{m}</span>)}
      </div>
      <p className="note">{f.size > 0 && <><i className="dotf" />Ra hoa: tháng {[...f].join(', ')}. </>}{q.size > 0 && <><i className="dotq" />Ra quả: tháng {[...q].join(', ')}. </>}{b.size > 0 && <><i className="dotb" />Dễ gặp, dễ quan sát: tháng {[...b].join(', ')}.</>}</p>
    </section>
  );
}

function Section({ title, children }) {
  return children ? <section><h2>{title}</h2><p className="prose">{children}</p></section> : null;
}

/** Biên tập viên, chuyên gia... gửi phiếu đề xuất sửa; chuyên gia duyệt thì hồ sơ mới đổi. */
function ProposeForm({ s, onClose }) {
  const [vals, setVals] = useState(() => Object.fromEntries(EDIT_FIELDS.map((f) => [f, s[f] ?? ''])));
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState({ err: '', ok: false });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ err: '', ok: false });
    const changes = {};
    for (const f of EDIT_FIELDS) if ((vals[f] || '') !== (s[f] ?? '')) changes[f] = vals[f];
    try {
      await api('/proposals', { method: 'POST', body: { speciesId: s.id, changes, reason } });
      setMsg({ err: '', ok: true });
    } catch (x) { setMsg({ err: x.message, ok: false }); } finally { setBusy(false); }
  };
  return (
    <form className="card pad form" onSubmit={submit}>
      <h2>Đề xuất sửa hồ sơ</h2>
      <p className="note">Chỉ trường nào bạn sửa mới được gửi. Chuyên gia sẽ duyệt trước khi hồ sơ thay đổi.</p>
      {EDIT_FIELDS.map((f) => (
        <label key={f}>{FIELD_LABEL[f]}
          {LONG.has(f) ? <textarea rows="3" value={vals[f]} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} />
            : <input value={vals[f]} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} />}
        </label>
      ))}
      <label>Lý do và nguồn tham khảo (bắt buộc)
        <textarea rows="2" required minLength={10} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Theo Sách Đỏ Việt Nam 2024, trang 123" />
      </label>
      {msg.err && <p className="err" role="alert">{msg.err}</p>}
      {msg.ok && <p className="okmsg" role="status">Đã gửi phiếu, chờ chuyên gia duyệt.</p>}
      <div className="act"><button className="btn" disabled={busy}>Gửi phiếu sửa</button><button type="button" className="btn alt" onClick={onClose}>Đóng</button></div>
    </form>
  );
}

/** Loài mức 2: người dùng đã đăng nhập gửi đề nghị xem toạ độ (có thời hạn, người khác duyệt). */
function CoordRequest({ s }) {
  const policy = useApi('/coords/policy');
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [pledge, setPledge] = useState(false);
  const [msg, setMsg] = useState({ err: '', ok: false });
  const min = policy.data?.purposeMin ?? 30;
  const submit = async (e) => {
    e.preventDefault(); setMsg({ err: '', ok: false });
    try { await api('/coords/requests', { method: 'POST', body: { speciesId: s.id, purpose, pledge } }); setMsg({ err: '', ok: true }); }
    catch (x) { setMsg({ err: x.message, ok: false }); }
  };
  if (!open) return <button type="button" className="btn alt" onClick={() => setOpen(true)}>Đề nghị xem toạ độ</button>;
  return (
    <form className="card pad form" onSubmit={submit}>
      <h3>Đề nghị xem toạ độ của loài này</h3>
      <p className="note">Quyền theo từng loài, tối đa {policy.data?.daysMax ?? 90} ngày, do kiểm lâm hoặc quản trị viên khác duyệt. Mỗi lượt xem được ghi nhật ký và bản đồ in dấu tên tài khoản.</p>
      <label>Mục đích sử dụng (ít nhất {min} ký tự)<textarea rows="3" required minLength={min} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></label>
      <label className="row"><input type="checkbox" checked={pledge} onChange={(e) => setPledge(e.target.checked)} /> Tôi cam kết không chia sẻ, công bố toạ độ này.</label>
      {msg.err && <p className="err" role="alert">{msg.err}</p>}
      {msg.ok && <p className="okmsg" role="status">Đã gửi đề nghị, chờ duyệt.</p>}
      <div className="act"><button className="btn" disabled={!pledge}>Gửi đề nghị</button><button type="button" className="btn alt" onClick={() => setOpen(false)}>Đóng</button></div>
    </form>
  );
}

export default function SpeciesDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const res = useApi(`/species/${id}`);
  const [idx, setIdx] = useState(0);
  const [propose, setPropose] = useState(false);

  return (
    <Async res={res}>{(s) => {
      const imgs = s.images || [];
      const cur = imgs[Math.min(idx, imgs.length - 1)];
      const tax = [['Giới', s.kingdom], ['Ngành', s.phylum], ['Lớp', s.taxonClass], ['Bộ', s.taxonOrder], ['Họ', s.family], ['Chi', s.genus]].filter((r) => r[1]);
      const threats = Array.isArray(s.threats) ? s.threats : [];
      const roles = Array.isArray(s.roles) ? s.roles : [];
      const protectedLevel = s.protectionLevel < 3;
      const noProfile = s.recordStatus === 'GBIF';
      return (
        <article className="detail">
          <p className="crumb"><Link to="/loai">Danh lục loài</Link> › {s.name === s.scientificName ? <em className="sci">{s.name}</em> : s.name}</p>
          <div className="d-top">
            <div className="gallery">
              <div className="g-main" style={{ '--c': GROUP[s.group]?.color }}>
<<<<<<< Updated upstream
                {cur ? <img src={mediaUrl(cur.url)} alt={cur.caption || s.name} /> : <img className="noimg" src={NO_IMAGE} alt="Chưa có ảnh" />}
=======
                {cur ? <img src={mediaUrl(cur.url)} alt={cur.caption || s.name} /> : <span aria-hidden="true">{s.tag}</span>}
                {cur?.credit && <span className="img-credit">© {cur.credit}</span>}
>>>>>>> Stashed changes
              </div>
              {cur && <p className="cap">{cur.caption} <small>Nguồn ảnh: {cur.credit || 'chưa ghi tác giả'}{cur.license ? ` · ${cur.license}` : ''} · CSDL Darwin Core Sơn Trà</small></p>}
              {imgs.length > 1 && (
                <div className="thumbs">
                  {imgs.map((im, i) => (
                    <button key={im.id} type="button" className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} aria-label={`Ảnh ${i + 1}`} title={im.credit ? `Ảnh: ${im.credit}` : undefined}>
                      <img src={mediaUrl(im.thumbUrl)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h1>{s.name}</h1>
              <p className="sci"><em>{s.scientificName}</em> {s.authorship}</p>
              {s.enName && <p className="muted">{s.enName}</p>}
              <div className="row">
                <StatusBadge status={s.status} />
                <span className="badge st-grey">{GROUP[s.group]?.label}</span>
                {s.redBook && <span className="badge st-orange" title={s.redBookText || ''}>Sách Đỏ VN · {s.redBook}</span>}
                {s.cites && <span className="badge st-grey">CITES {s.cites}</span>}
                {roles.map((r) => ROLE_TAG[r] && <span key={r} className="badge st-green">{ROLE_TAG[r]}</span>)}
                <span className={`badge ${RECORD[s.recordStatus]?.cls}`} title={RECORD[s.recordStatus]?.hint}>{RECORD[s.recordStatus]?.label}</span>
              </div>
              {s.populationLabel && <p className="pop">Quần thể: <b>{s.populationLabel}</b></p>}
              {tax.length > 0 && <dl className="tax">{tax.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
              <dl className="kv">
                {s.fisheries && <><dt>Thuỷ sản nguy cấp</dt><dd>{s.fisheries}</dd></>}
                {s.lifeForm && <><dt>Dạng sống (mã)</dt><dd>{s.lifeForm}</dd></>}
                {s.useValue && <><dt>Giá trị sử dụng (mã)</dt><dd>{s.useValue}</dd></>}
              </dl>
              <div className="act" style={{ marginTop: 12 }}>
                {(s.mappedRecords ?? 0) > 0
                  ? <Link className="btn alt" to={`/ban-do?species=${s.id}`}>Xem nơi ghi nhận ({s.mappedRecords})</Link>
                  : <span className="muted">{(s._count?.observations ?? 0) > 0 ? `${s._count.observations} ghi nhận chưa có toạ độ thực nên không hiện trên bản đồ.` : 'Chưa có điểm ghi nhận công khai trên bản đồ.'}</span>}
                <CopyLink />
                {user && s.protectionLevel === 2 && <CoordRequest s={s} />}
                {isStaff(user) && <button type="button" className="btn alt" onClick={() => setPropose((v) => !v)}>Đề xuất sửa hồ sơ</button>}
              </div>
              {protectedLevel && <p className="notice" style={{ marginTop: 12 }}>Vị trí của loài này không được công bố để bảo vệ loài khỏi săn bắt. Bản đồ chỉ hiển thị khu vực.{s.protectionReason ? ` (${s.protectionReason})` : ''}</p>}
            </div>
          </div>
          {propose && <ProposeForm s={s} onClose={() => setPropose(false)} />}
          {!s.inDwc && <p className="notice">Loài này chưa có trong CSDL Darwin Core Sơn Trà (nguồn dữ liệu đáng tin duy nhất của phần mềm), thông tin chỉ mang tính tham khảo.</p>}
          {s.inDwc && s.taxonRank && s.taxonRank !== 'species' && <p className="notice">Mẫu mới định danh đến mức {{ genus: 'chi', kingdom: 'giới', subfamily: 'phân họ', class: 'lớp' }[s.taxonRank] || s.taxonRank}, chưa đến loài.</p>}
          {noProfile && <p className="notice profile-gap">Loài này mới có tên khoa học trong danh lục (lấy từ GBIF), chưa có hồ sơ biên tập. {isStaff(user) ? 'Bạn có thể đề xuất bổ sung hồ sơ.' : ''}</p>}
          <ConservationPanel s={s} />
          <Phenology s={s} />
          <Section title="Mô tả">{s.description}</Section>
          <Section title="Đặc điểm nhận dạng">{s.identification}</Section>
          <Section title="Sinh thái, tập tính">{s.ecology}</Section>
          <Section title="Sinh cảnh">{s.habitat}</Section>
          <Section title="Giá trị sử dụng">{s.uses}</Section>
          <Section title="Lưu ý tham quan">{s.visitNote}</Section>
          {s.synonyms && <Section title="Tên khác, tên đồng nghĩa">{s.synonyms}</Section>}
          {threats.length > 0 && <section><h2>Đe doạ chính</h2><ul className="plain">{threats.map((t) => <li key={t}>{t}</li>)}</ul></section>}
          {s.populationRecords?.length > 0 && (
            <section className="card pad">
              <h2>Số lượng theo năm</h2>
              <Columns cols={s.populationRecords.map((r) => ({ label: String(r.year), parts: [{ key: 'v', value: r.value, color: 'var(--blue)' }] }))} />
            </section>
          )}
          <SpeciesRecords speciesId={s.id} />
          <SpeciesDocuments speciesId={s.id} />
          {Array.isArray(s.dwcSources) && s.dwcSources.length > 0 && <p className="note">Có trong: {s.dwcSources.join('; ')}.</p>}
          <Related s={s} />
          {s.recordSource && <p className="note">Nguồn ghi nhận: {s.recordSource}</p>}
        </article>
      );
    }}</Async>
  );
}
