const CSRF_METHODS = new Set(['POST', 'PATCH', 'DELETE']);

export function csrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('csrf_token='));
  return match ? decodeURIComponent(match.slice('csrf_token='.length)) : '';
}

export function csrfHeaders(method?: string): Record<string, string> {
  const m = (method ?? 'GET').toUpperCase();
  if (!CSRF_METHODS.has(m)) return {};
  const token = csrfToken();
  return token ? { 'X-CSRF-Token': token } : {};
}
