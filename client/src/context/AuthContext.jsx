import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [volunteerProfile, setVolunteerProfile] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('frostline_token'));
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const storedToken = localStorage.getItem('frostline_token');
    if (!storedToken) {
      setUser(null);
      setVolunteerProfile(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setVolunteerProfile(data.volunteerProfile || null);
    } catch {
      localStorage.removeItem('frostline_token');
      setToken(null);
      setUser(null);
      setVolunteerProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    localStorage.setItem('frostline_token', data.token);
    setToken(data.token);
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('frostline_token', data.token);
    setToken(data.token);
    setUser(data.user);
    await refreshMe();
    return data.user;
  };

  const completeOnboarding = async (payload) => {
    const { data } = await api.post('/auth/onboarding', payload);
    setUser(data.user);
    if (data.volunteerProfile) setVolunteerProfile(data.volunteerProfile);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('frostline_token');
    setToken(null);
    setUser(null);
    setVolunteerProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        volunteerProfile,
        token,
        loading,
        login,
        register,
        completeOnboarding,
        refreshMe,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
