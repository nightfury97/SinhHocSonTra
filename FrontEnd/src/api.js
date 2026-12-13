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
