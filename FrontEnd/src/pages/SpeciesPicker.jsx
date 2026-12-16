import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { fold } from '../search.jsx';
import { GROUPS } from '../taxa.js';

const MAX = 8;

/**
 * Ô chọn loài có gợi ý khi gõ (tên Việt, tên khoa học, tên tiếng Anh; không cần gõ dấu).
 * Không thấy loài: chọn dòng cuối "Loài chưa có trong danh lục" để nhập tên và nhóm, cán bộ sẽ xác định sau.
 * value: { speciesId } | { unlisted: { name, group } } | {}.
 */
export default function SpeciesPicker({ list, value, onChange }) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const chosen = value.speciesId ? list.find((s) => s.id === value.speciesId) : null;

  const hits = useMemo(() => {
    const k = fold(text.trim()).replace(/\s+/g, '');
    if (!k) return list.slice(0, MAX);
    const sq = (v) => fold(v).replace(/\s+/g, ''); // gõ liền không dấu cách ("chavachan") vẫn khớp "Chà vá chân nâu"
    const score = (s) => {
      const n = sq(s.name), sci = sq(s.scientificName), en = sq(s.enName);
      if (n.startsWith(k) || sci.startsWith(k)) return 0;
      if (n.includes(k) || sci.includes(k)) return 1;
      return en.includes(k) ? 2 : 9;
    };
    return list.map((s) => [score(s), s]).filter(([sc]) => sc < 9).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'vi')).slice(0, MAX).map(([, s]) => s);
  }, [list, text]);
  const rows = [...hits.map((s) => ({ s })), { other: true }]; // dòng cuối luôn là "chưa có trong danh lục"

  useEffect(() => { setHi(0); }, [text]);
  useEffect(() => {
    const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, []);

  const pick = (r) => {
    setOpen(false);
    if (r.other) { onChange({ unlisted: { name: text.trim(), group: value.unlisted?.group || 'PLANT' } }); setText(''); }
    else { onChange({ speciesId: r.s.id }); setText(''); }
  };
  const onKey = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { setOpen(true); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => Math.min(rows.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); pick(rows[hi]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  // Đã chọn xong: hiện thẻ kết quả, bấm "Đổi" để chọn lại.
  if (chosen) {
    return (
      <div className="sp-pick">
        <span className="lbl">Loài</span>
        <div className="sp-chosen"><div><b>{chosen.name}</b> <small><i>{chosen.scientificName}</i></small></div><button type="button" className="btn sm alt" onClick={() => onChange({})}>Đổi</button></div>
      </div>
    );
  }
  if (value.unlisted) {
    const u = value.unlisted;
    return (
      <div className="sp-pick">
        <span className="lbl">Loài chưa có trong danh lục</span>
        <div className="sp-unl">
          <div className="two">
            <label>Tên loài (tên thường gọi hoặc tên khoa học)<input required minLength={2} maxLength={80} value={u.name} onChange={(e) => onChange({ unlisted: { ...u, name: e.target.value } })} /></label>
            <label>Thuộc nhóm<select value={u.group} onChange={(e) => onChange({ unlisted: { ...u, group: e.target.value } })}>{GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select></label>
          </div>
          <p className="note">Cán bộ sẽ xác định loài này. Trong lúc chờ, ghi nhận chưa hiện công khai và vị trí được giữ kín.</p>
          <button type="button" className="linklike" onClick={() => onChange({})}>← Chọn lại từ danh lục</button>
        </div>
      </div>
    );
  }
  return (
    <div className="sp-pick" ref={box}>
      <label htmlFor={id}>Loài</label>
      <input id={id} type="text" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off"
        value={text} placeholder="Gõ tên loài để tìm (VD: chà vá, chim, cu li…)" required
        onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      {open && (
        <ul id={`${id}-list`} role="listbox" className="sp-list">
          {rows.map((r, i) => (
            <li key={r.other ? 'other' : r.s.id} role="option" aria-selected={i === hi} className={`${i === hi ? 'on' : ''}${r.other ? ' other' : ''}`}
              onMouseEnter={() => setHi(i)} onPointerDown={(e) => { e.preventDefault(); pick(r); }}>
              {r.other
                ? <>Không thấy loài? <b>{text.trim() ? `Thêm “${text.trim()}” là loài chưa có trong danh lục` : 'Nhập loài chưa có trong danh lục'}</b></>
                : <><b>{r.s.name}</b> <small><i>{r.s.scientificName}</i></small></>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
