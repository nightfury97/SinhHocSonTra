import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { resetApiCache } from './useApi.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(r.token);
    resetApiCache();
    setUser(r.user);
    return r.user;
  }, []);
  const logout = useCallback(() => { setToken(null); resetApiCache(); setUser(null); }, []);
  /** Đổi vai trò đang làm việc (trong các vai trò tài khoản được cấp); máy chủ cấp token mới. */
  const switchRole = useCallback(async (role) => {
    const r = await api('/auth/switch-role', { method: 'POST', body: { role } });
    setToken(r.token);
    resetApiCache();
    setUser(r.user);
    return r.user;
  }, []);

  const updateProfile = useCallback(async (body) => {
    const u = await api('/auth/me', { method: 'PATCH', body });
    setUser(u);
    return u;
  }, []);

  const value = useMemo(() => ({ user, ready, login, logout, switchRole, updateProfile }), [user, ready, login, logout, switchRole, updateProfile]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
