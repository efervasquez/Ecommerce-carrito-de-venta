import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-20 [UX-T02] Fase 1A:
 * Rediseño Storefront Auth (HU-01) + redirección por rol y ayuda neutra anti-enumeración.
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-20.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación en curso del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');

const MSG_REGISTRO_OK =
  'Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón.';
const MSG_LPDP_TEXTO =
  'Autorizo a Botica la Luz a usar y gestionar mi información personal (incluyendo su consulta por personal autorizado) conforme a la LPDP.';
const MSG_LPDP_ERROR =
  'Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro.';
const MSG_EMAIL_INVALIDO = 'Formato de correo electrónico inválido';
const MSG_EMAIL_REQUERIDO = 'El campo email es requerido.';
const MSG_ACTIVAR_OK = 'Cuenta activada exitosamente';
const MSG_ACTIVAR_INVALIDO = 'El enlace de activación es inválido o ha expirado';
const MSG_PASSWORDS_NO_COINCIDEN = 'Las contraseñas no coinciden.';
const MSG_LOGIN_401 = 'Credenciales inválidas o cuenta no activada.';

function LocationDisplay() {
  const location = useLocation();
  return (
    <span data-testid="current-location" aria-hidden="true">
      {`${location.pathname}${location.search}`}
    </span>
  );
}

