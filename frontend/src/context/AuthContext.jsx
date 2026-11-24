import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({
    loading: true,
    authenticated: false,
    user: null,
    organization: null,
    permissions: [],
    unreadNotifications: 0,
  });

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.get('/auth/session');
      if (!res.data?.authenticated) {
        setSession({
          loading: false,
          authenticated: false,
          user: null,
          organization: null,
          permissions: [],
          unreadNotifications: 0,
        });
        return false;
      }
      setSession({
        loading: false,
        authenticated: true,
        user: res.data.user,
        organization: res.data.organization,
        permissions: res.data.permissions || [],
        unreadNotifications: res.data.unreadNotifications || 0,
      });
      return true;
    } catch {
      setSession({
        loading: false,
        authenticated: false,
        user: null,
        organization: null,
        permissions: [],
        unreadNotifications: 0,
      });
      return false;
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async ({ organizationSlug, email, password }) => {
    const res = await api.post('/auth/login', { organizationSlug, email, password });
    setSession({
      loading: false,
      authenticated: true,
      user: res.data.user,
      organization: res.data.organization,
      permissions: res.data.permissions || [],
      unreadNotifications: res.data.unreadNotifications || 0,
    });
    return res.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Limpiar estado local incluso si expiró
    }
    setSession({
      loading: false,
      authenticated: false,
      user: null,
      organization: null,
      permissions: [],
      unreadNotifications: 0,
    });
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
