import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Family, FamilyRole, Gender, Language, User } from '../../shared/types';
import { apiRequest, clearApiCache, getStoredToken, prefetchFamilyData, setStoredToken } from '../lib/api';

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
  loginWithToken: (
    token: string,
    user: User,
    defaultFamilyId?: string,
    preloadedFamilies?: FamilySummary[]
  ) => Promise<void>;
  quickSignIn: (email: string) => Promise<void>;
  logout: () => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}

const USER_CACHE_KEY = 'vamsha_user_cache';
const FAMILIES_CACHE_KEY = 'vamsha_families_cache';

function readCachedJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCachedJson(key: string, val: unknown): void {
  try {
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage errors
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialToken = getStoredToken();
  const initialCachedUser = initialToken ? readCachedJson<User>(USER_CACHE_KEY) : null;
  const initialCachedFamilies = initialToken ? readCachedJson<FamilySummary[]>(FAMILIES_CACHE_KEY) || [] : [];

  const [user, setUser] = useState<User | null>(initialCachedUser);
  const [authLoading, setAuthLoading] = useState<boolean>(!(initialToken && initialCachedUser));
  const [families, setFamilies] = useState<FamilySummary[]>(initialCachedFamilies);
  const [activeFamilyId, setActiveFamilyIdState] = useState<string | null>(
    () => localStorage.getItem('vamsha_family_id') || initialCachedFamilies[0]?.id || null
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
    prefetchFamilyData(id);
  }, []);

  const applyFamilies = useCallback(
    (nextFamilies: FamilySummary[], selectId?: string) => {
      setFamilies(nextFamilies);
      writeCachedJson(FAMILIES_CACHE_KEY, nextFamilies);
      const preferred = selectId || localStorage.getItem('vamsha_family_id');
      if (preferred && nextFamilies.some((f) => f.id === preferred)) {
        setActiveFamilyId(preferred);
      } else if (nextFamilies.length > 0) {
        setActiveFamilyId(nextFamilies[0].id);
      } else {
        setActiveFamilyIdState(null);
      }
    },
    [setActiveFamilyId]
  );

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem('vamsha_lang', next);
    if (getStoredToken()) {
      apiRequest('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLang: next }),
      }).catch(() => {});
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshFamilies = useCallback(
    async (selectId?: string) => {
      if (!getStoredToken()) return;
      const res = await apiRequest<{ families: FamilySummary[] }>('/api/families');
      applyFamilies(res.families, selectId);
    },
    [applyFamilies]
  );

  const applyAuthSession = useCallback(
    async (token: string, nextUser: User, defaultFamilyId?: string, preloadedFamilies?: FamilySummary[]) => {
      clearApiCache();
      setStoredToken(token);
      setUser(nextUser);
      writeCachedJson(USER_CACHE_KEY, nextUser);
      if (preloadedFamilies) {
        applyFamilies(preloadedFamilies, defaultFamilyId);
      } else {
        await refreshFamilies(defaultFamilyId);
      }
    },
    [applyFamilies, refreshFamilies]
  );

  useEffect(() => {
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const autoEmail = params.get('email')?.trim();
        if (autoEmail) {
          try {
            const res = await apiRequest<{
              token: string;
              user: User;
              families?: FamilySummary[];
              defaultFamilyId?: string;
            }>('/api/auth/quick-signin', {
              method: 'POST',
              body: JSON.stringify({ email: autoEmail }),
            });
            await applyAuthSession(res.token, res.user, res.defaultFamilyId, res.families);
            params.delete('email');
            const cleanQuery = params.toString();
            window.history.replaceState(null, '', `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`);
            return;
          } catch {
            // Fall through to stored session if email is not in trusted auto-signin list
          }
        }

        const token = getStoredToken();
        if (token) {
          try {
            const me = await apiRequest<{ user: User; families?: FamilySummary[] }>('/api/auth/me');
            setUser(me.user);
            writeCachedJson(USER_CACHE_KEY, me.user);
            if (!localStorage.getItem('vamsha_lang')) {
              setLangState(me.user.preferredLang);
            }
            if (me.families) {
              applyFamilies(me.families);
            } else {
              await refreshFamilies();
            }
            return;
          } catch {
            setStoredToken(null);
            writeCachedJson(USER_CACHE_KEY, null);
            writeCachedJson(FAMILIES_CACHE_KEY, null);
          }
        }

        // Automatically start frictionless workspace session when no account token is present
        const auto = await apiRequest<{
          token: string;
          user: User;
          families?: FamilySummary[];
          defaultFamilyId?: string;
        }>('/api/auth/auto-session', { method: 'POST' });
        await applyAuthSession(auto.token, auto.user, auto.defaultFamilyId, auto.families);
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    })();
  }, [applyAuthSession, applyFamilies, refreshFamilies]);

  const loginWithToken = useCallback(
    async (token: string, nextUser: User, defaultFamilyId?: string, preloadedFamilies?: FamilySummary[]) => {
      await applyAuthSession(token, nextUser, defaultFamilyId, preloadedFamilies);
    },
    [applyAuthSession]
  );

  const quickSignIn = useCallback(
    async (email: string) => {
      const res = await apiRequest<{
        token: string;
        user: User;
        families?: FamilySummary[];
        defaultFamilyId?: string;
      }>('/api/auth/quick-signin', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      await applyAuthSession(res.token, res.user, res.defaultFamilyId, res.families);
    },
    [applyAuthSession]
  );

  const logout = useCallback(() => {
    clearApiCache();
    setStoredToken(null);
    setUser(null);
    setFamilies([]);
    setActiveFamilyIdState(null);
    localStorage.removeItem('vamsha_family_id');
    writeCachedJson(USER_CACHE_KEY, null);
    writeCachedJson(FAMILIES_CACHE_KEY, null);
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
        quickSignIn,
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
                : 'bg-[#193D32] text-white dark:bg-[#2A4D42]'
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
