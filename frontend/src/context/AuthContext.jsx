import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, onSessionRevalidation } from '../services/api.js';

const AuthContext = createContext(null);
const emptySession = {
  loading: false,
  authenticated: false,
  user: null,
  organization: null,
  permissions: [],
  unreadNotifications: 0,
};

function authenticatedSession(data) {
  return {
    loading: false,
    authenticated: true,
    user: data.user,
    organization: data.organization,
    permissions: data.permissions || [],
    unreadNotifications: data.unreadNotifications || 0,
  };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ ...emptySession, loading: true });
  const [sessionError, setSessionError] = useState('');
  const pendingRefresh = useRef(null);

  const cancelRefresh = useCallback(() => {
    pendingRefresh.current?.controller.abort();
    pendingRefresh.current = null;
  }, []);

  const refreshMe = useCallback(() => {
    if (pendingRefresh.current) return pendingRefresh.current.promise;
    const task = { controller: new AbortController() };
    const { signal } = task.controller;
    task.promise = (async () => {
      try {
        const { data } = await api.get('/auth/session', { signal });
        if (signal.aborted) return false;
        setSessionError('');
        setSession((previous) => {
          if (!data.authenticated) return { ...emptySession, expired: previous.authenticated || previous.expired };
          const next = authenticatedSession(data);
          if (previous.permissions.join(' ') === next.permissions.join(' ')) next.permissions = previous.permissions;
          return next;
        });
        return data.authenticated;
      } catch (error) {
        if (!signal.aborted) {
          setSessionError(error.message);
          setSession((previous) => ({ ...previous, loading: false }));
        }
        return false;
      } finally {
        if (pendingRefresh.current === task) pendingRefresh.current = null;
      }
    })();
    pendingRefresh.current = task;
    return task.promise;
  }, []);

  useEffect(() => {
    const unsubscribe = onSessionRevalidation(refreshMe);
    window.addEventListener('focus', refreshMe);
    refreshMe();
    return () => {
      unsubscribe();
      window.removeEventListener('focus', refreshMe);
      cancelRefresh();
    };
  }, [cancelRefresh, refreshMe]);

  const login = async ({ organizationSlug, email, password }) => {
    const res = await api.post('/auth/login', { organizationSlug, email, password });
    cancelRefresh();
    setSessionError('');
    setSession(authenticatedSession(res.data));
    return res.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Limpiar estado local incluso si expiró
    }
    cancelRefresh();
    setSessionError('');
    setSession(emptySession);
  };

  const hasPermission = useCallback(
    (perm) => session.permissions.includes(perm),
    [session.permissions],
  );

  const hasAnyPermission = useCallback(
    (...perms) => perms.some((p) => session.permissions.includes(p)),
    [session.permissions],
  );

  const setUnreadNotifications = useCallback((count) => {
    setSession((prev) => ({ ...prev, unreadNotifications: count }));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...session,
        sessionError,
        login,
        logout,
        refreshMe,
        hasPermission,
        hasAnyPermission,
        setUnreadNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
