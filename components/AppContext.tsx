'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthSession, DatasetMode, DatasetStore } from '@/lib/types';
import {
  authenticateUser,
  loadDataset,
  loadSavedSession,
  resetDataset,
  saveSession,
} from '@/lib/db';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  session: AuthSession | null;
  store: DatasetStore | null;
  activeMode: DatasetMode;
  initializing: boolean;
  toasts: ToastItem[];
  notify: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  login: (
    mode: DatasetMode,
    username: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  setActiveMode: (mode: DatasetMode) => void;
  updateStore: (next: DatasetStore) => void;
  updateSession: (next: AuthSession) => void;
  resetDemoMode: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [store, setStore] = useState<DatasetStore | null>(null);
  const [activeMode, setActiveModeState] = useState<DatasetMode>('demo');
  const [initializing, setInitializing] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const saved = loadSavedSession();
      if (saved) {
        const loadedStore = await loadDataset(saved.mode);
        const stillValid = loadedStore.users.find(
          (u) => u.id === saved.userId && u.isActive
        );
        if (!cancelled) {
          if (stillValid) {
            setSession(saved);
            setActiveModeState(saved.mode);
            setStore(loadedStore);
          } else {
            saveSession(null);
            setActiveModeState('demo');
          }
          setInitializing(false);
        }
      } else {
        if (!cancelled) {
          setInitializing(false);
        }
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (mode: DatasetMode, username: string, password: string) => {
      const res = await authenticateUser(mode, username, password);
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      setSession(res.session);
      setActiveModeState(mode);
      setStore(res.store);
      notify('success', `Selamat datang, ${res.session.fullName}`);
      return { ok: true };
    },
    [notify]
  );

  const logout = useCallback(() => {
    saveSession(null);
    setSession(null);
    setStore(null);
    notify('info', 'Anda telah keluar dari sistem.');
  }, [notify]);

  const setActiveMode = useCallback((mode: DatasetMode) => {
    setActiveModeState(mode);
  }, []);

  const updateStore = useCallback((next: DatasetStore) => {
    setStore(next);
  }, []);

  const updateSession = useCallback((next: AuthSession) => {
    saveSession(next);
    setSession(next);
  }, []);

  const resetDemoMode = useCallback(async () => {
    if (activeMode !== 'demo') return;
    const fresh = await resetDataset('demo');
    setStore(fresh);
    notify('success', 'Data demonstrasi berhasil diatur ulang ke kondisi awal.');
  }, [activeMode, notify]);

  return (
    <AppContext.Provider
      value={{
        session,
        store,
        activeMode,
        initializing,
        toasts,
        notify,
        dismissToast,
        login,
        logout,
        setActiveMode,
        updateStore,
        updateSession,
        resetDemoMode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
