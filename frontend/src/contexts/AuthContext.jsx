import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api/client.js';

const AuthContext = createContext(null);

let inFlightBootstrap = null;

function requestBootstrapRefresh() {
  if (!inFlightBootstrap) {
    inFlightBootstrap = apiClient.post('/auth/refresh').finally(() => {
      setTimeout(() => {
        inFlightBootstrap = null;
      }, 100);
    });
  }
  return inFlightBootstrap;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    apiClient.setAccessToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiClient.post('/auth/refresh');
      if (data?.accessToken) {
        apiClient.setAccessToken(data.accessToken);
      }
      if (data?.user) {
        setUser(data.user);
      }
      return data;
    } catch (err) {
      clearSession();
      throw err;
    }
  }, [clearSession]);

  useEffect(() => {
    apiClient.setOnAuthFailure(clearSession);
    return () => {
      apiClient.setOnAuthFailure(null);
    };
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const data = await requestBootstrapRefresh();
        if (!active) return;
        if (data?.accessToken) {
          apiClient.setAccessToken(data.accessToken);
        }
        setUser(data?.user || null);
      } catch {
        if (!active) return;
        apiClient.setAccessToken(null);
        setUser(null);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await apiClient.post('/auth/login', credentials);
    if (data?.mfaRequired) {
      return data;
    }
    if (data?.accessToken) {
      apiClient.setAccessToken(data.accessToken);
    }
    setUser(data?.user || null);
    return data;
  }, []);

  const login2fa = useCallback(async ({ mfaToken, code }) => {
    const data = await apiClient.post('/auth/login/2fa', { mfaToken, code });
    if (data?.accessToken) {
      apiClient.setAccessToken(data.accessToken);
    }
    setUser(data?.user || null);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await apiClient.post('/auth/register', payload);
    if (data?.accessToken) {
      apiClient.setAccessToken(data.accessToken);
    }
    if (data?.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    login2fa,
    register,
    logout,
    refreshSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return ctx;
}
