import { useEffect, useRef, useState } from 'react';
import { api, apiFile, mediaUrl } from '../api.js';
import { Markdown } from '../markdown.jsx';
import { Ico } from '../ui.jsx';

const TOOLS = [
  ['H2', 'Tiêu đề mục', (s) => `## ${s || 'Tiêu đề mục'}`],
  ['B', 'In đậm', (s) => `**${s || 'chữ đậm'}**`],
  ['I', 'In nghiêng', (s) => `*${s || 'chữ nghiêng'}*`],
  ['•', 'Danh sách', (s) => (s || 'Mục 1\nMục 2').split('\n').map((l) => `- ${l}`).join('\n')],
  ['❝', 'Trích dẫn', (s) => `> ${s || 'Nội dung trích dẫn'}`],
];

/**
 * Soạn tin bài: Markdown rút gọn có thanh công cụ, xem trước trực tiếp, ảnh bìa và ảnh trong bài (xoá EXIF/GPS phía máy chủ),
 * tự lưu bản nháp trên trình duyệt (khôi phục nếu lỡ đóng tab).
 * `asAdmin`: quản trị viên sửa bài của người khác → lưu nội dung, không đổi trạng thái.
 */
export default function PostEditor({ post, user, onDone }) {
  const draftKey = `sontra.post-draft.${post?.id || 'new'}`;
  const blank = { title: post?.title ?? '', summary: post?.summary ?? '', body: post?.body ?? '', scientific: post?.scientific ?? false, cover: post?.cover ?? null };
  const [f, setF] = useState(() => {
    try { const d = JSON.parse(localStorage.getItem(draftKey)); if (d && JSON.stringify(d) !== JSON.stringify(blank)) return { ...d, _restored: true }; } catch { /* bỏ qua */ }
    return blank;
  });
  const restored = !!f._restored;
  const [view, setView] = useState('edit');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const ta = useRef(null);
  const asAdmin = post && user.role === 'ADMIN' && post.authorId !== user.id;
  const editable = !post || asAdmin || ['DRAFT', 'RETURNED'].includes(post.status);

  useEffect(() => {
    const { _restored, ...data } = f; // eslint-disable-line no-unused-vars
    const t = setTimeout(() => localStorage.setItem(draftKey, JSON.stringify(data)), 800);
    return () => clearTimeout(t);
  }, [f, draftKey]);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v, _restored: false }));

  const wrap = (fn) => {
    const el = ta.current; const a = el.selectionStart; const b = el.selectionEnd;
    const sel = f.body.slice(a, b);
    const ins = fn(sel);
    set('body', f.body.slice(0, a) + (a && f.body[a - 1] !== '\n' && /^(##|-|>)/.test(ins) ? '\n' : '') + ins + f.body.slice(b));
    setTimeout(() => el.focus(), 0);
  };
  const link = () => {
    const url = window.prompt('Địa chỉ liên kết (bắt đầu bằng https://):'); if (!url) return;
    wrap((s) => `[${s || 'nội dung liên kết'}](${url.trim()})`);
  };
  const upload = async (file) => {
    const r = await apiFile('/posts/media', file);
    return r.url;
  };
  const addImage = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    setErr(''); setBusy('img');
    try {
      const alt = window.prompt('Chú thích / nguồn ảnh (bắt buộc, ví dụ: "Chà vá chân nâu trên đỉnh Bàn Cờ — ảnh: Nguyễn Văn A"):')?.trim();
      if (!alt) throw new Error('Cần ghi chú thích và nguồn ảnh để đảm bảo quyền sử dụng.');
      const url = await upload(file);
      wrap(() => `\n\n![${alt.replace(/[\]\n]/g, ' ')}](${url})\n\n`);
    } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };
  const addCover = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    setErr(''); setBusy('cover');
    try { set('cover', await upload(file)); } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };

  const save = async (submit) => {
    setErr(''); setBusy(submit ? 'submit' : 'save');
    const { _restored, ...data } = f; // eslint-disable-line no-unused-vars
    try {
      let saved;
      if (asAdmin) saved = await api(`/posts/${post.id}`, { method: 'PATCH', body: data });
      else saved = await api(post ? `/posts/${post.id}` : '/posts', { method: post ? 'PUT' : 'POST', body: data });
      if (submit) await api(`/posts/${saved.id}/submit`, { method: 'POST' });
      localStorage.removeItem(draftKey);
      onDone(submit ? 'Đã lưu và gửi duyệt.' : 'Đã lưu.');
    } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };

  const words = f.body.trim() ? f.body.trim().split(/\s+/).length : 0;
  return (
    <div className="editor card pad">
      <div className="sec-head">
        <h2>{post ? (asAdmin ? 'Sửa nội dung bài' : 'Sửa bài') : 'Soạn bài mới'}</h2>
        <div className="seg ed-switch" role="group" aria-label="Chế độ">
          <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>Soạn</button>
          <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>Xem trước</button>
        </div>
      </div>
      {restored && <p className="notice">Đã khôi phục bản nháp chưa lưu từ trình duyệt. <button type="button" className="linklike" onClick={() => { localStorage.removeItem(draftKey); setF(blank); }}>Bỏ bản này, dùng bản đã lưu</button></p>}
      {!editable && <p className="notice">Bài đang chờ duyệt hoặc đã đăng nên chỉ xem được.</p>}
      <div className={`ed-grid ${view}`}>
        <div className="ed-form form">
          <label>Tiêu đề<input required minLength={5} maxLength={191} value={f.title} disabled={!editable} onChange={(e) => set('title', e.target.value)} /></label>
          <label>Tóm tắt <small className="muted">({f.summary.length}/600) — hiện ở danh sách tin</small><textarea rows="2" maxLength={600} value={f.summary} disabled={!editable} onChange={(e) => set('summary', e.target.value)} /></label>
          <div className="cover-box">
            {f.cover ? <img src={mediaUrl(f.cover)} alt="Ảnh bìa" /> : <div className="cover-ph">Chưa có ảnh bìa</div>}
            <div className="act">
              <label className={`btn sm alt ${busy === 'cover' || !editable ? 'off' : ''}`}>{busy === 'cover' ? 'Đang tải…' : f.cover ? 'Đổi ảnh bìa' : 'Tải ảnh bìa'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!editable} onChange={addCover} /></label>
              {f.cover && editable && <button type="button" className="btn sm alt" onClick={() => set('cover', null)}>Bỏ ảnh bìa</button>}
            </div>
          </div>
          <div>
            <div className="toolbar" role="toolbar" aria-label="Định dạng">
              {TOOLS.map(([l, t, fn]) => <button key={l} type="button" title={t} aria-label={t} disabled={!editable} onClick={() => wrap(fn)}>{l}</button>)}
              <button type="button" title="Chèn liên kết" aria-label="Chèn liên kết" disabled={!editable} onClick={link}><Ico n="link" size={16} /></button>
              <label className={`tb-img ${busy === 'img' || !editable ? 'off' : ''}`} title="Chèn ảnh vào bài">{busy === 'img' ? '…' : 'Ảnh'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!editable} onChange={addImage} /></label>
              <span className="muted tb-count">{words} từ</span>
            </div>
            <textarea ref={ta} className="ed-body" rows="16" required minLength={20} value={f.body} disabled={!editable} onChange={(e) => set('body', e.target.value)} placeholder={'Viết nội dung ở đây. Đoạn cách nhau bằng một dòng trống.\n\n## Tiêu đề mục\n**chữ đậm**, *chữ nghiêng*, - danh sách'} aria-label="Nội dung bài" />
          </div>
          <label className="chk"><input type="checkbox" checked={f.scientific} disabled={!editable} onChange={(e) => set('scientific', e.target.checked)} /> Bài có nội dung khoa học (cần chuyên gia duyệt trước khi đăng)</label>
        </div>
        <div className="ed-prev">
          <p className="eyebrow">Xem trước</p>
          {f.cover && <img className="prev-cover" src={mediaUrl(f.cover)} alt="" />}
          <h1>{f.title || 'Tiêu đề bài viết'}</h1>
          {f.summary && <p className="lead">{f.summary}</p>}
          <Markdown text={f.body || 'Nội dung sẽ hiện ở đây.'} />
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {editable && (
        <div className="act">
          <button type="button" className="btn" disabled={!!busy} onClick={() => save(false)}>{busy === 'save' ? 'Đang lưu…' : asAdmin ? 'Lưu thay đổi' : 'Lưu nháp'}</button>
          {!asAdmin && <button type="button" className="btn alt" disabled={!!busy} onClick={() => save(true)}>{busy === 'submit' ? 'Đang gửi…' : 'Lưu và gửi duyệt'}</button>}
          <button type="button" className="btn alt" disabled={!!busy} onClick={() => onDone()}>Đóng</button>
        </div>
      )}
      {!editable && <div className="act"><button type="button" className="btn alt" onClick={() => onDone()}>Đóng</button></div>}
    </div>
  );
}
