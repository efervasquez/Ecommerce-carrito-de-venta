import { create } from 'zustand';
import { ApiError, obtenerPerfil, UsuarioPublico } from '../services/auth';

interface AuthState {
  accessToken: string | null;
  usuario: UsuarioPublico | null;
  isHydrating: boolean;
  setSession: (accessToken: string | null, usuario: UsuarioPublico | null) => void;
  clearSession: () => void;
  hydrateSession: () => Promise<void>;
}

let inflightHydration: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  usuario: null,
  isHydrating: false,
  // S-13: la sesion vive en la cookie HttpOnly; aqui solo se refleja en memoria
  // (sin tocar localStorage).
  setSession: (accessToken, usuario) => {
    set({ accessToken, usuario, isHydrating: false });
  },
  clearSession: () => {
    set({ accessToken: null, usuario: null, isHydrating: false });
  },
  hydrateSession: async () => {
    if (get().usuario !== null) {
      set({ isHydrating: false });
      return;
    }

    if (inflightHydration) {
      return inflightHydration;
    }

    set({ isHydrating: true });
    inflightHydration = (async () => {
      try {
        const perfil = await obtenerPerfil();
        get().setSession(null, {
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
