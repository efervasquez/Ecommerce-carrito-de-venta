import { create } from 'zustand';
import { ApiError, obtenerPerfil, UsuarioPublico } from '../services/auth';

interface AuthState {
  accessToken: string | null;
  usuario: UsuarioPublico | null;
  isHydrating: boolean;
  setSession: (accessToken: string, usuario: UsuarioPublico) => void;
  clearSession: () => void;
  hydrateSession: () => Promise<void>;
}

let inflightHydration: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  usuario: null,
  isHydrating: false,
  setSession: (accessToken, usuario) => {
    localStorage.setItem('access_token', accessToken);
    set({ accessToken, usuario, isHydrating: false });
  },
  clearSession: () => {
    localStorage.removeItem('access_token');
    set({ accessToken: null, usuario: null, isHydrating: false });
  },
  hydrateSession: async () => {
    const token = localStorage.getItem('access_token');
    if (!token || get().usuario !== null) {
      set({ isHydrating: false });
      return;
    }

    if (inflightHydration) {
      return inflightHydration;
    }

    set({ isHydrating: true });
    inflightHydration = (async () => {
      try {
        const perfil = await obtenerPerfil(token);
        get().setSession(token, {
          id: perfil.id,
          email: perfil.email,
          rol: perfil.rol,
          debe_cambiar_password: Boolean(perfil.debe_cambiar_password),
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          get().clearSession();
        } else {
          set({ isHydrating: false });
        }
      } finally {
        inflightHydration = null;
      }
    })();

    return inflightHydration;
  },
}));
