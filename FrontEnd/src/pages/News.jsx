import { Link, useParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { Async, Empty, PageHead } from '../ui.jsx';
import { fmtDate } from '../taxa.js';
import { mediaUrl } from '../api.js';
import { Markdown } from '../markdown.jsx';
import { useAuth } from '../auth.jsx';
import { PostsTab } from './Manage.jsx';

export function NewsList() {
  const res = useApi('/posts');
  const { user } = useAuth();
  const writer = ['ADMIN', 'RANGER', 'EDITOR', 'EXPERT'].includes(user?.role);
  return (
    <>
      <PageHead title="Tin tức và Hoạt động" lead="Tin bài về đa dạng sinh học, khảo sát và hoạt động bảo tồn ở bán đảo Sơn Trà." />
      {writer && <details className="card pad news-write"><summary>Viết bài (bài đăng là hiển thị ngay)</summary><PostsTab user={user} /></details>}
      <Async res={res}>{(list) => list.length === 0 ? <Empty>Chưa có tin bài nào được đăng.</Empty> : (
        <div className="grid2">{list.map((p) => (
          <article key={p.id} className="card news-card">
            {p.cover && <Link to={`/tin-tuc/${p.slug}`} tabIndex={-1} aria-hidden="true" className="news-cover"><img src={mediaUrl(p.cover)} alt="" loading="lazy" /></Link>}
            <div className="pad">
            <p className="muted" style={{ margin: 0 }}>{fmtDate(p.publishedAt)} · {p.author?.name}</p>
            <h3><Link to={`/tin-tuc/${p.slug}`}>{p.title}</Link></h3>
            {p.summary && <p style={{ margin: 0 }}>{p.summary}</p>}
            </div>
          </article>
        ))}</div>
      )}</Async>
    </>
  );
}

export function NewsDetail() {
  const { slug } = useParams();
  const res = useApi(`/posts/${slug}`);
  return (
    <Async res={res}>{(p) => (
      <article className="detail">
        <p className="crumb"><Link to="/tin-tuc">Tin tức</Link> › {p.title}</p>
        <h1>{p.title}</h1>
        <p className="muted">{fmtDate(p.publishedAt)} · {p.author?.name}</p>
        {p.cover && <img className="post-cover" src={mediaUrl(p.cover)} alt="" />}
        {p.summary && <p className="lead">{p.summary}</p>}
        <Markdown text={p.body} />
      </article>
    )}</Async>
  );
}
