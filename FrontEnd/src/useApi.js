import { useEffect, useState } from 'react';
import { api, setWriteHook } from './api.js';

/**
 * Bộ nhớ đệm phía trình duyệt cho các GET (stale-while-revalidate):
 *  - quay lại trang đã xem → hiện ngay dữ liệu đã có, đồng thời tải lại ngầm nếu đã cũ (> FRESH_MS);
 *  - nhiều chỗ cùng gọi một đường dẫn → chỉ một request;
 *  - lỗi tạm thời của cổng (502/503/504, mất kết nối) tự thử lại, người dùng không thấy "Lỗi 502" thoáng qua;
 *  - đăng nhập/đăng xuất/đổi vai trò hoặc bất kỳ thao tác ghi nào → xoá sạch (xem resetApiCache).
 */
const FRESH_MS = 30_000;
const MAX_ENTRIES = 80;
const cache = new Map();
const inflight = new Map();
const keyOf = (path, query) => `${path}?${JSON.stringify(query || {})}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const transient = (e) => e && (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504);

function load(path, query) {
  const key = keyOf(path, query);
  let p = inflight.get(key);
  if (p) return p;
  const gen = generation;
  p = (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await api(path, { query });
        if (gen === generation) {
          if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
          cache.set(key, { data, at: Date.now() });
        }
        return data;
      } catch (e) {
        if (attempt >= 2 || !transient(e)) throw e;
        await wait(500 * (attempt + 1));
      }
    }
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

let generation = 0; // đổi khi xoá đệm: kết quả tới muộn của phiên cũ không được lưu
export const resetApiCache = () => { generation++; inflight.clear(); cache.clear(); };
setWriteHook(resetApiCache);

/** GET + trạng thái tải/lỗi; path=null để tạm dừng. */
export function useApi(path, query) {
  const qkey = JSON.stringify(query || {});
  const hit = path ? cache.get(keyOf(path, JSON.parse(qkey))) : undefined;
  const [state, setState] = useState({ data: hit?.data, error: null, loading: !!path && !hit });
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    const q = JSON.parse(qkey);
    const cached = cache.get(keyOf(path, q));
    if (cached) {
      setState({ data: cached.data, error: null, loading: false });
      if (Date.now() - cached.at < FRESH_MS) return () => { alive = false; };
    } else {
      setState((s) => ({ ...s, loading: true, error: null }));
    }
    load(path, q)
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && !cached && setState({ data: undefined, error, loading: false }));
    return () => { alive = false; };
  }, [path, qkey]);
  return state;
}
