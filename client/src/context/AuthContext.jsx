import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/authApi';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedListener,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [initializing, setInitializing] = useState(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const persistSession = useCallback((authResult) => {
    const nextToken = authResult?.token;
    const nextUser = authResult?.user ?? null;
    if (nextToken) {
      setStoredToken(nextToken);
      setToken(nextToken);
    }
    setUser(nextUser);
    return authResult;
  }, []);

  useEffect(() => {
    setUnauthorizedListener(clearSession);
    return () => setUnauthorizedListener(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    const existingToken = getStoredToken();

    if (!existingToken) {
      setInitializing(false);
      return;
    }

    (async () => {
      try {
        const currentUser = await authApi.getMe();
        if (active) {
          setUser(currentUser);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(
    async (credentials) => {
      const result = await authApi.login(credentials);
      return persistSession(result);
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const result = await authApi.register(payload);
      return persistSession(result);
    },
    [persistSession]
  );

  const demoLogin = useCallback(async () => {
    const result = await authApi.demoLogin();
    return persistSession(result);
  }, [persistSession]);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      initializing,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      demoLogin,
      logout,
    }),
    [user, token, initializing, login, register, demoLogin, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
