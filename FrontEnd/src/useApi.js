import { useEffect, useState } from 'react';
import { api } from './api.js';

/** GET + trạng thái tải/lỗi; huỷ request cũ khi tham số đổi. path=null để tạm dừng. */
export function useApi(path, query) {
  const [state, setState] = useState({ data: undefined, error: null, loading: !!path });
  const qkey = JSON.stringify(query || {});
  useEffect(() => {
    if (!path) return undefined;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path, { query: JSON.parse(qkey), signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => error.name !== 'AbortError' && setState({ data: undefined, error, loading: false }));
    return () => ctrl.abort();
  }, [path, qkey]);
  return state;
}
