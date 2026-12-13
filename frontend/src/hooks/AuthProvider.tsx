/* Auth context — manages login state, user data, and JWT tokens */
import { useState, useEffect, type ReactNode } from 'react';
import api from '@/lib/api';
import type { User } from '@/types';
import { AuthContext } from './authContext';
import { clearLegacyTokens } from '@/lib/authTokens';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    clearLegacyTokens();
    void fetchUser().catch(() => undefined);
  }, []);

  async function fetchUser() {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
    } catch {
      setUser(null);
      throw new Error('Unable to load your account. Please sign in again.');
    } finally {
      setIsLoading(false);
    }
  }

  async function login(email: string, password: string, remember: boolean) {
    await api.post('/auth/session', { email, password, remember });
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

  async function logout() {
    try {
      await api.post('/auth/logout');
      setUser(null);
    } catch {
      window.alert('Could not confirm sign-out. Check your connection and try again.');
    }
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
