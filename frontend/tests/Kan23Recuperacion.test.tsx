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
 * Pruebas observables de caja negra — KAN-23 [UX-T05] Fase 2A:
 * Rediseño Recuperación de Contraseña (HU-02: /recuperar y /restablecer en Auth Aislado).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-23.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación en curso del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');

const MSG_EMAIL_REQUERIDO = 'El campo email es requerido.';
const MSG_EMAIL_INVALIDO = 'Formato de correo electrónico inválido';
const MSG_RECUPERAR_OK = 'Si el correo existe, recibirás un enlace de recuperación.';
const MSG_PASSWORDS_NO_COINCIDEN = 'Las contraseñas no coinciden.';
const MSG_TOKEN_INVALIDO = 'El enlace de recuperación es inválido o ha expirado';

const TIENDA_PROHIBIDA_EN_RESTABLECER = new Set([
  '/',
  '/catalogo',
  '/carrito',
  '/receta',
  '/registro',
  '/login',
]);

function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="current-location" style={{ display: 'none' }}>
      {`${location.pathname}${location.search}`}
    </div>
  );
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  return (mod as any).default ?? (mod as any)[fileName] ?? null;
}

function renderInRouter(ui: React.ReactElement, initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                {ui}
                <LocationDisplay />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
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

describe('KAN-23 [UX-T05] Fase 2A — Recuperación de Contraseña HU-02 (CONTRATO-KAN-23.md v1.0)', () => {
  // =========================================================================
  // 1. RECUPERAR (/recuperar)
  // =========================================================================
  describe('1. Solicitud de recuperación (/recuperar) — Recuperar.tsx', () => {
    it('muestra heading, campo email, botón "Enviar enlace" y enlace SPA "Volver a iniciar sesión" → /login', async () => {
      const Recuperar = await importPage('Recuperar');
      const { container } = renderInRouter(<Recuperar />, '/recuperar');

      expect(
        screen.getByRole('heading', { level: 1, name: 'Recuperar contraseña' }),
      ).not.toBeNull();

      const emailInput = screen.getByLabelText('Correo electrónico') as HTMLInputElement;
      expect(emailInput.id).toBe('email');
      expect(emailInput.name).toBe('email');
      expect(emailInput.type).toBe('email');
      expect(emailInput.getAttribute('autocomplete')).toBe('email');

      expect(screen.getByRole('button', { name: 'Enviar enlace' })).not.toBeNull();

      const backToLogin = screen.getByRole('link', { name: 'Volver a iniciar sesión' });
      expect(backToLogin.getAttribute('href')).toBe('/login');
      fireEvent.click(backToLogin);
      expect(screen.getByTestId('current-location').textContent).toBe('/login');

      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    });

    it('validación cliente (vacío e inválido) bloquea sin fetch marcando aria-invalid y role="alert"', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const Recuperar = await importPage('Recuperar');
      const { container } = renderInRouter(<Recuperar />, '/recuperar');

      const emailInput = container.querySelector('input#email') as HTMLInputElement;
      const submitBtn = screen.getByRole('button', { name: 'Enviar enlace' });

      // Vacío
      fireEvent.click(submitBtn);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(emailInput.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_EMAIL_REQUERIDO)),
      ).toBe(true);

      // Formato inválido
      fireEvent.change(emailInput, { target: { value: 'correo_invalido.com' } });
      fireEvent.click(submitBtn);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(emailInput.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_EMAIL_INVALIDO)),
      ).toBe(true);
    });

    it('éxito 200 OK muestra el mensaje genérico anti-enumeración en role="status"', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: MSG_RECUPERAR_OK }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const Recuperar = await importPage('Recuperar');
      const { container } = renderInRouter(<Recuperar />, '/recuperar');

      fireEvent.change(container.querySelector('input#email') as HTMLInputElement, {
        target: { value: 'cliente@boticalaluz.pe' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      const status = await screen.findByRole('status');
      expect(status.textContent).toContain(MSG_RECUPERAR_OK);
    });
  });

  // =========================================================================
  // 2. RESTABLECER (/restablecer) EN AUTH AISLADO
  // =========================================================================
  describe('2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App', () => {
    it('montar /restablecer vía App NO pre-valida el token por GET (solo hidrata sesión S-13) y mantiene aislamiento estricto HU-02 CA-3', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: 'No autenticado' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const { container } = renderAppAt('/restablecer?token=TOK-AISLADO');

      // S-13: la App hidrata sesión al montar vía GET /api/v1/auth/me (cookie HttpOnly).
      // Esa es la ÚNICA llamada permitida: NO hay pre-validación del token de HU-02.
      await waitFor(() => {
        expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(1);
      });
      const urls = fetchMock.mock.calls.map(([u]) => String(u));
      expect(urls.every((u) => u.includes('/api/v1/auth/me'))).toBe(true);

      expect(
        screen.getByRole('heading', { level: 1, name: 'Restablecer contraseña' }),
      ).not.toBeNull();
      expect(container.querySelector('input#password')).not.toBeNull();
      expect(container.querySelector('input#confirm_password')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Actualizar contraseña' })).not.toBeNull();

      // Aislamiento estricto HU-02 CA-3: sin <nav> ni enlaces a la tienda
      expect(container.querySelector('nav')).toBeNull();
      for (const link of Array.from(container.querySelectorAll('a[href]'))) {
        expect(
          TIENDA_PROHIBIDA_EN_RESTABLECER.has(link.getAttribute('href') ?? ''),
          `Enlace prohibido en /restablecer: ${link.getAttribute('href')}`,
        ).toBe(false);
      }

      // Exactamente 1 <main> y cero <main> anidados
      expect(container.querySelectorAll('main')).toHaveLength(1);
      expect(container.querySelector('main main')).toBeNull();
    });

    it('toggle "Mostrar contraseña" / "Ocultar contraseña" con aria-pressed alterna ambos campos password ↔ text', async () => {
      const Restablecer = await importPage('Restablecer');
      const { container } = renderInRouter(<Restablecer />, '/restablecer?token=TOK-TOGGLE');

      const passInput = container.querySelector('input#password') as HTMLInputElement;
      const confirmInput = container.querySelector('input#confirm_password') as HTMLInputElement;
      expect(passInput.type).toBe('password');
      expect(confirmInput.type).toBe('password');
      expect(passInput.getAttribute('autocomplete')).toBe('new-password');
      expect(confirmInput.getAttribute('autocomplete')).toBe('new-password');

      const toggleBtn = screen.getByRole('button', { name: 'Mostrar contraseña' }) as HTMLButtonElement;
      expect(toggleBtn.type).toBe('button');
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
      expect(toggleBtn.getAttribute('aria-label')).toBe('Ocultar contraseña');
      expect(passInput.type).toBe('text');
      expect(confirmInput.type).toBe('text');

      fireEvent.click(toggleBtn);
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
      expect(toggleBtn.getAttribute('aria-label')).toBe('Mostrar contraseña');
      expect(passInput.type).toBe('password');
      expect(confirmInput.type).toBe('password');

      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    });

    it('si las contraseñas no coinciden muestra role="alert" sin invocar fetch', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const Restablecer = await importPage('Restablecer');
      const { container } = renderInRouter(<Restablecer />, '/restablecer?token=TOK-DIFF');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'ClaveNueva2026!' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'OtraClave2026!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        screen.getAllByRole('alert').some((el) => el.textContent?.includes(MSG_PASSWORDS_NO_COINCIDEN)),
      ).toBe(true);
    });

    it('éxito 200 OK oculta el formulario, muestra role="status" y enlace SPA "Ir a iniciar sesión" → /login', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: 'Contraseña actualizada correctamente' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const Restablecer = await importPage('Restablecer');
      const { container } = renderInRouter(<Restablecer />, '/restablecer?token=TOK-OK');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'ClaveNueva2026!' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'ClaveNueva2026!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

      const status = await screen.findByRole('status');
      expect(status.textContent).toContain('Contraseña actualizada');
      expect(container.querySelector('input#password')).toBeNull();
      expect(container.querySelector('input#confirm_password')).toBeNull();

      const loginLink = screen.getByRole('link', { name: 'Ir a iniciar sesión' });
      expect(loginLink.getAttribute('href')).toBe('/login');
      fireEvent.click(loginLink);
      expect(screen.getByTestId('current-location').textContent).toBe('/login');
    });

    it('error 400 oculta el formulario, muestra mensaje exacto en role="alert" y enlace SPA "Solicitar nuevo enlace" → /recuperar', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ detail: MSG_TOKEN_INVALIDO }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const Restablecer = await importPage('Restablecer');
      const { container } = renderInRouter(<Restablecer />, '/restablecer?token=TOK-EXPIRADO');

      fireEvent.change(container.querySelector('input#password') as HTMLInputElement, {
        target: { value: 'ClaveNueva2026!' },
      });
      fireEvent.change(container.querySelector('input#confirm_password') as HTMLInputElement, {
        target: { value: 'ClaveNueva2026!' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

      const alerts = await screen.findAllByRole('alert');
      expect(alerts.some((el) => el.textContent?.includes(MSG_TOKEN_INVALIDO))).toBe(true);
      expect(container.querySelector('input#password')).toBeNull();
      expect(container.querySelector('input#confirm_password')).toBeNull();
      expect(container.querySelector('nav')).toBeNull();

      const newLink = screen.getByRole('link', { name: 'Solicitar nuevo enlace' });
      expect(newLink.getAttribute('href')).toBe('/recuperar');
      fireEvent.click(newLink);
      expect(screen.getByTestId('current-location').textContent).toBe('/recuperar');
    });
  });

  // =========================================================================
  // 3. ARQUITECTURA UI ADR-0021
  // =========================================================================
  describe('3. Arquitectura UI ADR-0021 en Recuperar.tsx y Restablecer.tsx', () => {
    const pages = ['Recuperar.tsx', 'Restablecer.tsx'];

    it('elimina const styles inline, usa CSS Modules (*.module.css), cero import * lucide-react y cero CDN', () => {
      for (const file of pages) {
        const src = fs.readFileSync(path.join(PAGES_DIR, file), 'utf-8');
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
        expect(src.toLowerCase()).not.toContain('fonts.googleapis.com');
        expect(src.toLowerCase()).not.toContain('placehold.co');
      }
    });
  });
});
