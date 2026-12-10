import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Family, FamilyRole, Gender, Language, User } from '../../shared/types';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';

export interface FamilySummary extends Family {
  role: FamilyRole;
  linkedMemberId: string | null;
  linkedMemberPhotoUrl?: string | null;
  linkedMemberGender?: Gender;
  linkedMemberName?: string | null;
}

interface ToastItem {
  id: string;
  type: 'success' | 'error';
  message: string;
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  families: FamilySummary[];
  activeFamily: FamilySummary | null;
  activeFamilyId: string | null;
  setActiveFamilyId: (id: string) => void;
  refreshFamilies: (selectId?: string) => Promise<void>;
  lang: Language;
  setLang: (lang: Language) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  loginWithToken: (token: string, user: User, defaultFamilyId?: string) => Promise<void>;
  logout: () => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [activeFamilyId, setActiveFamilyIdState] = useState<string | null>(
    () => localStorage.getItem('vamsha_family_id')
  );
  const [lang, setLangState] = useState<Language>(
    () => (localStorage.getItem('vamsha_lang') as Language) || 'en'
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(
    () => (localStorage.getItem('vamsha_theme') as 'light' | 'dark') || 'light'
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('vamsha_theme', theme);
  }, [theme]);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const setActiveFamilyId = useCallback((id: string) => {
    setActiveFamilyIdState(id);
    localStorage.setItem('vamsha_family_id', id);
  }, []);

  const setLang = useCallback(
    (next: Language) => {
      setLangState(next);
      localStorage.setItem('vamsha_lang', next);
      if (getStoredToken()) {
        apiRequest('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLang: next }),
        }).catch(() => {});
      }
    },
    []
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshFamilies = useCallback(
    async (selectId?: string) => {
      if (!getStoredToken()) return;
      const res = await apiRequest<{ families: FamilySummary[] }>('/api/families');
      setFamilies(res.families);
      const preferred = selectId || localStorage.getItem('vamsha_family_id');
      if (preferred && res.families.some((f) => f.id === preferred)) {
        setActiveFamilyId(preferred);
      } else if (res.families.length > 0) {
        setActiveFamilyId(res.families[0].id);
      } else {
        setActiveFamilyIdState(null);
      }
    },
    [setActiveFamilyId]
  );

  useEffect(() => {
    (async () => {
      try {
        const token = getStoredToken();
        if (token) {
          try {
            const me = await apiRequest<{ user: User }>('/api/auth/me');
            setUser(me.user);
            if (!localStorage.getItem('vamsha_lang')) {
              setLangState(me.user.preferredLang);
            }
            await refreshFamilies();
            return;
          } catch {
            setStoredToken(null);
          }
        }
        // Automatically start local workspace session with no sign-in barrier
        const auto = await apiRequest<{ token: string; user: User; defaultFamilyId?: string }>(
          '/api/auth/auto-session',
          { method: 'POST' }
        );
        setStoredToken(auto.token);
        setUser(auto.user);
        await refreshFamilies(auto.defaultFamilyId);
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    })();
  }, [refreshFamilies]);

  const loginWithToken = useCallback(
    async (token: string, nextUser: User, defaultFamilyId?: string) => {
      setStoredToken(token);
      setUser(nextUser);
      await refreshFamilies(defaultFamilyId);
    },
    [refreshFamilies]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setFamilies([]);
    setActiveFamilyIdState(null);
    localStorage.removeItem('vamsha_family_id');
  }, []);

  const activeFamily = families.find((f) => f.id === activeFamilyId) || families[0] || null;

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        families,
        activeFamily,
        activeFamilyId: activeFamily?.id || null,
        setActiveFamilyId,
        refreshFamilies,
        lang,
        setLang,
        theme,
        toggleTheme,
        loginWithToken,
        logout,
        notify,
      }}
    >
      {children}
      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.type === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-indigo-900 text-white dark:bg-indigo-600'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
