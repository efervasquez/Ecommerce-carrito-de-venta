import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas de caja negra Frontend para HU-12 (Usuarios y Perfiles RBAC, cambio obligatorio
 * de contraseña en 1.er login, guardia global debe_cambiar_password, PA-08, PA-10, PA-12 A,
 * DA-01 B, DA-02 A, DA-06 A, H-01 y H-05).
 *
 * Fuente de verdad: `contratos/CONTRATO-HU-12.md` (v1.0, Aprobado 2026-12-14).
 * Escritas estrictamente contra la interfaz observable (rutas, headings, labels, ARIA,
 * contratos HTTP y estado del store público), sin acoplarse a internals del DEV.
 */

const FRONTEND_ROOT = path.resolve(__dirname, '..');

const PERFILES_FIXTURE = {
  items: [
    {
      codigo: 'admin',
      nombre: 'Administrador',
      categoria: 'staff',
      alta_desde_backoffice: true,
      rol_editable: true,
      modulos_habilitados: ['Despacho', 'Inventario', 'Reclamos', 'Reportes', 'Usuarios y Perfiles', 'Estado del sistema'],
      descripcion: 'Control administrativo integral del sistema.',
    },
    {
      codigo: 'supervisor',
      nombre: 'Supervisor',
      categoria: 'staff',
      alta_desde_backoffice: true,
      rol_editable: true,
      modulos_habilitados: ['Reportes', 'Estado del sistema'],
      descripcion: 'Supervisión de indicadores y salud operativa.',
    },
    {
      codigo: 'farmaceutico',
      nombre: 'Farmacéutico',
      categoria: 'staff',
      alta_desde_backoffice: true,
      rol_editable: true,
      modulos_habilitados: ['Despacho', 'Reclamos (consulta)', 'Reportes'],
      descripcion: 'Gestión de despacho, validación farmacéutica y reportes.',
    },
    {
      codigo: 'operador',
      nombre: 'Operador de Inventario',
      categoria: 'staff',
      alta_desde_backoffice: true,
      rol_editable: true,
      modulos_habilitados: ['Inventario', 'Reclamos (consulta)', 'Reportes'],
      descripcion: 'Contingencia de inventario, stock y reportes.',
    },
    {
      codigo: 'motorizado',
      nombre: 'Motorizado',
      categoria: 'staff',
      alta_desde_backoffice: true,
      rol_editable: true,
      modulos_habilitados: ['Hoja de ruta', 'Reclamos (inspección en campo)'],
      descripcion: 'Entregas en campo y verificación de reclamos.',
    },
    {
      codigo: 'cliente',
      nombre: 'Cliente',
      categoria: 'externo',
      alta_desde_backoffice: false,
      rol_editable: false,
      modulos_habilitados: ['Tienda pública', 'Pedidos', 'Reclamos'],
      descripcion: 'Cuenta externa creada por autoregistro con consentimiento LPDP.',
    },
  ],
};

const USUARIOS_FIXTURE = {
  items: [
    {
      id: 1,
      email: 'admin@boticalaluz.pe',
      rol: 'admin',
      estado: 'activo',
      debe_cambiar_password: false,
      creado_en: '2026-12-01T10:00:00Z',
      actualizado_en: null,
      creado_por: null,
    },
    {
      id: 10,
      email: 'qf.despacho@boticalaluz.pe',
      rol: 'farmaceutico',
      estado: 'activo',
      debe_cambiar_password: true,
      creado_en: '2026-12-10T10:00:00Z',
      actualizado_en: null,
      creado_por: 1,
    },
    {
      id: 20,
      email: 'cliente.pendiente@ejemplo.com',
      rol: 'cliente',
      estado: 'pendiente_activacion',
      debe_cambiar_password: false,
      creado_en: '2026-12-12T10:00:00Z',
      actualizado_en: null,
      creado_por: null,
    },
    {
      id: 21,
      email: 'operador.suspendido@boticalaluz.pe',
      rol: 'operador',
      estado: 'suspendido',
      debe_cambiar_password: false,
      creado_en: '2026-12-11T10:00:00Z',
      actualizado_en: '2026-12-13T10:00:00Z',
      creado_por: 1,
    },
  ],
  total: 4,
  limit: 20,
  offset: 0,
};

function okJson(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status < 400,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
    headers: { get: () => 'application/json' },
  });
}

