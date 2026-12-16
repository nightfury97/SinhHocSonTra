import { mediaUrl } from './api.js';

/**
 * Markdown rút gọn, dựng thẳng phần tử React (không dùng dangerouslySetInnerHTML) nên không thể chèn HTML/script.
 * Hỗ trợ: ## / ### tiêu đề, **đậm**, *nghiêng*, danh sách (- hoặc 1.), > trích dẫn, [chữ](liên kết), ![chú thích](ảnh).
 * Liên kết chỉ nhận http(s) hoặc đường dẫn nội bộ; ảnh chỉ nhận ảnh đã tải lên hệ thống (/api/media/posts/…).
 * Văn bản thuần (bài cũ) vẫn hiển thị đúng: đoạn cách nhau bằng dòng trống.
 */
const SAFE_LINK = /^(https?:\/\/|\/|#)/i;
const SAFE_IMG = /^\/api\/media\/posts\/[a-z0-9]+\.webp$/;

function inline(text, key = '') {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0; let m; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}${i++}`;
    if (m[1] !== undefined) out.push(<strong key={k}>{inline(m[1], `${k}-`)}</strong>);
    else if (m[2] !== undefined) out.push(<em key={k}>{inline(m[2], `${k}-`)}</em>);
    else if (SAFE_LINK.test(m[4])) out.push(<a key={k} href={m[4]} target={m[4].startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{m[3]}</a>);
    else out.push(m[3]);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const withBreaks = (text, key) => text.split('\n').flatMap((line, i) => (i ? [<br key={`${key}b${i}`} />, ...inline(line, `${key}${i}-`)] : inline(line, `${key}${i}-`)));

export function Markdown({ text }) {
  const blocks = String(text || '').replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="post-body md">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        const img = b.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (img) return SAFE_IMG.test(img[2]) ? <figure key={i}><img src={mediaUrl(img[2])} alt={img[1]} loading="lazy" />{img[1] && <figcaption>{img[1]}</figcaption>}</figure> : null;
        if (/^###\s/.test(b)) return <h3 key={i}>{inline(b.replace(/^###\s+/, ''), `${i}-`)}</h3>;
        if (/^##?\s/.test(b)) return <h2 key={i}>{inline(b.replace(/^##?\s+/, ''), `${i}-`)}</h2>;
        if (lines.every((l) => /^[-*]\s+/.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^[-*]\s+/, ''), `${i}-${j}-`)}</li>)}</ul>;
        if (lines.every((l) => /^\d+[.)]\s+/.test(l))) return <ol key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\d+[.)]\s+/, ''), `${i}-${j}-`)}</li>)}</ol>;
        if (lines.every((l) => /^>\s?/.test(l))) return <blockquote key={i}>{withBreaks(lines.map((l) => l.replace(/^>\s?/, '')).join('\n'), `${i}-`)}</blockquote>;
        return <p key={i} className="prose">{withBreaks(b, `${i}-`)}</p>;
      })}
    </div>
  );
}
