const TOKEN_KEY = 'vamsha_token';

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

  if (contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return (await res.text()) as unknown as T;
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
