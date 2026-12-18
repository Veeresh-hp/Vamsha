const TOKEN_KEY = 'vamsha_token';
const SWR_PREFIX = 'vamsha_swr:';
const responseCache = new Map<string, unknown>();

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getCachedResponse<T>(path: string): T | undefined {
  if (responseCache.has(path)) {
    return responseCache.get(path) as T;
  }
  try {
    const raw = sessionStorage.getItem(`${SWR_PREFIX}${path}`);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      responseCache.set(path, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return undefined;
}

export function setCachedResponse<T>(path: string, data: T): void {
  responseCache.set(path, data);
  try {
    sessionStorage.setItem(`${SWR_PREFIX}${path}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k?.startsWith(SWR_PREFIX)) sessionStorage.removeItem(k);
      }
    } catch {
      // Ignore
    }
    return;
  }

  for (const k of Array.from(responseCache.keys())) {
    if (k.includes(prefix)) responseCache.delete(k);
  }
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(SWR_PREFIX) && k.includes(prefix)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const data = await res.json();
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    const text = await res.text().catch(() => '');
    throw new Error(text ? `Server error (${res.status}): ${text.slice(0, 120)}` : `Server unreachable or error (${res.status})`);
  }

  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET' && !path.includes('/auth/')) {
    clearApiCache('/api/families/');
  }

  if (contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return (await res.text()) as unknown as T;
}

export async function cachedGet<T>(path: string): Promise<T> {
  const data = await apiRequest<T>(path);
  setCachedResponse(path, data);
  return data;
}

export function prefetchFamilyData(familyId: string): void {
  if (!familyId || !getStoredToken()) return;
  const warmPaths = [
    `/api/families/${familyId}/dashboard`,
    `/api/families/${familyId}/members`,
    `/api/families/${familyId}/branches`,
  ];
  for (const p of warmPaths) {
    if (!getCachedResponse(p)) {
      cachedGet(p).catch(() => {});
    }
  }
}

export async function uploadImage(familyId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiRequest<{ url: string }>(`/api/families/${familyId}/upload`, {
    method: 'POST',
    body: form,
  });
  return res.url;
}
