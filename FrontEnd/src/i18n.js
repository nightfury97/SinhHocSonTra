// Đa ngôn ngữ 8 thứ tiếng theo cách của gói bàn giao lần 4: trang viết bằng tiếng Việt, khi đổi ngôn ngữ thì duyệt các nút chữ
// và thuộc tính placeholder/aria-label/title, tra bảng dịch (public/i18n/ban-dich.json, nguồn data/ban-dich.csv của gói)
// rồi thay chữ. Chữ gốc tiếng Việt được giữ trên từng nút để đổi qua lại. Câu chưa có trong bảng giữ nguyên tiếng Việt.
// Tên khoa học (.sci, [translate=no]) không bị dịch. Bản dịch các ngôn ngữ ngoài tiếng Anh cần người bản ngữ đọc lại.
import { EXTRA } from './i18n-extra.js';

export const LANGS = [
  ['vi', 'Tiếng Việt', '🇻🇳'], ['en', 'English', '🇬🇧'], ['zh', '中文', '🇨🇳'], ['ko', '한국어', '🇰🇷'],
  ['fr', 'Français', '🇫🇷'], ['es', 'Español', '🇪🇸'], ['it', 'Italiano', '🇮🇹'], ['hi', 'हिन्दी', '🇮🇳'],
];
const CODES = LANGS.map((l) => l[0]);
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const norm = (t) => t.replace(/\s+/g, ' ').trim();

let lang = 'vi';
const listeners = new Set();
/** Cho giao diện (ô chọn ngôn ngữ) biết khi ngôn ngữ đổi, kể cả lúc khôi phục từ localStorage. */
export function onLang(cb) { listeners.add(cb); return () => listeners.delete(cb); }
let exact = new Map();
let prefix = [];
let loaded = null;
let observer = null;

function build(rows) {
  exact = new Map();
  prefix = [];
  for (const [vi, kind, ...tr] of rows) (kind === 'dau_cau' ? prefix.push([norm(vi), tr]) : exact.set(norm(vi), tr));
  // Chuỗi bổ sung cho các mục mới: chỉ có tiếng Anh (en = cột 0 của mảng bản dịch).
  for (const [vi, en] of Object.entries(EXTRA)) if (!exact.has(norm(vi))) exact.set(norm(vi), [en]);
}

function translate(text) {
  const n = norm(text);
  if (!n) return text;
  const idx = CODES.indexOf(lang) - 1;
  const hit = exact.get(n) ?? prefix.find(([p]) => n.startsWith(p))?.[1];
  const out = hit?.[idx];
  if (!out) return text;
  // Giữ khoảng trắng đầu/cuối của nút chữ gốc.
  return text.replace(n.length ? text.trim() : '', out);
}

const orig = new WeakMap();
const origAttr = new WeakMap();
const ATTRS = ['placeholder', 'aria-label', 'title'];

function skipEl(el) {
  return !el || SKIP.has(el.tagName) || el.closest?.('[translate=no],.sci,.maplibregl-map');
}

function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) {
    if (skipEl(root.parentElement)) return;
    if (!orig.has(root)) { if (lang === 'vi') return; orig.set(root, root.nodeValue); }
    const v = lang === 'vi' ? orig.get(root) : translate(orig.get(root));
    if (root.nodeValue !== v) root.nodeValue = v;
    return;
  }
  if (root.nodeType !== 1 && root.nodeType !== 11 && root.nodeType !== 9) return;
  if (root.nodeType === 1 && skipEl(root)) return;
  const els = [...(root.nodeType === 1 ? [root] : []), ...root.querySelectorAll('[placeholder],[aria-label],[title]')];
  for (const e of els) {
    for (const a of ATTRS) {
      if (!e.hasAttribute(a)) continue;
      let m = origAttr.get(e);
      if (!m) origAttr.set(e, (m = {}));
      if (m[a] == null) { if (lang === 'vi') continue; m[a] = e.getAttribute(a); }
      const v = lang === 'vi' ? m[a] : translate(m[a]);
      if (e.getAttribute(a) !== v) e.setAttribute(a, v);
    }
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) walk(n);
}

function observe() {
  observer?.disconnect();
  observer = new MutationObserver((ms) => {
    if (lang === 'vi') return;
    observer.disconnect();
    for (const m of ms) {
      m.addedNodes.forEach(walk);
      if (m.type === 'characterData') { orig.delete(m.target); walk(m.target); }
    }
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export async function setLang(l) {
  lang = CODES.includes(l) ? l : 'vi';
  try { localStorage.setItem('st-lang', lang); } catch { /* iframe có thể chặn storage */ }
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
  if (lang !== 'vi' && !loaded) {
    loaded = fetch('./i18n/ban-dich.json').then((r) => r.json()).then(build).catch(() => { loaded = null; build([]); });
  }
  if (loaded) await loaded;
  walk(document.body);
  observe();
  listeners.forEach((cb) => cb(lang));
}

export const getLang = () => lang;

export function initLang() {
  let saved = 'vi';
  try { saved = localStorage.getItem('st-lang') || 'vi'; } catch { /* bỏ qua */ }
  return setLang(saved);
}
