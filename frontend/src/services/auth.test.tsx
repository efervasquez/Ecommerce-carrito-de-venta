import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login, obtenerPerfil } from './auth';

// S-13: todos los fetch usan credentials:'include'; los POST/PATCH/DELETE adjuntan
// X-CSRF-Token leído de la cookie csrf_token (no-HttpOnly, legible en jsdom).

function mockCsrfCookie(valor: string) {
  Object.defineProperty(document, 'cookie', {
    value: `csrf_token=${valor}; other=1`,
    writable: true,
    configurable: true,
  });
}

function okResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('S-13 C11: servicios usan credentials include y X-CSRF-Token', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('login (POST) usa credentials include y adjunta X-CSRF-Token', async () => {
    mockCsrfCookie('csrf-abc');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      okResponse({
        access_token: 'tok',
        token_type: 'bearer',
        expires_in: 3600,
        usuario: { id: 1, email: 'c@e.com', rol: 'cliente' },
      }),
    );

    await login('c@e.com', 'password');

    const [, init] = fetchSpy.mock.calls[0];
    expect(init?.credentials).toBe('include');
    expect((init?.headers as Record<string, string>)['X-CSRF-Token']).toBe('csrf-abc');
  });

  it('obtenerPerfil (GET) usa credentials include sin X-CSRF-Token', async () => {
    mockCsrfCookie('csrf-abc');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      okResponse({ id: 1, email: 'c@e.com', rol: 'cliente', debe_cambiar_password: false }),
    );

    // S-13: el perfil se obtiene con la cookie (ya no recibe token).
    await (obtenerPerfil as unknown as () => Promise<unknown>)();

    const [, init] = fetchSpy.mock.calls[0];
    expect(init?.credentials).toBe('include');
    expect((init?.headers as Record<string, string>)['X-CSRF-Token']).toBeUndefined();
  });
});
