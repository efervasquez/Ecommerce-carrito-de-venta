import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from './useAuthStore';

// S-13: la sesión vive en la cookie HttpOnly; el store no debe tocar localStorage.
// Se mockea el servicio para que hydrateSession no haga red.
vi.mock('../services/auth', () => ({
  ApiError: class ApiError extends Error {
    status = 0;
    detail = '';
  },
  obtenerPerfil: vi.fn().mockResolvedValue({
    id: 1,
    email: 'cliente@ejemplo.com',
    rol: 'cliente',
    debe_cambiar_password: false,
  }),
}));

describe('S-13 C10: useAuthStore no usa localStorage para access_token', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    useAuthStore.setState({ accessToken: null, usuario: null, isHydrating: false });
  });

  it('setSession no escribe access_token en localStorage', () => {
    const setSpy = vi.spyOn(Storage.prototype, 'setItem');
    useAuthStore
      .getState()
      .setSession('token-dummy', { id: 1, email: 'cliente@ejemplo.com', rol: 'cliente' });
    const claves = setSpy.mock.calls.map((c) => c[0]);
    expect(claves).not.toContain('access_token');
  });

  it('clearSession no remueve access_token de localStorage', () => {
    localStorage.setItem('access_token', 'valor-previo');
    const removeSpy = vi.spyOn(Storage.prototype, 'removeItem');
    useAuthStore.getState().clearSession();
    const claves = removeSpy.mock.calls.map((c) => c[0]);
    expect(claves).not.toContain('access_token');
  });

  it('hydrateSession no lee access_token de localStorage', async () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem');
    await useAuthStore.getState().hydrateSession();
    const claves = getSpy.mock.calls.map((c) => c[0]);
    expect(claves).not.toContain('access_token');
  });
});
