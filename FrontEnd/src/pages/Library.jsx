import { useEffect, useState } from 'react';
import { mediaUrl } from '../api.js';
import { useApi } from '../useApi.js';
import { Async, Empty } from '../ui.jsx';
import { fmtNum } from '../taxa.js';

const fileUrl = (id, page, inline) => mediaUrl(`/api/dwc/references/${id}/file${inline ? '?inline=1' : ''}`) + (inline && page ? `#page=${page}` : '');

/** Đoạn trích có tô đậm chỗ trùng từ khoá. */
export function Snippet({ text, hit }) {
  if (!hit) return <>{text}</>;
  return <>{text.slice(0, hit[0])}<mark>{text.slice(hit[0], hit[1])}</mark>{text.slice(hit[1])}</>;
}

export function DocLinks({ doc, page }) {
  if (!doc.hasFile) return doc.link ? <a href={doc.link} target="_blank" rel="noopener noreferrer">Mở liên kết gốc</a> : <span className="note">Mới có thông tin trích dẫn, chưa có tệp để tải</span>;
  return (
    <span className="row" style={{ gap: 12 }}>
      <a href={fileUrl(doc.id, page, true)} target="_blank" rel="noopener noreferrer">{page ? `Mở tại trang ${page}` : 'Mở tài liệu'}</a>
      <a className="dl" href={fileUrl(doc.id)} download>Tải về</a>
    </span>
  );
}

const meta = (d) => [d.authors, d.year, d.publisher, d.pageCount ? `${d.pageCount} trang` : null].filter(Boolean).join(' · ');

export default function LibraryPanel() {
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(input.trim()), 350); return () => clearTimeout(t); }, [input]);
  const params = new URLSearchParams();
  if (q.length >= 2) params.set('q', q);
  if (topic) params.set('topic', topic);
  const res = useApi(`/dwc/library${params.toString() ? `?${params}` : ''}`);
  return (
    <>
      <p className="lead">Toàn bộ tài liệu tham khảo của CSDL Sơn Trà. Tài liệu có tệp đọc và tải được, tìm trong toàn văn (không cần gõ dấu) và mở thẳng đến trang có nội dung.</p>
      <section className="card pad" style={{ display: 'grid', gap: 12 }}>
        <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tìm trong nội dung tài liệu: tên loài, địa danh, từ khoá…" aria-label="Tìm trong tài liệu" />
        <Async res={res}>{(d) => (
          <>
            <div className="row">
              <button type="button" className={`chip${topic === '' ? ' on' : ''}`} onClick={() => setTopic('')}>Tất cả</button>
              {d.topics.map((t) => <button key={t.name} type="button" className={`chip${topic === t.name ? ' on' : ''}`} onClick={() => setTopic(t.name)}>{t.name} ({t.count})</button>)}
            </div>
            {d.results ? (
              d.results.length === 0 ? <Empty>Không có tài liệu nào chứa “{q}”. Một số tài liệu là bản quét ảnh nên chưa tìm được trong nội dung.</Empty> : (
                <>
                  <p className="note">{d.results.length} tài liệu có “{q}”.</p>
                  <ul className="list-plain" style={{ listStyle: "none", padding: 0, margin: 0, display: 'grid', gap: 14 }}>
                    {d.results.map((r) => (
                      <li key={r.doc.id} className="card pad">
                        <b>{r.doc.title}</b>
                        <div className="note">{meta(r.doc)} · {fmtNum(r.total)} lần xuất hiện ở {r.totalPages} trang</div>
                        {r.hits.map((h) => (
                          <p key={h.page} style={{ margin: '8px 0 0' }}>
                            <small>Trang {h.page}: </small><Snippet text={h.snippet} hit={h.hit} />
                            {r.doc.hasFile && <> <a href={fileUrl(r.doc.id, h.page, true)} target="_blank" rel="noopener noreferrer"><small>[mở]</small></a></>}
                          </p>
                        ))}
                        <div style={{ marginTop: 8 }}><DocLinks doc={r.doc} /></div>
                      </li>
                    ))}
                  </ul>
                </>
              )
            ) : (
              d.docs.length === 0 ? <Empty>Chưa có tài liệu.</Empty> : (
                <ul className="list-plain" style={{ listStyle: "none", padding: 0, margin: 0, display: 'grid', gap: 10 }}>
                  {d.docs.map((x) => (
                    <li key={x.id} className="card pad">
                      <b>{x.title}</b>
                      <div className="note">{[x.topic, meta(x)].filter(Boolean).join(' · ')}{!x.indexed && x.hasFile ? ' · bản quét ảnh, chưa tìm được trong nội dung' : ''}</div>
                      <div style={{ marginTop: 6 }}><DocLinks doc={x} /></div>
                    </li>
                  ))}
                </ul>
              )
            )}
          </>
        )}</Async>
      </section>
    </>
  );
}