function renderAppAt(route: string) {
  window.history.pushState({}, '', route);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

function LocationDisplay() {
  const location = useLocation();
  return (
    <span data-testid="current-location" aria-hidden="true">
      {`${location.pathname}${location.search}`}
    </span>
  );
}

function buildApiMock(overrides?: (url: string, init?: RequestInit) => Promise<any> | null) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (overrides) {
      const custom = overrides(url, init);
      if (custom) return custom;
    }
    if (url.includes('/api/v1/backoffice/perfiles')) {
      return okJson(PERFILES_FIXTURE);
    }
    if (url.match(/\/api\/v1\/backoffice\/usuarios\/\d+\/reenviar-activacion/)) {
      return okJson({ message: 'Enlace de activación reenviado correctamente.' });
    }
    if (url.match(/\/api\/v1\/backoffice\/usuarios\/\d+\/recuperar-contrasena/)) {
      return okJson({ message: 'Enlace de recuperación de contraseña enviado correctamente.' });
    }
    const detailMatch = url.match(/\/api\/v1\/backoffice\/usuarios\/(\d+)$/);
    if (detailMatch) {
      const id = Number(detailMatch[1]);
      const found = USUARIOS_FIXTURE.items.find((u) => u.id === id);
      if (!found) return okJson({ detail: 'Usuario no encontrado.' }, 404);
      if (init?.method?.toUpperCase() === 'PATCH') {
        const patch = init.body ? JSON.parse(String(init.body)) : {};
        return okJson({ ...found, ...patch, actualizado_en: '2026-12-14T12:00:00Z' });
      }
      return okJson(found);
    }
    if (url.includes('/api/v1/backoffice/usuarios')) {
      if (init?.method?.toUpperCase() === 'POST') {
        const body = init.body ? JSON.parse(String(init.body)) : {};
        return okJson(
          {
            id: 99,
            email: body.email,
            rol: body.rol,
            estado: 'activo',
            debe_cambiar_password: true,
            creado_en: '2026-12-14T12:00:00Z',
            actualizado_en: null,
            creado_por: 1,
          },
          201,
        );
      }
      return okJson(USUARIOS_FIXTURE);
    }
    if (url.includes('/api/v1/backoffice/reportes/ventas')) {
      return okJson({
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-14',
        total_ordenes: 5,
        unidades_vendidas: 12,
        monto_total_facturado: 240.5,
        moneda: 'PEN',
      });
    }
    if (url.includes('/api/v1/backoffice/reportes/pedidos-balance')) {
      return okJson({
        balance: {
          Registrado: 2,
          'Preparando producto': 1,
          'En camino': 1,
          Entregado: 1,
        },
        total_pedidos: 5,
      });
    }
    if (url.includes('/api/v1/backoffice/reportes/inventario-critico')) {
      return okJson({
        stock_bajo: [{ producto_id: 55, nombre: 'Amoxicilina 500mg', stock_disponible: 2 }],
        quiebres: [{ producto_id: 56, nombre: 'Omeprazol 20mg', stock_disponible: 0 }],
        mayor_rotacion: [{ producto_id: 57, nombre: 'Ibuprofeno 400mg', unidades_vendidas: 8 }],
      });
    }
    if (url.includes('/api/v1/health')) {
      return okJson({ status: 'ok', mysql: 'connected', rabbitmq: 'connected' });
    }
    if (url.includes('/api/v1/carrito')) {
      return okJson({ items: [], total_items: 0, subtotal: 0, moneda: 'PEN' });
    }
    if (url.includes('/api/v1/catalogo')) {
      return okJson({ items: [], total: 0 });
    }
    return okJson({ items: [] });
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

describe('HU-12 Frontend — Usuarios RBAC, Cambio Obligatorio, PA-08, PA-10, PA-12 A, DA-01 B y H-05', () => {
  // =========================================================================
  // 1. Zod (DA-06 A) y Rutas / React.lazy en App.tsx
  // =========================================================================
  describe('1. Dependencia Zod (DA-06 A) y 4 rutas nuevas con React.lazy en App.tsx', () => {
    it('incluye zod en dependencies de frontend/package.json', () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(FRONTEND_ROOT, 'package.json'), 'utf-8'));
      expect(pkg.dependencies?.zod, 'zod debe estar instalado en dependencies (DA-06 A)').toBeTruthy();
    });

    it('declara las 4 rutas nuevas en App.tsx y carga las vistas de usuarios con React.lazy', () => {
      const appSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'src', 'App.tsx'), 'utf-8');
      for (const route of [
        '/backoffice/usuarios',
        '/backoffice/usuarios/nuevo',
        '/backoffice/usuarios/:id/editar',
        '/cambiar-contrasena',
      ]) {
        expect(appSrc, `Falta ruta ${route} en App.tsx`).toContain(route);
      }
      for (const lazyView of ['BackofficeUsuarios', 'UsuarioForm', 'UsuarioEditar']) {
        const regex = new RegExp(
          `(?:React\\.)?lazy\\s*\\([\\s\\S]{0,180}import\\s*\\(\\s*['"][^'"]*${lazyView}['"]\\s*\\)`,
        );
        expect(appSrc, `${lazyView} debe cargarse con React.lazy`).toMatch(regex);
      }
    });
  });

  // =========================================================================
  // 2. HU-12-S1: Panel Usuarios y Perfiles (/backoffice/usuarios)
  // =========================================================================
  describe('2. HU-12-S1 — Panel Usuarios y Perfiles (/backoffice/usuarios)', () => {
    it('admin ve h1 "Usuarios y Perfiles", CTA "Nuevo usuario de staff", 6 perfiles de solo lectura y tabla estricta sin PII extra', async () => {
      const fetchMock = buildApiMock();
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      renderAppAt('/backoffice/usuarios');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Usuarios y Perfiles' }),
      ).not.toBeNull();

      // Botón o enlace Nuevo usuario de staff -> /backoffice/usuarios/nuevo
      const newCta =
        screen.queryByRole('link', { name: /Nuevo usuario de staff/i }) ??
        screen.queryByRole('button', { name: /Nuevo usuario de staff/i });
      expect(newCta, 'Debe existir CTA "Nuevo usuario de staff"').not.toBeNull();
      if (newCta?.tagName === 'A') {
        expect(newCta.getAttribute('href')).toBe('/backoffice/usuarios/nuevo');
      }

      // Panel informativo de los 6 perfiles predefinidos sin botones CRUD de perfiles
      await waitFor(() => {
        expect(screen.getAllByText(/Administrador/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Farmacéutico/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Operador de Inventario/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Motorizado/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Supervisor/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Cliente/i).length).toBeGreaterThan(0);
      });
      expect(screen.queryByRole('button', { name: /nuevo perfil|crear perfil|eliminar perfil/i })).toBeNull();

      // Columnas estrictas de la tabla (sin columnas de nombre/teléfono/DNI/historial).
      // La tabla solo se monta cuando el fetch de usuarios resuelve (loading=false):
      // se espera de forma asíncrona para no depender del orden en que resuelven
      // /backoffice/perfiles y /backoffice/usuarios (flaky con maxWorkers=2).
      const headers = (
        await screen.findAllByRole('columnheader', { timeout: 5000 })
      ).map((th) => th.textContent?.trim());
      expect(headers).toEqual([
        'Correo electrónico',
        'Perfil',
        'Estado',
        'Fecha de creación',
        'Acciones',
      ]);

      // Muestra tanto staff como clientes
      expect(screen.getByText('qf.despacho@boticalaluz.pe')).not.toBeNull();
      expect(screen.getByText('cliente.pendiente@ejemplo.com')).not.toBeNull();
    });

    it('soporta búsqueda por correo y filtros por Perfil y Estado hacia GET /api/v1/backoffice/usuarios', async () => {
      const fetchMock = buildApiMock();
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      const { container } = renderAppAt('/backoffice/usuarios');
      await screen.findByRole('heading', { level: 1, name: 'Usuarios y Perfiles' });

      const searchInput =
        (screen.queryByRole('searchbox') as HTMLInputElement | null) ??
        (container.querySelector('input[type="search"], input[name="q"], input[placeholder*="correo" i]') as HTMLInputElement | null);
      expect(searchInput, 'Debe existir un buscador por correo').not.toBeNull();

      fireEvent.change(searchInput!, { target: { value: 'operador' } });

      const selects = Array.from(container.querySelectorAll('select'));
      expect(selects.length, 'Deben existir filtros por Perfil y Estado').toBeGreaterThanOrEqual(2);

      // Aplicar filtro por rol y estado
      const rolSelect = selects.find((s) =>
        Array.from(s.options).some((o) => o.value === 'cliente'),
      );
      const estadoSelect = selects.find((s) =>
        Array.from(s.options).some((o) => o.value === 'pendiente_activacion'),
      );
      expect(rolSelect).toBeDefined();
      expect(estadoSelect).toBeDefined();

      fireEvent.change(rolSelect!, { target: { value: 'cliente' } });
      fireEvent.change(estadoSelect!, { target: { value: 'pendiente_activacion' } });

      const searchBtn = screen.getByRole('button', { name: /Buscar/i });
      fireEvent.click(searchBtn);

      await waitFor(() => {
        const calls = fetchMock.mock.calls.map(([u]) => String(u));
        expect(
          calls.some(
            (u) =>
              u.includes('/api/v1/backoffice/usuarios') &&
              u.includes('rol=cliente') &&
              u.includes('estado=pendiente_activacion'),
          ),
        ).toBe(true);
      });
    });

    it('bloquea /backoffice/usuarios con 403 Acceso restringido para roles distintos de admin', async () => {
      vi.stubGlobal('fetch', buildApiMock());
      const nonAdmins = [
        { rol: 'supervisor', expectedReturn: '/backoffice/reportes' },
        { rol: 'farmaceutico', expectedReturn: '/backoffice/despacho' },
        { rol: 'operador', expectedReturn: '/backoffice/inventario' },
        { rol: 'motorizado', expectedReturn: '/despacho' },
        { rol: 'cliente', expectedReturn: '/catalogo' },
      ];

      for (const { rol, expectedReturn } of nonAdmins) {
        useAuthStore.getState().setSession(`tok-${rol}`, {
          id: 50,
          email: `${rol}@boticalaluz.pe`,
          rol,
          debe_cambiar_password: false,
        });
        const v = renderAppAt('/backoffice/usuarios');
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        expect(screen.queryByRole('heading', { level: 1, name: 'Usuarios y Perfiles' })).toBeNull();
        expect(
          screen.getAllByRole('link').some((a) => a.getAttribute('href') === expectedReturn),
          `Rol ${rol} debe ver enlace de retorno a ${expectedReturn}`,
        ).toBe(true);
        v.unmount();
      }
    });
  });

  // =========================================================================
  // 3. HU-12-S2: Crear usuario de staff (/backoffice/usuarios/nuevo)
  // =========================================================================
  describe('3. HU-12-S2 — Crear usuario de staff (/backoffice/usuarios/nuevo)', () => {
    it('expone exactamente 5 perfiles de staff (SIN cliente), valida con Zod antes de enviar, crea staff y maneja 409', async () => {
      let forceConflict = false;
      const fetchMock = buildApiMock((url, init) => {
        if (url.includes('/api/v1/backoffice/usuarios') && init?.method?.toUpperCase() === 'POST') {
          if (forceConflict) {
            return okJson({ detail: 'El correo electrónico ya se encuentra registrado.' }, 409);
          }
        }
        return null;
      });
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      const { container } = renderAppAt('/backoffice/usuarios/nuevo');
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Nuevo usuario de staff' }),
      ).not.toBeNull();

      const emailInput = container.querySelector('#email') as HTMLInputElement;
      const rolSelect = container.querySelector('#rol') as HTMLSelectElement;
      const pwInput = container.querySelector('#password') as HTMLInputElement;
      const submitBtn = screen.getByRole('button', { name: 'Crear usuario de staff' });

      expect(emailInput).not.toBeNull();
      expect(rolSelect).not.toBeNull();
      expect(pwInput).not.toBeNull();
      expect(pwInput.type).toBe('password');
      expect(pwInput.getAttribute('autocomplete')).toBe('new-password');

      // Exactamente 5 opciones de staff, SIN cliente
      const optionValues = Array.from(rolSelect.options)
        .map((o) => o.value)
        .filter((v) => v !== '');
      expect(new Set(optionValues)).toEqual(
        new Set(['admin', 'supervisor', 'farmaceutico', 'operador', 'motorizado']),
      );
      expect(optionValues).not.toContain('cliente');

      // Validación Zod bloquea contraseña débil sin enviar POST
      fireEvent.change(emailInput, { target: { value: 'nuevo.qf@boticalaluz.pe' } });
      fireEvent.change(rolSelect, { target: { value: 'farmaceutico' } });
      fireEvent.change(pwInput, { target: { value: 'debil' } });
      fireEvent.click(submitBtn);

      expect(
        fetchMock.mock.calls.some(
          ([u, i]) => String(u).includes('/api/v1/backoffice/usuarios') && i?.method?.toUpperCase() === 'POST',
        ),
      ).toBe(false);
      expect(
        pwInput.getAttribute('aria-invalid') === 'true' || screen.queryAllByRole('alert').length > 0,
      ).toBe(true);

      // Error 409 Conflict muestra role="alert"
      forceConflict = true;
      fireEvent.change(pwInput, { target: { value: 'Temporal2026!' } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(
          screen
            .getAllByRole('alert')
            .some((el) => el.textContent?.includes('El correo electrónico ya se encuentra registrado.')),
        ).toBe(true);
      });

      // Camino feliz (201 Created) envía payload exacto { email, rol, password_inicial }
      forceConflict = false;
      fireEvent.click(submitBtn);

      await waitFor(() => {
        const postCalls = fetchMock.mock.calls.filter(
          ([u, i]) => String(u).includes('/api/v1/backoffice/usuarios') && i?.method?.toUpperCase() === 'POST',
        );
        expect(postCalls.length).toBeGreaterThanOrEqual(2);
        const lastInit = postCalls[postCalls.length - 1][1] as RequestInit;
        expect(JSON.parse(String(lastInit.body))).toEqual({
          email: 'nuevo.qf@boticalaluz.pe',
          rol: 'farmaceutico',
          password_inicial: 'Temporal2026!',
        });
      });
    });
  });

  // =========================================================================
  // 4. HU-12-S3: Gestionar usuario (/backoffice/usuarios/:id/editar)
  // =========================================================================
  describe('4. HU-12-S3 — Gestionar usuario (PA-08, anti-lockout, suspensión directa y PA-12 A)', () => {
    it('staff activo: permite cambiar rol (5 staff), Suspender cuenta directa sin modal y Enviar recuperación (reenviar activación deshabilitado)', async () => {
      const fetchMock = buildApiMock();
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      const { container } = renderAppAt('/backoffice/usuarios/10/editar');
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Gestionar usuario' }),
      ).not.toBeNull();

      await waitFor(() => {
        expect(screen.getByText('qf.despacho@boticalaluz.pe')).not.toBeNull();
      });

      // Selector de perfil contiene solo los 5 de staff
      const rolSelect = container.querySelector('select') as HTMLSelectElement;
      expect(rolSelect).not.toBeNull();
      const opts = Array.from(rolSelect.options).map((o) => o.value).filter(Boolean);
      expect(opts).not.toContain('cliente');

      // Guardar perfil
      fireEvent.change(rolSelect, { target: { value: 'operador' } });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([u, i]) =>
              String(u).endsWith('/api/v1/backoffice/usuarios/10') &&
              i?.method?.toUpperCase() === 'PATCH',
          ),
        ).toBe(true);
      });

      // PA-12 A en cuenta activa: recuperación habilitada, reenviar activación deshabilitado
      const btnReenviar = screen.getByRole('button', {
        name: 'Reenviar enlace de activación',
      }) as HTMLButtonElement;
      const btnRecuperar = screen.getByRole('button', {
        name: 'Enviar recuperación de contraseña',
      }) as HTMLButtonElement;
      expect(btnReenviar.disabled).toBe(true);
      expect(btnRecuperar.disabled).toBe(false);

      fireEvent.click(btnRecuperar);
      await waitFor(() => {
        expect(
          screen
            .getAllByRole('status')
            .some((el) =>
              el.textContent?.includes('Enlace de recuperación de contraseña enviado correctamente.'),
            ),
        ).toBe(true);
      });

      // MD-05 A: Suspender cuenta es acción directa SIN modal bloqueante
      fireEvent.click(screen.getByRole('button', { name: 'Suspender cuenta' }));
      await waitFor(() => {
        const patchCalls = fetchMock.mock.calls.filter(
          ([u, i]) =>
            String(u).endsWith('/api/v1/backoffice/usuarios/10') &&
            i?.method?.toUpperCase() === 'PATCH' &&
            String(i.body).includes('suspendido'),
        );
        expect(patchCalls.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('cuenta cliente pendiente_activacion (PA-08 + PA-12 A): perfil inmutable, reenviar activación habilitado y manejo de 429', async () => {
      const fetchMock = buildApiMock((url, init) => {
        if (url.includes('/reenviar-activacion') && init?.method?.toUpperCase() === 'POST') {
          return okJson(
            {
              detail:
                'Límite de envíos alcanzado: espera 15 minutos entre reenvíos (máximo 3 por cada 24 horas).',
            },
            429,
          );
        }
        return null;
      });
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      const { container } = renderAppAt('/backoffice/usuarios/20/editar');
      await screen.findByRole('heading', { level: 1, name: 'Gestionar usuario' });
      await waitFor(() => {
        expect(screen.getByText('cliente.pendiente@ejemplo.com')).not.toBeNull();
      });

      // PA-08: selector deshabilitado o sin botón Guardar perfil activo + aviso de inmutabilidad
      const rolSelect = container.querySelector('select') as HTMLSelectElement | null;
      if (rolSelect) {
        expect(rolSelect.disabled).toBe(true);
      }
      expect(screen.getByText(/inmutable|no puede modificarse/i)).not.toBeNull();

      // PA-12 A: reenviar activación habilitado, recuperación deshabilitada
      const btnReenviar = screen.getByRole('button', {
        name: 'Reenviar enlace de activación',
      }) as HTMLButtonElement;
      const btnRecuperar = screen.getByRole('button', {
        name: 'Enviar recuperación de contraseña',
      }) as HTMLButtonElement;
      expect(btnReenviar.disabled).toBe(false);
      expect(btnRecuperar.disabled).toBe(true);

      // 429 muestra role="alert"
      fireEvent.click(btnReenviar);
      await waitFor(() => {
        expect(
          screen
            .getAllByRole('alert')
            .some((el) => el.textContent?.includes('Límite de envíos alcanzado')),
        ).toBe(true);
      });
    });

    it('cuenta suspendida muestra "Reactivar cuenta" y deshabilita ambos botones de soporte de credenciales', async () => {
      vi.stubGlobal('fetch', buildApiMock());
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      renderAppAt('/backoffice/usuarios/21/editar');
      await screen.findByRole('heading', { level: 1, name: 'Gestionar usuario' });
      await waitFor(() => {
        expect(screen.getByText('operador.suspendido@boticalaluz.pe')).not.toBeNull();
      });

      expect(screen.getByRole('button', { name: 'Reactivar cuenta' })).not.toBeNull();
      expect(
        (screen.getByRole('button', { name: 'Reenviar enlace de activación' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
      expect(
        (screen.getByRole('button', { name: 'Enviar recuperación de contraseña' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });

    it('protección anti-lockout UI: en la propia cuenta del admin deshabilita cambio de rol y suspensión', async () => {
      vi.stubGlobal('fetch', buildApiMock());
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
        debe_cambiar_password: false,
      });

      const { container } = renderAppAt('/backoffice/usuarios/1/editar');
      await screen.findByRole('heading', { level: 1, name: 'Gestionar usuario' });
      await waitFor(() => {
        expect(screen.getAllByText('admin@boticalaluz.pe').length).toBeGreaterThan(0);
      });

      const suspBtn = screen.queryByRole('button', {
        name: 'Suspender cuenta',
      }) as HTMLButtonElement | null;
      if (suspBtn) {
        expect(suspBtn.disabled).toBe(true);
      }
      const rolSelect = container.querySelector('select') as HTMLSelectElement | null;
      if (rolSelect) {
        expect(rolSelect.disabled).toBe(true);
      }
      expect(screen.getAllByText(/propia cuenta|anti-lockout/i).length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 5. HU-12-S4: /cambiar-contrasena en AuthIsolatedLayout + DA-02 A
  // =========================================================================
  describe('5. HU-12-S4 — /cambiar-contrasena (AuthIsolatedLayout + DA-02 A) y guardia global', () => {
    it('monta /cambiar-contrasena en AuthIsolatedLayout (sin <nav> ni enlaces a tienda/backoffice), valida Zod, maneja 422 y redirige tras 200 (DA-02 A)', async () => {
      let attempt = 0;
      const fetchMock = buildApiMock((url, init) => {
        if (url.includes('/api/v1/auth/cambiar-contrasena') && init?.method?.toUpperCase() === 'POST') {
          attempt += 1;
          if (attempt === 1) {
            return okJson(
              { detail: 'La nueva contraseña debe ser distinta a la contraseña inicial.' },
              422,
            );
          }
          return okJson({
            access_token: 'jwt-nuevo-tv2',
            token_type: 'bearer',
            expires_in: 3600,
            usuario: {
              id: 10,
              email: 'qf.despacho@boticalaluz.pe',
              rol: 'farmaceutico',
              debe_cambiar_password: false,
            },
          });
        }
        return null;
      });
      vi.stubGlobal('fetch', fetchMock);
      useAuthStore.getState().setSession('jwt-inicial-tv1', {
        id: 10,
        email: 'qf.despacho@boticalaluz.pe',
        rol: 'farmaceutico',
        debe_cambiar_password: true,
      });

      const { container } = renderAppAt('/cambiar-contrasena');
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Cambiar contraseña inicial' }),
      ).not.toBeNull();

      // Aislamiento estricto AuthIsolatedLayout: cero <nav> ni enlaces a tienda o backoffice
      expect(container.querySelector('nav')).toBeNull();
      const forbiddenLinks = Array.from(container.querySelectorAll('a[href]')).filter((a) => {
        const href = a.getAttribute('href') ?? '';
        return href === '/' || href.startsWith('/backoffice') || href === '/catalogo';
      });
      expect(forbiddenLinks).toHaveLength(0);

      const pwInput = container.querySelector('#password') as HTMLInputElement;
      const confirmInput = container.querySelector('#confirm_password') as HTMLInputElement;
      const saveBtn = screen.getByRole('button', { name: 'Guardar nueva contraseña' });
      expect(screen.getByRole('button', { name: 'Cerrar sesión' })).not.toBeNull();

      // Zod bloquea contraseñas no coincidentes sin invocar fetch
      fireEvent.change(pwInput, { target: { value: 'FarmaciaSegura2026!' } });
      fireEvent.change(confirmInput, { target: { value: 'OtraDistinta2026!' } });
      fireEvent.click(saveBtn);
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/auth/cambiar-contrasena')),
      ).toBe(false);
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);

      // 422 del backend muestra role="alert"
      fireEvent.change(confirmInput, { target: { value: 'FarmaciaSegura2026!' } });
      fireEvent.click(saveBtn);
      await waitFor(() => {
        expect(
          screen
            .getAllByRole('alert')
            .some((el) =>
              el.textContent?.includes(
                'La nueva contraseña debe ser distinta a la contraseña inicial.',
              ),
            ),
        ).toBe(true);
      });

      // 200 OK (DA-02 A): actualiza store con nuevo JWT y redirige a /backoffice/despacho
      fireEvent.change(pwInput, { target: { value: 'DefinitivaSegura2026!' } });
      fireEvent.change(confirmInput, { target: { value: 'DefinitivaSegura2026!' } });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(useAuthStore.getState().accessToken).toBe('jwt-nuevo-tv2');
        expect(useAuthStore.getState().usuario?.debe_cambiar_password).toBe(false);
        expect(window.location.pathname).toBe('/backoffice/despacho');
      });
    });

    it('Login con debe_cambiar_password=true redirige a /cambiar-contrasena ignorando ?next=', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'jwt-temp-staff',
          token_type: 'bearer',
          expires_in: 3600,
          usuario: {
            id: 10,
            email: 'qf.despacho@boticalaluz.pe',
            rol: 'farmaceutico',
            debe_cambiar_password: true,
          },
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const mod = await import('../src/pages/Login');
      const Login = (mod as any).default ?? (mod as any).Login;

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/login?next=/backoffice/reportes']}>
            <Routes>
              <Route
                path="*"
                element={
                  <>
                    <Login />
                    <LocationDisplay />
                  </>
                }
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      fireEvent.change(container.querySelector('input#email') as HTMLInputElement, {
        target: { value: 'qf.despacho@boticalaluz.pe' },
      });
      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'Temporal2026!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

      await waitFor(() => {
        expect(screen.getByTestId('current-location').textContent).toBe('/cambiar-contrasena');
      });
    });

    it('guardia global redirige a /cambiar-contrasena si usuario tiene debe_cambiar_password=true y navega a otra ruta', async () => {
      vi.stubGlobal('fetch', buildApiMock());
      useAuthStore.getState().setSession('jwt-temp-op', {
        id: 12,
        email: 'op.nuevo@boticalaluz.pe',
        rol: 'operador',
        debe_cambiar_password: true,
      });

      renderAppAt('/backoffice/inventario');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Cambiar contraseña inicial' }),
      ).not.toBeNull();
      expect(window.location.pathname).toBe('/cambiar-contrasena');
    });

    it('hidratación tras F5 propaga debe_cambiar_password desde GET /api/v1/auth/me (redirigiendo a /cambiar-contrasena) y limpia sesión ante 401 (S-05)', async () => {
      // 1. Hidratación con debe_cambiar_password=true tras recarga F5
      vi.stubGlobal(
        'fetch',
        buildApiMock((url) => {
          if (url.includes('/api/v1/auth/me')) {
            return okJson({
              id: 10,
              email: 'qf.despacho@boticalaluz.pe',
              rol: 'farmaceutico',
              estado: 'activo',
              debe_cambiar_password: true,
            });
          }
          return null;
        }),
      );
      // S-13: la sesión vive en la cookie HttpOnly; no se persiste en localStorage.
      useAuthStore.setState({ accessToken: 'jwt-f5', usuario: null });

      const v1 = renderAppAt('/backoffice/despacho');
      await waitFor(() => {
        expect(useAuthStore.getState().usuario?.debe_cambiar_password).toBe(true);
        expect(window.location.pathname).toBe('/cambiar-contrasena');
      });
      v1.unmount();

      // 2. Revocación inmediata 401 en /auth/me -> clearSession() (S-05)
      vi.stubGlobal(
        'fetch',
        buildApiMock((url) => {
          if (url.includes('/api/v1/auth/me')) {
            return okJson({ detail: 'No autenticado o token inválido.' }, 401);
          }
          return null;
        }),
      );
      // S-13: sin token en localStorage; la revocación se detecta por el 401 de /auth/me.
      useAuthStore.setState({ accessToken: 'jwt-revocado-s05', usuario: null });

      const v2 = renderAppAt('/catalogo');
      await waitFor(() => {
        expect(useAuthStore.getState().usuario).toBeNull();
        expect(useAuthStore.getState().accessToken).toBeNull();
        expect(localStorage.getItem('access_token')).toBeNull();
      });
      v2.unmount();
    });
  });

  // =========================================================================
  // 6. Consistencia UI H-05 (StorefrontLayout y BackofficeReportes) + H-01
  // =========================================================================
  describe('6. Consistencia UI (H-05) y /despacho exclusivo motorizado (H-01)', () => {
    it('StorefrontLayout mapea "Panel operativo" para farmaceutico -> /backoffice/despacho y operador -> /backoffice/inventario', async () => {
      vi.stubGlobal('fetch', buildApiMock());

      for (const { rol, expectedHref } of [
        { rol: 'farmaceutico', expectedHref: '/backoffice/despacho' },
        { rol: 'operador', expectedHref: '/backoffice/inventario' },
        { rol: 'admin', expectedHref: '/backoffice/reportes' },
        { rol: 'supervisor', expectedHref: '/backoffice/reportes' },
        { rol: 'motorizado', expectedHref: '/despacho' },
      ]) {
        useAuthStore.getState().setSession(`tok-${rol}`, {
          id: 77,
          email: `${rol}@boticalaluz.pe`,
          rol,
          debe_cambiar_password: false,
        });
        const v = renderAppAt('/catalogo');
        const panelLink = await screen.findByRole('link', { name: /Panel operativo/i });
        expect(panelLink.getAttribute('href'), `Panel operativo para ${rol}`).toBe(expectedHref);
        v.unmount();
      }
    });

    it('BackofficeReportes muestra "Ver en inventario" para admin y operador, y lo oculta para supervisor y farmaceutico (H-05)', async () => {
      vi.stubGlobal('fetch', buildApiMock());

      for (const { rol, shouldShow } of [
        { rol: 'admin', shouldShow: true },
        { rol: 'operador', shouldShow: true },
        { rol: 'supervisor', shouldShow: false },
        { rol: 'farmaceutico', shouldShow: false },
      ]) {
        useAuthStore.getState().setSession(`tok-${rol}`, {
          id: 88,
          email: `${rol}@boticalaluz.pe`,
          rol,
          debe_cambiar_password: false,
        });
        const v = renderAppAt('/backoffice/reportes');
        await waitFor(() => {
          expect(screen.getByText(/Amoxicilina 500mg/i)).not.toBeNull();
        });
        const invLinks = screen.queryAllByRole('link', { name: /Ver en inventario/i });
        if (shouldShow) {
          expect(invLinks.length, `${rol} debe ver "Ver en inventario"`).toBeGreaterThan(0);
        } else {
          expect(invLinks.length, `${rol} NO debe ver "Ver en inventario"`).toBe(0);
        }
        v.unmount();
      }
    });

    it('H-01: /despacho es exclusivo de motorizado; farmaceutico y operador reciben 403 con retorno a su módulo', async () => {
      vi.stubGlobal('fetch', buildApiMock());

      for (const { rol, expectedReturn, expectedLabel } of [
        { rol: 'farmaceutico', expectedReturn: '/backoffice/despacho', expectedLabel: /Ir a Despacho/i },
        { rol: 'operador', expectedReturn: '/backoffice/inventario', expectedLabel: /Ir a Inventario/i },
      ]) {
        useAuthStore.getState().setSession(`tok-${rol}`, {
          id: 91,
          email: `${rol}@boticalaluz.pe`,
          rol,
          debe_cambiar_password: false,
        });
        const v = renderAppAt('/despacho');
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        const backLink = screen.getByRole('link', { name: expectedLabel });
        expect(backLink.getAttribute('href')).toBe(expectedReturn);
        v.unmount();
      }
    });
  });
});
