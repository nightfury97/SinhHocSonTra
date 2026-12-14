// Địa chỉ backend. Mặc định cùng origin (nginx chuyển /api sang backend).
// Khi nhúng ở domain khác: đặt window.SONTRA_API_BASE (xem public/embed.js) và thêm domain vào CORS_ORIGIN của backend.
const BASE = (window.SONTRA_API_BASE || import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
const TOKEN_KEY = 'sontra.token';
let memToken = null;

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || memToken; } catch { return memToken; }
};
export const setToken = (t) => {
  memToken = t || null;
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* iframe chặn storage */ }
};
export const mediaUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : BASE + u);

let onWrite = null;
/** useApi đăng ký hàm xoá bộ nhớ đệm để tránh import vòng. */
export const setWriteHook = (fn) => { onWrite = fn; };

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const MESSAGES = {
  'Invalid credentials': 'Email hoặc mật khẩu không đúng.',
  'Too many failed logins': 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
  'Validation failed': 'Dữ liệu chưa hợp lệ — kiểm tra lại các trường.',
  'Not found': 'Không tìm thấy dữ liệu.',
};

export async function api(path, { method = 'GET', body, query, signal } = {}) {
  if (method !== 'GET') onWrite?.(); // dữ liệu có thể đã đổi → bỏ bộ nhớ đệm của trình duyệt
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  const url = `${BASE}/api${path}${qs.toString() ? `?${qs}` : ''}`;
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng thử lại sau.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, MESSAGES[data?.error] || data?.error || `Lỗi ${res.status}`);
  return data;
}

/** Gửi nguyên nội dung file (không JSON) — dùng cho nhập dữ liệu. */
export async function apiFile(path, file, query = {}) {
  onWrite?.();
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ filename: file.name, ...query })) if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  const token = getToken();
  let res;
  try {
    res = await fetch(`${BASE}/api${path}?${qs}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: file });
  } catch { throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng thử lại sau.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error || `Lỗi ${res.status}`);
  return data;
}

/** Tải file cần đăng nhập (Excel mẫu...) rồi cho trình duyệt lưu. */
export async function download(path, filename) {
  const token = getToken();
  const res = await fetch(`${BASE}/api${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, `Không tải được (lỗi ${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
