import { ApiError, MensajeResponse } from './auth';
import { useAuthStore } from '../store/useAuthStore';

export type RolCodigo =
  | 'admin'
  | 'supervisor'
  | 'farmaceutico'
  | 'operador'
  | 'motorizado'
  | 'cliente';

export type StaffRolCodigo =
  | 'admin'
  | 'supervisor'
  | 'farmaceutico'
  | 'operador'
  | 'motorizado';

export type EstadoUsuario = 'pendiente_activacion' | 'activo' | 'suspendido';

export const STAFF_ROLES: readonly StaffRolCodigo[] = [
  'admin',
  'supervisor',
  'farmaceutico',
  'operador',
  'motorizado',
] as const;

export const ALL_ROLES: readonly RolCodigo[] = [
  ...STAFF_ROLES,
  'cliente',
] as const;

export const USER_STATES: readonly EstadoUsuario[] = [
  'activo',
  'pendiente_activacion',
  'suspendido',
] as const;

export const ROLE_LABELS: Record<RolCodigo, string> = {
  admin: 'Administrador',
  supervisor: 'Supervisor',
  farmaceutico: 'Farmacéutico',
  operador: 'Operador de inventario',
  motorizado: 'Motorizado',
  cliente: 'Cliente',
};

export const STATE_LABELS: Record<EstadoUsuario, string> = {
  activo: 'Activo',
  pendiente_activacion: 'Pendiente de activación',
  suspendido: 'Suspendido',
};

export interface PerfilPredefinidoItem {
  codigo: RolCodigo;
  nombre: string;
  categoria: 'staff' | 'externo';
  alta_desde_backoffice: boolean;
  rol_editable: boolean;
  modulos_habilitados: string[];
  descripcion: string;
}

export interface PerfilesResponse {
  items: PerfilPredefinidoItem[];
}

export interface UsuarioAdminItem {
  id: number;
  email: string;
  rol: RolCodigo;
  estado: EstadoUsuario;
  debe_cambiar_password: boolean;
  creado_en: string;
  actualizado_en: string | null;
  creado_por: number | null;
}

export interface UsuariosListadoResponse {
  items: UsuarioAdminItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CrearUsuarioStaffInput {
  email: string;
  rol: StaffRolCodigo;
  password_inicial: string;
}

export interface ActualizarUsuarioInput {
  rol?: StaffRolCodigo;
  estado?: 'activo' | 'suspendido';
}

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

function getAuthToken(): string | null {
  return useAuthStore.getState().accessToken || localStorage.getItem('access_token');
}

async function requestAdmin<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      useAuthStore.getState().clearSession();
    }
    const detail =
      body && typeof body === 'object' && 'detail' in body
        ? String((body as { detail: unknown }).detail)
        : `Error ${response.status}`;
    throw new ApiError(response.status, detail);
  }

  return body as T;
}

export function getPerfiles(): Promise<PerfilesResponse> {
  return requestAdmin<PerfilesResponse>('/backoffice/perfiles', { method: 'GET' });
}

export function getUsuarios(params?: {
  q?: string;
  rol?: string;
  estado?: string;
  limit?: number;
  offset?: number;
}): Promise<UsuariosListadoResponse> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.rol) search.set('rol', params.rol);
  if (params?.estado) search.set('estado', params.estado);
  if (params?.limit !== undefined) search.set('limit', String(params.limit));
  if (params?.offset !== undefined) search.set('offset', String(params.offset));
  const query = search.toString();
  return requestAdmin<UsuariosListadoResponse>(
    `/backoffice/usuarios${query ? `?${query}` : ''}`,
    { method: 'GET' },
  );
}

export function getUsuario(id: number): Promise<UsuarioAdminItem> {
  return requestAdmin<UsuarioAdminItem>(`/backoffice/usuarios/${id}`, {
    method: 'GET',
  });
}

export function crearUsuarioStaff(
  payload: CrearUsuarioStaffInput,
): Promise<UsuarioAdminItem> {
  return requestAdmin<UsuarioAdminItem>('/backoffice/usuarios', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarUsuario(
  id: number,
  payload: ActualizarUsuarioInput,
): Promise<UsuarioAdminItem> {
  return requestAdmin<UsuarioAdminItem>(`/backoffice/usuarios/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function reenviarActivacion(id: number): Promise<MensajeResponse> {
  return requestAdmin<MensajeResponse>(
    `/backoffice/usuarios/${id}/reenviar-activacion`,
    { method: 'POST' },
  );
}

export function enviarRecuperacionContrasena(id: number): Promise<MensajeResponse> {
  return requestAdmin<MensajeResponse>(
    `/backoffice/usuarios/${id}/recuperar-contrasena`,
    { method: 'POST' },
  );
}
