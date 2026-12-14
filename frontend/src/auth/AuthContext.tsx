import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthUser } from '../types';
import { getMe, loginUser, signupUser } from '../services/authService';
import { clearAllCache } from '../services/Apicache';
import { resetSearchCache } from '../search/searchData';
import { useToast } from '../ui/Toast';
import { AuthModal } from './AuthModal';

type AuthMode = 'login' | 'signup';

interface AuthContextValue {
  user: AuthUser | null;
  openAuth: (mode?: AuthMode) => void;
  logout: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (fullName: string, email: string, password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<AuthMode | null>(null);
  const toast = useToast();

  // Restore a saved session; /auth/me says whether the token still works.
  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    getMe()
      .then(setUser)
      .catch(() => localStorage.removeItem('token'));
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await loginUser(email, password);
      localStorage.setItem('token', data.access_token);
      clearAllCache(); // cached responses belonged to the previous session
      resetSearchCache(); // so this user's searches are saved to their history
      setUser({ user_id: data.user_id, full_name: data.full_name, email: data.email, is_admin: data.is_admin === true });
      setMode(null);
      toast('success', `Logged in as ${data.full_name}.`);
    },
    [toast]
  );

  const signup = useCallback(
    async (fullName: string, email: string, password: string) => {
      await signupUser(fullName, email, password);
      toast('success', 'Account created. Log in to continue.');
      setMode('login');
    },
    [toast]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    clearAllCache();
    resetSearchCache();
    setUser(null);
    toast('info', 'You are logged out.');
  }, [toast]);

  const openAuth = useCallback((m: AuthMode = 'login') => setMode(m), []);

  return (
    <AuthContext.Provider value={{ user, openAuth, logout, login, signup }}>
      {children}
      <AuthModal mode={mode} onClose={() => setMode(null)} onSwitch={setMode} />
    </AuthContext.Provider>
  );
}
