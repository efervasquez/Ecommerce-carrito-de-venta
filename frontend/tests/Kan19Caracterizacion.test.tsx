import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';
import * as authService from '../src/services/auth';
import type { UsuarioPublico } from '../src/services/auth';

/**
 * Pruebas de caracterización (Paso 1 de 2 — antes del DEV)
 * Contrato: contratos/CONTRATO-KAN-19.md (v1.0, Aprobado)
 * Sección fotografiada: "Comportamiento que no cambia"
 *
 * Estas pruebas registran el comportamiento observable actual que debe
 * permanecer intacto antes y después del refactor de Fase 0 (KAN-19 / UX-T01).
 */

const RUTAS_EXACTAS_APP = [
  '/',
  '/catalogo',
  '/catalogo/productos/:id',
  '/carrito',
  '/receta',
  '/checkout',
  '/pedidos/:numero',
  '/reclamos',
  '/reclamos/nuevo',
  '/registro',
  '/activar',
  '/login',
  '/recuperar',
  '/restablecer',
  '/backoffice/despacho',
  '/despacho',
  '/backoffice/inventario',
  '/backoffice/inventario/nuevo',
  '/backoffice/inventario/:id/editar',
  '/backoffice/reclamos',
  '/backoffice/reportes',
  '/salud',
] as const;

const RUTAS_TIENDA_PROHIBIDAS_EN_RESTABLECER = new Set([
  '/',
  '/catalogo',
  '/carrito',
  '/receta',
  '/registro',
  '/login',
]);

function stripJsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function joinRoutePath(parent: string, child: string): string {
  if (child.startsWith('/')) {
    return child === '/' ? '/' : child.replace(/\/+$/, '');
  }
  const cleanParent = parent === '/' ? '' : parent.replace(/\/+$/, '');
  const cleanChild = child.replace(/^\/+|\/+$/g, '');
  if (!cleanChild) {
    return cleanParent || '/';
  }
  return `${cleanParent}/${cleanChild}`;
}

/**
 * Extrae las rutas declaradas en JSX (<Route ...>) dentro de App.tsx,
 * soportando tanto rutas planas (<Route path="/..." />) como rutas anidadas
 * dentro de layout routes sin path (<Route element={<Shell />}>) o con prefijo.
 */
function extraerRutasDeclaradasEnApp(source: string): string[] {
  const clean = stripJsxComments(source);
  const routes: string[] = [];
  const stack: string[] = [''];
  let i = 0;

  while (i < clean.length) {
    // Cierre </Route>
    if (clean.startsWith('</Route>', i)) {
      if (stack.length > 1) {
        stack.pop();
      }
      i += '</Route>'.length;
      continue;
    }

    // Apertura <Route ...>
    if (
      clean.startsWith('<Route', i) &&
      i + 6 < clean.length &&
      /[\s/>]/.test(clean[i + 6])
    ) {
      let j = i + 6;
      let braceDepth = 0;
      let quote: string | null = null;
      let selfClosing = false;

      while (j < clean.length) {
        const ch = clean[j];
        if (quote) {
          if (ch === '\\') {
            j += 2;
            continue;
          }
          if (ch === quote) {
            quote = null;
          }
          j += 1;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
          quote = ch;
          j += 1;
          continue;
        }
        if (ch === '{') {
          braceDepth += 1;
          j += 1;
          continue;
        }
        if (ch === '}') {
          braceDepth = Math.max(0, braceDepth - 1);
          j += 1;
          continue;
        }
        if (braceDepth === 0 && ch === '/' && clean[j + 1] === '>') {
          selfClosing = true;
          j += 2;
          break;
        }
        if (braceDepth === 0 && ch === '>') {
          j += 1;
          break;
        }
        j += 1;
      }

      const tagContent = clean.slice(i + 6, selfClosing ? j - 2 : j - 1);
      const pathMatch = tagContent.match(/\bpath\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*['"]([^'"]*)['"]\s*\})/);
      const isIndex = /\bindex(?:\s*=\s*\{\s*true\s*\})?(?=[\s/>]|$)/.test(tagContent);
      const rawPath = pathMatch ? (pathMatch[1] ?? pathMatch[2] ?? pathMatch[3]) : null;

      const parentPath = stack[stack.length - 1];
      let resolvedPath = parentPath;

      if (rawPath !== null) {
        resolvedPath = joinRoutePath(parentPath, rawPath);
        routes.push(resolvedPath);
      } else if (isIndex) {
        resolvedPath = parentPath || '/';
        routes.push(resolvedPath);
      }

      if (!selfClosing) {
        stack.push(resolvedPath);
      }

      i = j;
      continue;
    }

    i += 1;
  }

  return routes;
}

