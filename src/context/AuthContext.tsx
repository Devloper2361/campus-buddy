import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiClient,
  setInMemorySessionToken,
  type StudentRegistrationInput,
} from '../services/api';
import type { AuthUser, UserRole } from '../types/campus';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authMode: 'demo';
  firebaseConnected: boolean;
  login: (role: UserRole, identifier: string, password: string) => Promise<void>;
  registerStudent: (input: StudentRegistrationInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [firebaseConnected, setFirebaseConnected] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.getSession();
        if (!active) return;
        setFirebaseConnected(res.firebaseConnected);
        if (res.authenticated && res.user) {
          if (res.sessionToken) {
            setInMemorySessionToken(res.sessionToken);
          }
          setUser(res.user);
        } else {
          setInMemorySessionToken(null);
          setUser(null);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (role: UserRole, identifier: string, password: string) => {
    const res = await apiClient.login({ role, identifier, password });
    setInMemorySessionToken(res.sessionToken);
    setFirebaseConnected(res.firebaseConnected);
    setUser(res.user);
  }, []);

  const registerStudent = useCallback(async (input: StudentRegistrationInput) => {
    const res = await apiClient.registerStudent(input);
    setInMemorySessionToken(res.sessionToken);
    setFirebaseConnected(res.firebaseConnected);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.logout();
    } finally {
      setInMemorySessionToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authMode: 'demo',
        firebaseConnected,
        login,
        registerStudent,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
