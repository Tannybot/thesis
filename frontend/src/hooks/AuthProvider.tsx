/* Auth context — manages login state, user data, and JWT tokens */
import { useState, useEffect, type ReactNode } from 'react';
import api from '@/lib/api';
import type { User } from '@/types';
import { AuthContext } from './authContext';
import { clearAuthTokens, getAccessToken, saveAuthTokens } from '@/lib/authTokens';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load user on mount if token exists
  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      void fetchUser().catch(() => undefined);
    } else {
      setIsLoading(false);
    }
  }, []);

  async function fetchUser() {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
    } catch {
      clearAuthTokens();
      setUser(null);
      throw new Error('Unable to load your account. Please sign in again.');
    } finally {
      setIsLoading(false);
    }
  }

  async function login(email: string, password: string, remember: boolean) {
    const res = await api.post('/auth/login', { email, password });
    saveAuthTokens(res.data.access_token, res.data.refresh_token, remember);
    await fetchUser();
  }

  async function register(fullName: string, email: string, password: string, confirmPassword: string) {
    await api.post('/auth/register', {
      full_name: fullName,
      email,
      password,
      confirm_password: confirmPassword,
    });
  }

  function logout() {
    clearAuthTokens();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isAdmin: user?.role_name === 'admin',
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