function renderAppAt(route: string) {
  window.history.pushState({}, '', route);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

describe('KAN-19 Caracterización — Comportamiento que no cambia (CONTRATO-KAN-19.md v1.0)', () => {
  describe('1. Presencia de las 22 rutas exactas en App.tsx sin renombrar parámetros', () => {
    const appPath = path.resolve(__dirname, '../src/App.tsx');
    const appSource = fs.readFileSync(appPath, 'utf-8');
    const rutasRegistradas = extraerRutasDeclaradasEnApp(appSource);

    it('declara exactamente las 22 rutas del contrato sin renombrar paths', () => {
      expect(RUTAS_EXACTAS_APP).toHaveLength(22);
      for (const ruta of RUTAS_EXACTAS_APP) {
        expect(rutasRegistradas, `Falta la ruta exacta "${ruta}" en frontend/src/App.tsx`).toContain(ruta);
      }
    });

    it('preserva los nombres exactos de parámetros dinámicos (:id y :numero)', () => {
      expect(rutasRegistradas).toContain('/catalogo/productos/:id');
      expect(rutasRegistradas).toContain('/pedidos/:numero');
      expect(rutasRegistradas).toContain('/backoffice/inventario/:id/editar');
    });
  });

  describe('2. Firma pública de useAuthStore', () => {
    it('expone accessToken, usuario, setSession y clearSession', () => {
      expect(typeof useAuthStore).toBe('function');
      expect(typeof useAuthStore.getState).toBe('function');

      const state = useAuthStore.getState();
      expect(state).toHaveProperty('accessToken');
      expect(state).toHaveProperty('usuario');
      expect(typeof state.setSession).toBe('function');
      expect(typeof state.clearSession).toBe('function');
    });

    it('setSession actualiza accessToken y usuario SIN persistir en localStorage (S-13: sesión en cookie HttpOnly)', () => {
      const usuario: UsuarioPublico = {
        id: 42,
        email: 'cliente.caracterizacion@boticalaluz.pe',
        rol: 'cliente',
      };

      useAuthStore.getState().setSession('jwt-caracterizacion-kan19', usuario);

      expect(useAuthStore.getState().accessToken).toBe('jwt-caracterizacion-kan19');
      expect(useAuthStore.getState().usuario).toEqual(usuario);
      // S-13: el token ya NO se persiste en localStorage (la sesión vive en la cookie HttpOnly).
      expect(localStorage.getItem('access_token')).toBeNull();
    });

    it('clearSession limpia accessToken y usuario sin escribir en localStorage (S-13)', () => {
      useAuthStore.getState().setSession('jwt-temporal', {
        id: 10,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });

      useAuthStore.getState().clearSession();

      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(useAuthStore.getState().usuario).toBeNull();
      expect(localStorage.getItem('access_token')).toBeNull();
    });
  });

  describe('3. Firma pública y manejo de ApiError en services/auth.ts', () => {
    it('exporta solicitarRegistro, activarCuenta, login, solicitarRecuperacion, restablecerContrasena y ApiError', () => {
      expect(typeof authService.solicitarRegistro).toBe('function');
      expect(typeof authService.activarCuenta).toBe('function');
      expect(typeof authService.login).toBe('function');
      expect(typeof authService.solicitarRecuperacion).toBe('function');
      expect(typeof authService.restablecerContrasena).toBe('function');
      expect(typeof authService.ApiError).toBe('function');

      const sampleUser: UsuarioPublico = {
        id: 1,
        email: 'usuario@boticalaluz.pe',
        rol: 'cliente',
      };
      expect(sampleUser.rol).toBe('cliente');
    });

    it('mantiene las rutas /auth/* y devuelve respuesta en camino feliz y lanza ApiError ante error HTTP', async () => {
      const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const urlStr = String(url);
        if (urlStr.includes('/auth/login')) {
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          if (body.email === 'malo@boticalaluz.pe') {
            return {
              ok: false,
              status: 401,
              json: async () => ({ detail: 'Credenciales inválidas o cuenta no activada.' }),
            };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              access_token: 'jwt-ok',
              token_type: 'bearer',
              expires_in: 3600,
              usuario: { id: 1, email: 'cliente@boticalaluz.pe', rol: 'cliente' },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ message: 'ok' }),
        };
      });
      vi.stubGlobal('fetch', fetchMock);

      await authService.solicitarRegistro('nuevo@boticalaluz.pe', true);
      await authService.activarCuenta('tok-act', 'ClaveSegura2026!');
      const loginOk = await authService.login('cliente@boticalaluz.pe', 'ClaveSegura2026!');
      await authService.solicitarRecuperacion('nuevo@boticalaluz.pe');
      await authService.restablecerContrasena('tok-reset', 'NuevaClave2026!');

      expect(loginOk.access_token).toBe('jwt-ok');
      expect(loginOk.usuario).toEqual({
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });

      const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
      expect(calledUrls.some((u) => u.includes('/auth/registro'))).toBe(true);
      expect(calledUrls.some((u) => u.includes('/auth/activar'))).toBe(true);
      expect(calledUrls.some((u) => u.includes('/auth/login'))).toBe(true);
      expect(calledUrls.some((u) => u.includes('/auth/recuperar'))).toBe(true);
      expect(calledUrls.some((u) => u.includes('/auth/restablecer'))).toBe(true);

      let caught: unknown = null;
      try {
        await authService.login('malo@boticalaluz.pe', 'clave-incorrecta');
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).toBeInstanceOf(authService.ApiError);
      expect((caught as InstanceType<typeof authService.ApiError>).status).toBe(401);
      expect((caught as Error).message).toContain('Credenciales inválidas');
    });
  });

  describe('4. Aislamiento estricto de /restablecer (HU-02 CA-3)', () => {
    it('renderiza el formulario en /restablecer sin <nav> ni enlaces hacia la tienda', () => {
      const { container } = renderAppAt('/restablecer?token=TOKEN-CARACTERIZACION');

      expect(container.querySelector('input[name="password"]')).not.toBeNull();
      expect(container.querySelector('input[name="confirm_password"]')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Actualizar contraseña' })).not.toBeNull();

      expect(container.querySelector('nav')).toBeNull();

      const hrefs = Array.from(container.querySelectorAll('a[href]')).map((a) =>
        a.getAttribute('href'),
      );
      for (const href of hrefs) {
        expect(
          RUTAS_TIENDA_PROHIBIDAS_EN_RESTABLECER.has(href ?? ''),
          `Enlace prohibido hacia tienda encontrado en /restablecer: ${href}`,
        ).toBe(false);
      }
    });

    it('ante token inválido bloquea el formulario y ofrece "Solicitar nuevo enlace" hacia /recuperar sin enlaces a la tienda', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ detail: 'El enlace es inválido o ha expirado.' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { container } = renderAppAt('/restablecer?token=TOKEN-INVALIDO');

      fireEvent.change(container.querySelector('input[name="password"]') as HTMLInputElement, {
        target: { value: 'NuevaClave2026!' },
      });
      fireEvent.change(
        container.querySelector('input[name="confirm_password"]') as HTMLInputElement,
        {
          target: { value: 'NuevaClave2026!' },
        },
      );
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

      const linkRecuperar = await screen.findByRole('link', { name: 'Solicitar nuevo enlace' });
      expect(linkRecuperar.getAttribute('href')).toBe('/recuperar');
      expect(container.querySelector('input[name="password"]')).toBeNull();
      expect(container.querySelector('input[name="confirm_password"]')).toBeNull();
      expect(container.querySelector('nav')).toBeNull();

      const hrefs = Array.from(container.querySelectorAll('a[href]')).map((a) =>
        a.getAttribute('href'),
      );
      for (const href of hrefs) {
        expect(RUTAS_TIENDA_PROHIBIDAS_EN_RESTABLECER.has(href ?? '')).toBe(false);
      }
    });
  });

  describe('5. Acceso a /salud protegido por RBAC (DA-01 B — retiro de DP-4a en HU-12)', () => {
    it('guest en /salud recibe 403 Acceso restringido y admin accede a estado global, MySQL y RabbitMQ', async () => {
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/health')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: 'ok',
              mysql: 'connected',
              rabbitmq: 'connected',
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
        };
      });
      vi.stubGlobal('fetch', fetchMock);

      // Guest -> 403 Acceso restringido (DA-01 B)
      const guestView = renderAppAt('/salud');
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('403 Acceso restringido');
      guestView.unmount();

      // Admin -> accede a /salud y ve estado global, MySQL, RabbitMQ y Actualizar Estado
      useAuthStore.getState().setSession('jwt-admin-salud', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      renderAppAt('/salud');

      await waitFor(() => {
        expect(screen.queryByText(/mysql/i)).not.toBeNull();
        expect(screen.queryByText(/rabbitmq/i)).not.toBeNull();
        expect(
          screen.queryByRole('button', { name: /actualizar estado/i }),
        ).not.toBeNull();
      });

      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/health')),
      ).toBe(true);
      expect(screen.queryByText(/403|acceso restringido/i)).toBeNull();
      expect(screen.queryByText(/ok|operativo|conectado|connected|en línea/i)).not.toBeNull();
    });
  });

  describe('6. frontend/index.html — Stripe como único script externo y sin CDN de fuentes/íconos', () => {
    const indexHtmlPath = path.resolve(__dirname, '../index.html');
    const indexHtml = fs.readFileSync(indexHtmlPath, 'utf-8');

    it('conserva exactamente https://js.stripe.com/v3/ como único script externo', () => {
      const scriptSrcMatches = Array.from(
        indexHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi),
      ).map((m) => m[1]);

      const externalScripts = scriptSrcMatches.filter((src) => /^(https?:)?\/\//i.test(src));

      expect(externalScripts).toEqual(['https://js.stripe.com/v3/']);
    });

    it('no contiene enlaces externos ni CDNs de fuentes, íconos o placeholders', () => {
      const linkHrefMatches = Array.from(
        indexHtml.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi),
      ).map((m) => m[1]);

      const externalLinks = linkHrefMatches.filter((href) => /^(https?:)?\/\//i.test(href));
      expect(externalLinks).toEqual([]);

      const forbiddenCdns = [
        'fonts.googleapis.com',
        'fonts.gstatic.com',
        'cdn.jsdelivr.net',
        'unpkg.com',
        'cdnjs.cloudflare.com',
        'fontawesome',
        'placehold.co',
      ];
      for (const cdn of forbiddenCdns) {
        expect(indexHtml.toLowerCase()).not.toContain(cdn);
      }
    });
  });
});