function renderWithRouter(ui: React.ReactElement, initialEntry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="*" element={<>{ui}<LocationDisplay /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  const Component = (mod as any).default ?? (mod as any)[fileName] ?? null;
  return { mod, Component };
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

describe('KAN-20 [UX-T02] Fase 1A — Storefront Auth HU-01 (CONTRATO-KAN-20.md v1.0)', () => {
  // =========================================================================
  // 1. HOME (/)
  // =========================================================================
  describe('1. Inicio (/) — Home.tsx', () => {
    it('en estado guest muestra h1 "Botica la Luz" y enlaces SPA a /login, /registro, /catalogo y /carrito', async () => {
      const { Component: Home } = await importPage('Home');
      expect(Home).not.toBeNull();

      const { container } = renderWithRouter(<Home />, '/');

      expect(screen.getByRole('heading', { level: 1, name: 'Botica la Luz' })).not.toBeNull();
      expect(screen.getByRole('link', { name: 'Iniciar sesión' }).getAttribute('href')).toBe('/login');
      expect(screen.getByRole('link', { name: 'Registrarme' }).getAttribute('href')).toBe('/registro');

      const linkCatalogo = screen.getByRole('link', { name: 'Explorar catálogo' });
      const linkCarrito = screen.getByRole('link', { name: 'Ver carrito' });
      expect(linkCatalogo.getAttribute('href')).toBe('/catalogo');
      expect(linkCarrito.getAttribute('href')).toBe('/carrito');

      // Verificar navegación SPA real (React Router <Link>, sin recarga completa)
      fireEvent.click(linkCatalogo);
      expect(screen.getByTestId('current-location').textContent).toBe('/catalogo');

      fireEvent.click(linkCarrito);
      expect(screen.getByTestId('current-location').textContent).toBe('/carrito');

      // Íconos decorativos con aria-hidden="true"
      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    });

    it('en estado autenticado muestra "Sesión iniciada como {email}" y botón "Cerrar sesión" que invoca clearSession()', async () => {
      useAuthStore.getState().setSession('jwt-home-test', {
        id: 11,
        email: 'cliente.home@boticalaluz.pe',
        rol: 'cliente',
      });

      const { Component: Home } = await importPage('Home');
      renderWithRouter(<Home />, '/');

      expect(screen.getByText(/Sesión iniciada como\s+cliente\.home@boticalaluz\.pe/i)).not.toBeNull();
      const logoutBtn = screen.getByRole('button', { name: 'Cerrar sesión' });
      fireEvent.click(logoutBtn);

      expect(useAuthStore.getState().usuario).toBeNull();
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(localStorage.getItem('access_token')).toBeNull();
      expect(screen.getByRole('link', { name: 'Iniciar sesión' })).not.toBeNull();
    });
  });

  // =========================================================================
  // 2. REGISTRO (/registro)
  // =========================================================================
  describe('2. Registro rápido (/registro) — Registro.tsx', () => {
    it('renderiza único campo de texto email + checkbox obligatorio LPDP (HU-01 + delta HU-12), heading "Crear cuenta" y botón "Registrarme"', async () => {
      const { Component: Registro } = await importPage('Registro');
      const { container } = renderWithRouter(<Registro />, '/registro');

      expect(screen.getByRole('heading', { name: /Crear cuenta/i })).not.toBeNull();

      const allInputs = Array.from(container.querySelectorAll('input'));
      expect(
        allInputs,
        'Registro debe tener únicamente 2 inputs: email + checkbox LPDP #acepta_tratamiento_datos',
      ).toHaveLength(2);

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      expect(emailInput).not.toBeNull();
      expect(emailInput.name).toBe('email');
      expect(emailInput.type).toBe('email');
      expect(emailInput.getAttribute('autocomplete')).toBe('email');

      const lpdpCheckbox = container.querySelector(
        'input#acepta_tratamiento_datos',
      ) as HTMLInputElement;
      expect(lpdpCheckbox).not.toBeNull();
      expect(lpdpCheckbox.type).toBe('checkbox');
      expect(lpdpCheckbox.name).toBe('acepta_tratamiento_datos');
      expect(lpdpCheckbox.checked).toBe(false);
      expect(screen.getByText(MSG_LPDP_TEXTO)).not.toBeNull();

      expect(screen.getByRole('button', { name: 'Registrarme' })).not.toBeNull();
    });

    it('bloquea envío sin llamar a fetch con correo inválido o vacío, marcando aria-invalid y role="alert"', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Registro } = await importPage('Registro');
      const { container } = renderWithRouter(<Registro />, '/registro');

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      const submitBtn = screen.getByRole('button', { name: 'Registrarme' });

      // Campo vacío
      fireEvent.click(submitBtn);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(emailInput.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_EMAIL_REQUERIDO)),
      ).toBe(true);

      // Formato inválido
      fireEvent.change(emailInput, { target: { value: 'correo_sin_dominio.com' } });
      fireEvent.click(submitBtn);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(emailInput.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_EMAIL_INVALIDO)),
      ).toBe(true);
    });

    it('sin marcar consentimiento LPDP bloquea envío sin llamar a fetch, marca aria-invalid y muestra role="alert"', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Registro } = await importPage('Registro');
      const { container } = renderWithRouter(<Registro />, '/registro');

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      const lpdpCheckbox = container.querySelector(
        'input#acepta_tratamiento_datos',
      ) as HTMLInputElement;

      fireEvent.change(emailInput, { target: { value: 'consentimiento@boticalaluz.pe' } });
      fireEvent.click(screen.getByRole('button', { name: 'Registrarme' }));

      expect(fetchMock).not.toHaveBeenCalled();
      expect(lpdpCheckbox.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_LPDP_ERROR)),
      ).toBe(true);
    });

    it('HTTP 200 muestra mensaje exacto anti-enumeración (ADR-0017) en role="status"', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: MSG_REGISTRO_OK }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Registro } = await importPage('Registro');
      const { container } = renderWithRouter(<Registro />, '/registro');

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      const lpdpCheckbox = container.querySelector(
        'input#acepta_tratamiento_datos',
      ) as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: 'existente@boticalaluz.pe' } });
      fireEvent.click(lpdpCheckbox);
      fireEvent.click(screen.getByRole('button', { name: 'Registrarme' }));

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(String(init.body))).toEqual({
        email: 'existente@boticalaluz.pe',
        acepta_tratamiento_datos: true,
      });
      const status = await screen.findByRole('status');
      expect(status.textContent).toContain(MSG_REGISTRO_OK);
    });

    it('muestra ayuda permanente neutra con enlaces SPA a /login ("Inicia sesión") y /recuperar sin enumerar cuentas', async () => {
      const { Component: Registro } = await importPage('Registro');
      renderWithRouter(<Registro />, '/registro');

      const loginLink = screen.getByRole('link', { name: /Inicia sesión/i });
      expect(loginLink.getAttribute('href')).toBe('/login');

      const recuperarLinks = screen
        .getAllByRole('link')
        .filter((a) => a.getAttribute('href') === '/recuperar');
      expect(
        recuperarLinks.length,
        'Debe existir un enlace SPA permanente hacia /recuperar en /registro',
      ).toBeGreaterThan(0);

      // Verificar navegación SPA a /recuperar
      fireEvent.click(recuperarLinks[0]);
      expect(screen.getByTestId('current-location').textContent).toBe('/recuperar');
    });
  });

  // =========================================================================
  // 3. ACTIVAR (/activar?token=...)
  // =========================================================================
  describe('3. Activación de cuenta (/activar) — Activar.tsx', () => {
    it('soporta toggle mostrar/ocultar contraseña con aria-pressed y alterna type password ↔ text', async () => {
      const { Component: Activar } = await importPage('Activar');
      const { container } = renderWithRouter(<Activar />, '/activar?token=TOK-ACT');

      const passwordInput = container.querySelector('input#password') as HTMLInputElement;
      const confirmInput = container.querySelector('input#confirm_password') as HTMLInputElement;
      expect(passwordInput).not.toBeNull();
      expect(confirmInput).not.toBeNull();
      expect(passwordInput.type).toBe('password');
      expect(confirmInput.type).toBe('password');
      expect(passwordInput.getAttribute('autocomplete')).toBe('new-password');
      expect(confirmInput.getAttribute('autocomplete')).toBe('new-password');

      const toggleButtons = screen.getAllByRole('button', { name: /mostrar/i });
      expect(toggleButtons.length).toBeGreaterThan(0);

      const toggleBtn = toggleButtons[0] as HTMLButtonElement;
      expect(toggleBtn.type).toBe('button');
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
      expect(toggleBtn.getAttribute('aria-label') ?? toggleBtn.textContent).toMatch(/ocultar/i);
      expect(passwordInput.type).toBe('text');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
      expect(passwordInput.type).toBe('password');

      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    });

    it('muestra indicador visual en tiempo real de los 4 requisitos + coincidencia sin bloquear el submit', async () => {
      const { Component: Activar } = await importPage('Activar');
      const { container } = renderWithRouter(<Activar />, '/activar?token=TOK-CHECKLIST');

      const findChecklistItem = (pattern: RegExp): HTMLElement => {
        const matches = screen.getAllByText(pattern);
        const liMatch = matches.find((el) => el.closest('li') !== null);
        return (liMatch?.closest('li') ?? matches[0]) as HTMLElement;
      };

      const req8 = findChecklistItem(/8\s*caracteres/i);
      const reqUpper = findChecklistItem(/may[úu]scula/i);
      const reqLower = findChecklistItem(/min[úu]scula/i);
      const reqNum = findChecklistItem(/n[úu]mero/i);
      const reqMatch = findChecklistItem(/coincid/i);

      const initialSnapshots = {
        req8: req8.outerHTML,
        reqUpper: reqUpper.outerHTML,
        reqLower: reqLower.outerHTML,
        reqNum: reqNum.outerHTML,
        reqMatch: reqMatch.outerHTML,
      };

      const passwordInput = container.querySelector('input#password') as HTMLInputElement;
      const confirmInput = container.querySelector('input#confirm_password') as HTMLInputElement;

      // Cumplir los 4 requisitos de complejidad pero aún sin coincidir
      fireEvent.change(passwordInput, { target: { value: 'Segura2026' } });
      fireEvent.change(confirmInput, { target: { value: 'Diferente9' } });

      expect(req8.outerHTML).not.toBe(initialSnapshots.req8);
      expect(reqUpper.outerHTML).not.toBe(initialSnapshots.reqUpper);
      expect(reqLower.outerHTML).not.toBe(initialSnapshots.reqLower);
      expect(reqNum.outerHTML).not.toBe(initialSnapshots.reqNum);

      const mismatchSnapshot = reqMatch.outerHTML;

      // Ahora coinciden ambas contraseñas
      fireEvent.change(confirmInput, { target: { value: 'Segura2026' } });
      expect(reqMatch.outerHTML).not.toBe(mismatchSnapshot);
    });

    it('si las contraseñas no coinciden muestra role="alert" sin llamar a fetch', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Activar } = await importPage('Activar');
      const { container } = renderWithRouter(<Activar />, '/activar?token=TOK-MISMATCH');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'Password123' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'OtraClave999' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Activar cuenta' }));

      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_PASSWORDS_NO_COINCIDEN)),
      ).toBe(true);
    });

    it('camino feliz (200 OK) muestra role="status" con mensaje exacto y enlace SPA "Ir a iniciar sesión" (/login)', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: MSG_ACTIVAR_OK }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Activar } = await importPage('Activar');
      const { container } = renderWithRouter(<Activar />, '/activar?token=TOK-OK');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Activar cuenta' }));

      const status = await screen.findByRole('status');
      expect(status.textContent).toContain(MSG_ACTIVAR_OK);

      const loginLink = screen.getByRole('link', { name: 'Ir a iniciar sesión' });
      expect(loginLink.getAttribute('href')).toBe('/login');
      fireEvent.click(loginLink);
      expect(screen.getByTestId('current-location').textContent).toBe('/login');
    });

    it('error 400 muestra role="alert" con mensaje exacto y enlace hacia /registro', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ detail: MSG_ACTIVAR_INVALIDO }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Activar } = await importPage('Activar');
      const { container } = renderWithRouter(<Activar />, '/activar?token=TOK-BAD');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Activar cuenta' }));

      const alerts = await screen.findAllByRole('alert');
      expect(alerts.some((el) => el.textContent?.includes(MSG_ACTIVAR_INVALIDO))).toBe(true);

      const registroLinks = screen
        .getAllByRole('link')
        .filter((a) => a.getAttribute('href') === '/registro');
      expect(registroLinks.length, 'Error 400 en /activar debe ofrecer enlace hacia /registro').toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 4. LOGIN (/login) — TOGGLE, getDefaultRouteForRole, RBAC REDIRECT Y ?next=
  // =========================================================================
  describe('4. Inicio de sesión (/login) — Login.tsx', () => {
    it('soporta toggle mostrar/ocultar contraseña con aria-pressed, enlaces a /recuperar y /registro, y error 401', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: MSG_LOGIN_401 }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { Component: Login } = await importPage('Login');
      const { container } = renderWithRouter(<Login />, '/login');

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      const passwordInput = container.querySelector('input#password') as HTMLInputElement;
      expect(emailInput.type).toBe('email');
      expect(emailInput.getAttribute('autocomplete')).toBe('email');
      expect(passwordInput.type).toBe('password');
      expect(passwordInput.getAttribute('autocomplete')).toBe('current-password');

      // Toggle Mostrar/Ocultar contraseña
      const toggleBtn = screen.getByRole('button', { name: 'Mostrar contraseña' }) as HTMLButtonElement;
      expect(toggleBtn.type).toBe('button');
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
      expect(toggleBtn.getAttribute('aria-label')).toBe('Ocultar contraseña');
      expect(passwordInput.type).toBe('text');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
      expect(toggleBtn.getAttribute('aria-label')).toBe('Mostrar contraseña');
      expect(passwordInput.type).toBe('password');

      // Enlaces obligatorios
      expect(screen.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).getAttribute('href')).toBe('/recuperar');
      expect(screen.getByRole('link', { name: 'Regístrate' }).getAttribute('href')).toBe('/registro');

      // Error 401
      fireEvent.change(emailInput, { target: { value: 'mal@boticalaluz.pe' } });
      fireEvent.change(passwordInput, { target: { value: 'incorrecta' } });
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

      const alerts = await screen.findAllByRole('alert');
      expect(alerts.some((el) => el.textContent?.includes(MSG_LOGIN_401))).toBe(true);
    });

    it('exporta getDefaultRouteForRole con mapeo exacto para los 6 roles (PA-10, MD-01 A) y fallback', async () => {
      const { mod } = await importPage('Login');
      const getDefaultRouteForRole = (mod as any).getDefaultRouteForRole;

      expect(typeof getDefaultRouteForRole).toBe('function');
      expect(getDefaultRouteForRole('admin')).toBe('/backoffice/despacho');
      expect(getDefaultRouteForRole('supervisor')).toBe('/backoffice/reportes');
      expect(getDefaultRouteForRole('farmaceutico')).toBe('/backoffice/despacho');
      expect(getDefaultRouteForRole('operador')).toBe('/backoffice/inventario');
      expect(getDefaultRouteForRole('motorizado')).toBe('/despacho');
      expect(getDefaultRouteForRole('cliente')).toBe('/catalogo');
      expect(getDefaultRouteForRole('rol_desconocido')).toBe('/catalogo');
      expect(getDefaultRouteForRole('')).toBe('/catalogo');
    });

    it('redirige tras login exitoso según el rol del usuario (6 roles y fallback)', async () => {
      const { Component: Login } = await importPage('Login');

      const roleExpectations = [
        { rol: 'admin', expected: '/backoffice/despacho' },
        { rol: 'supervisor', expected: '/backoffice/reportes' },
        { rol: 'farmaceutico', expected: '/backoffice/despacho' },
        { rol: 'operador', expected: '/backoffice/inventario' },
        { rol: 'motorizado', expected: '/despacho' },
        { rol: 'cliente', expected: '/catalogo' },
        { rol: 'otro_rol', expected: '/catalogo' },
      ];

      for (const { rol, expected } of roleExpectations) {
        useAuthStore.getState().clearSession();
        localStorage.clear();

        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            access_token: `jwt-${rol}`,
            token_type: 'bearer',
            expires_in: 3600,
            usuario: { id: 1, email: `${rol}@boticalaluz.pe`, rol },
          }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const view = renderWithRouter(<Login />, '/login');
        fireEvent.change(view.container.querySelector('input#email') as HTMLInputElement, {
          target: { value: `${rol}@boticalaluz.pe` },
        });
        fireEvent.change(view.container.querySelector('input#password') as HTMLInputElement, {
          target: { value: 'ClaveValida2026!' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

        await waitFor(() => {
          expect(
            screen.getByTestId('current-location').textContent,
            `Rol "${rol}" debe redirigir a "${expected}"`,
          ).toBe(expected);
        });

        view.unmount();
      }
    });

    it('soporta retorno seguro ?next=/checkout y bloquea Open Redirect (?next=https://evil.com, //evil.com, javascript:)', async () => {
      const { Component: Login } = await importPage('Login');

      const cases = [
        { entry: '/login?next=/checkout', expected: '/checkout' },
        { entry: '/login?next=https://evil.com', expected: '/catalogo' },
        { entry: '/login?next=//evil.com', expected: '/catalogo' },
        { entry: '/login?next=javascript:alert(1)', expected: '/catalogo' },
      ];

      for (const { entry, expected } of cases) {
        useAuthStore.getState().clearSession();
        localStorage.clear();

        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'jwt-cliente-next',
            token_type: 'bearer',
            expires_in: 3600,
            usuario: { id: 5, email: 'cliente@boticalaluz.pe', rol: 'cliente' },
          }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const view = renderWithRouter(<Login />, entry);
        fireEvent.change(view.container.querySelector('input#email') as HTMLInputElement, {
          target: { value: 'cliente@boticalaluz.pe' },
        });
        fireEvent.change(view.container.querySelector('input#password') as HTMLInputElement, {
          target: { value: 'ClaveValida2026!' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

        await waitFor(() => {
          expect(
            screen.getByTestId('current-location').textContent,
            `Para ${entry} el destino esperado es ${expected}`,
          ).toBe(expected);
        });

        view.unmount();
      }
    });
  });

  // =========================================================================
  // 5. CUMPLIMIENTO ADR-0021: CSS MODULES, CERO const styles, CERO import *
  // =========================================================================
  describe('5. Arquitectura UI ADR-0021 en Home, Registro, Activar y Login', () => {
    const authPages = ['Home.tsx', 'Registro.tsx', 'Activar.tsx', 'Login.tsx'];

    it('elimina const styles inline y usa CSS Modules (*.module.css) en las 4 páginas', () => {
      for (const file of authPages) {
        const src = fs.readFileSync(path.join(PAGES_DIR, file), 'utf-8');
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
      }
    });

    it('no usa import * desde lucide-react ni referencias a CDNs externos en las 4 páginas', () => {
      for (const file of authPages) {
        const src = fs.readFileSync(path.join(PAGES_DIR, file), 'utf-8');
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
        expect(src.toLowerCase()).not.toContain('fonts.googleapis.com');
        expect(src.toLowerCase()).not.toContain('placehold.co');
      }
    });
  });
});
