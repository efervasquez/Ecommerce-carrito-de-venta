import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-30 [SV2-B2] Bloque 2 (Épica KAN-28):
 * Home comercial viva, Header con buscador global + CartDrawer lateral,
 * Footer corporativo y Auth Split-Screen (/login, /registro, /activar).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-30.md (v1.0, Aprobado 2026-12-14)
 * Escritas estrictamente contra el contrato sin inspeccionar el código nuevo del DEV.
 */

const FRONTEND_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.join(FRONTEND_ROOT, 'src');

const CATALOG_OFFERS_MOCK = [
  {
    id: 1,
    nombre: 'Ibuprofeno 400mg',
    componentes: 'Ibuprofeno',
    imagen_url: '/images/productos/ibuprofeno-400mg.png',
    precio_regular: 12,
    moneda: 'PEN',
    descuento_porcentaje: 20,
    stock_disponible: 15,
    stock_bajo: false,
    precios_bajos: false,
    requiere_receta: false,
  },
  {
    id: 2,
    nombre: 'Paracetamol 500mg',
    componentes: 'Paracetamol',
    imagen_url: '/images/productos/paracetamol-500mg.png',
    precio_regular: 8.5,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 20,
    stock_bajo: false,
    precios_bajos: true,
    requiere_receta: false,
  },
];

const POPULATED_CART = {
  items_oferta: [
    {
      producto_id: 1,
      nombre: 'Ibuprofeno 400mg',
      imagen_url: '/images/productos/ibuprofeno-400mg.png',
      cantidad: 1,
      precio_regular: 12,
      descuento_porcentaje: 20,
      precio_final: 9.6,
      subtotal: 9.6,
      ahorro: 2.4,
      stock_disponible: 15,
    },
  ],
  items_regulares: [
    {
      producto_id: 2,
      nombre: 'Paracetamol 500mg',
      imagen_url: '/images/productos/paracetamol-500mg.png',
      cantidad: 1,
      precio_regular: 8,
      descuento_porcentaje: 0,
      precio_final: 8,
      subtotal: 8,
      ahorro: 0,
      stock_disponible: 20,
    },
  ],
  subtotal: 20,
  ahorro_total: 2.4,
  total: 17.6,
  reserva_expira_en: null,
};

const EMPTY_CART = {
  items_oferta: [],
  items_regulares: [],
  subtotal: 0,
  ahorro_total: 0,
  total: 0,
  reserva_expira_en: null,
};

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

function mockStorefrontFetch(options?: {
  cart?: typeof POPULATED_CART | typeof EMPTY_CART;
  catalogFails?: boolean;
}) {
  const cart = options?.cart ?? POPULATED_CART;
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/api/v1/carrito/items') && method === 'POST') {
      return { ok: true, status: 200, json: async () => POPULATED_CART };
    }
    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => cart };
    }
    if (url.includes('/api/v1/catalogo')) {
      if (options?.catalogFails) {
        throw new Error('Catalogo offline');
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: CATALOG_OFFERS_MOCK,
          next_cursor: null,
          has_next: false,
        }),
      };
    }
    if (url.includes('/api/v1/zonas')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes('/api/v1/direcciones')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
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

describe('KAN-30 [SV2-B2] Bloque 2 — Home comercial, Header + CartDrawer, Footer y Auth Split-Screen', () => {
  // =========================================================================
  // 1. HOME COMERCIAL VIVA (/)
  // =========================================================================
  describe('1. Home comercial viva (/) — Home.tsx', () => {
    it('renderiza hero-botica.png, CTA OCR, los 4 pilares de confianza y buscador que navega a /catalogo?q=Paracetamol', async () => {
      mockStorefrontFetch();
      const Home = await importPage('Home');
      const { container } = renderInRouter(<Home />, '/');

      expect(screen.getByRole('heading', { level: 1, name: 'Botica la Luz' })).not.toBeNull();
      expect(container.querySelector('img[src="/images/hero-botica.png"]')).not.toBeNull();

      const ocrLink = screen.getByRole('link', { name: 'Leer receta médica (OCR)' });
      expect(ocrLink.getAttribute('href')).toBe('/receta');

      // 4 pilares de confianza
      expect(screen.getByText('Entrega por zona')).not.toBeNull();
      expect(screen.getByText('Reserva de stock 24h')).not.toBeNull();
      expect(screen.getByText('Retiro en botica')).not.toBeNull();
      expect(screen.getByText('Pago seguro Stripe')).not.toBeNull();

      // Todos los SVG dentro de Home llevan aria-hidden="true"
      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }

      // Buscador directo de portada -> /catalogo?q=Paracetamol
      const heroInput = screen.getByRole('searchbox', {
        name: 'Buscar medicamentos en portada',
      }) as HTMLInputElement;
      fireEvent.change(heroInput, { target: { value: 'Paracetamol' } });
      fireEvent.submit(heroInput.closest('form')!);
      expect(screen.getByTestId('current-location').textContent).toBe('/catalogo?q=Paracetamol');
    });

    it('vitrina "Ofertas y Precios Bajos" consume catálogo, muestra S/ + imagen local y agrega al carrito vía POST', async () => {
      const fetchMock = mockStorefrontFetch();
      const Home = await importPage('Home');
      const { container } = renderInRouter(<Home />, '/');

      expect(
        screen.getByRole('heading', { level: 2, name: 'Ofertas y Precios Bajos' }),
      ).not.toBeNull();

      await waitFor(() => {
        expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
        expect(screen.getByText('Paracetamol 500mg')).not.toBeNull();
      });

      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/catalogo')),
      ).toBe(true);
      expect(container.querySelector('img[src="/images/productos/ibuprofeno-400mg.png"]')).not.toBeNull();
      expect(screen.getAllByText(/S\/\s*\d+\.\d{2}/).length).toBeGreaterThan(0);

      const addBtn = screen.getByRole('button', { name: 'Agregar Ibuprofeno 400mg al carrito' });
      fireEvent.click(addBtn);

      await waitFor(() => {
        const postCall = fetchMock.mock.calls.find(
          ([u, init]) =>
            String(u).includes('/api/v1/carrito/items') &&
            String((init as RequestInit)?.method).toUpperCase() === 'POST',
        );
        expect(postCall).toBeDefined();
        expect(JSON.parse(String((postCall![1] as RequestInit).body))).toEqual({
          producto_id: 1,
          cantidad: 1,
        });
      });
    });

    it('degrada de forma segura si falla la consulta del catálogo sin ocultar hero ni enlaces principales', async () => {
      mockStorefrontFetch({ catalogFails: true });
      const Home = await importPage('Home');
      const { container } = renderInRouter(<Home />, '/');

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Botica la Luz' })).not.toBeNull();
      });
      expect(container.querySelector('img[src="/images/hero-botica.png"]')).not.toBeNull();
      expect(screen.getByRole('link', { name: 'Explorar catálogo' }).getAttribute('href')).toBe('/catalogo');
      expect(screen.getByRole('link', { name: 'Ver carrito' }).getAttribute('href')).toBe('/carrito');
      expect(screen.getByRole('link', { name: 'Leer receta médica (OCR)' }).getAttribute('href')).toBe('/receta');
    });
  });

  // =========================================================================
  // 2. STOREFRONT LAYOUT: HEADER BUSCADOR, CART DRAWER Y FOOTER CORPORATIVO
  // =========================================================================
  describe('2. StorefrontLayout — Buscador global, CartDrawer lateral y Footer corporativo', () => {
    it('buscador global en Header navega a /catalogo?q=Ibuprofeno y conserva enlace Carrito: N con aria-live="polite"', async () => {
      mockStorefrontFetch({ cart: POPULATED_CART });
      const { container } = renderAppAt('/catalogo');

      const header = container.querySelector('header')!;
      const searchInput = within(header).getByLabelText('Buscar en el catálogo') as HTMLInputElement;
      fireEvent.change(searchInput, { target: { value: 'Ibuprofeno' } });
      fireEvent.submit(searchInput.closest('form')!);

      await waitFor(() => {
        expect(`${window.location.pathname}${window.location.search}`).toBe('/catalogo?q=Ibuprofeno');
      });

      await waitFor(() => {
        const cartLinks = screen.getAllByRole('link', { name: /Carrito:\s*2/i });
        expect(cartLinks[0].getAttribute('href')).toBe('/carrito');
        const liveAttr =
          cartLinks[0].getAttribute('aria-live') ??
          cartLinks[0].querySelector('[aria-live]')?.getAttribute('aria-live') ??
          cartLinks[0].closest('[aria-live]')?.getAttribute('aria-live');
        expect(liveAttr).toBe('polite');
      });
    });

    it('CartDrawer abre con "Abrir mini-carrito", muestra ofertas arriba + regulares + subtotal + enlaces y cierra con botón o Escape', async () => {
      const fetchMock = mockStorefrontFetch({ cart: POPULATED_CART });
      renderAppAt('/catalogo');

      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: /Carrito:\s*2/i }).length).toBeGreaterThan(0);
      });

      const openBtn = screen.getByRole('button', { name: 'Abrir mini-carrito' }) as HTMLButtonElement;
      expect(openBtn.getAttribute('aria-controls')).toBe('storefront-cart-drawer');
      expect(openBtn.getAttribute('aria-expanded')).toBe('false');

      fireEvent.click(openBtn);
      expect(openBtn.getAttribute('aria-expanded')).toBe('true');

      const dialog = screen.getByRole('dialog', { name: 'Mini-carrito' });
      expect(dialog.id).toBe('storefront-cart-drawer');
      expect(dialog.getAttribute('aria-modal')).toBe('true');

      // Ofertas antes que Regulares
      const ofertaItem = within(dialog).getByText('Ibuprofeno 400mg');
      const regularItem = within(dialog).getByText('Paracetamol 500mg');
      expect(
        ofertaItem.compareDocumentPosition(regularItem) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      expect(within(dialog).getAllByText(/S\/\s*(17\.60|20\.00)/).length).toBeGreaterThan(0);
      expect(within(dialog).getByRole('link', { name: 'Ver carrito completo' }).getAttribute('href')).toBe('/carrito');
      expect(within(dialog).getByRole('link', { name: 'Ir a pagar' }).getAttribute('href')).toBe('/checkout');

      // PA-06: abrir mini-carrito NO dispara POST /api/v1/checkout
      expect(
        fetchMock.mock.calls.some(
          ([u, init]) =>
            String(u).includes('/api/v1/checkout') &&
            String((init as RequestInit)?.method).toUpperCase() === 'POST',
        ),
      ).toBe(false);

      // Cierre con botón "Cerrar mini-carrito"
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar mini-carrito' }));
      expect(screen.queryByRole('dialog', { name: 'Mini-carrito' })).toBeNull();

      // Reabrir y cerrar con tecla Escape
      fireEvent.click(openBtn);
      const reopened = screen.getByRole('dialog', { name: 'Mini-carrito' });
      fireEvent.keyDown(reopened, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Mini-carrito' })).toBeNull();
    });

    it('CartDrawer en carrito vacío muestra "Tu carrito está vacío" y no muestra "Ir a pagar"', async () => {
      mockStorefrontFetch({ cart: EMPTY_CART });
      renderAppAt('/catalogo');

      const openBtn = screen.getByRole('button', { name: 'Abrir mini-carrito' });
      fireEvent.click(openBtn);

      const dialog = screen.getByRole('dialog', { name: 'Mini-carrito' });
      expect(await within(dialog).findByText(/Tu carrito está vacío/i)).not.toBeNull();
      expect(within(dialog).queryByRole('link', { name: 'Ir a pagar' })).toBeNull();
    });

    it('modo focused (/checkout) omite buscador global y botón mini-carrito', () => {
      mockStorefrontFetch();
      renderAppAt('/checkout');

      expect(screen.queryByLabelText('Buscar en el catálogo')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Abrir mini-carrito' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Volver al carrito' }).getAttribute('href')).toBe('/carrito');
    });

    it('Footer corporativo incluye BrandLogo, horarios, cobertura, LPDP, solo reposición física y pago seguro Stripe', () => {
      mockStorefrontFetch();
      const { container } = renderAppAt('/catalogo');

      const footer = container.querySelector('footer');
      expect(footer).not.toBeNull();

      // BrandLogo propio en footer
      const ownSvgs = Array.from(footer!.querySelectorAll('svg')).filter(
        (svg) => !svg.classList.contains('lucide-plus') && !svg.classList.contains('lucide'),
      );
      expect(ownSvgs.length).toBeGreaterThan(0);

      expect(within(footer!).getByText(/Atención digital 24\/7/i)).not.toBeNull();
      expect(within(footer!).getByText(/Cobertura por zonas/i)).not.toBeNull();
      expect(within(footer!).getByText(/Política de privacidad \(LPDP\)/i)).not.toBeNull();
      expect(within(footer!).getByText(/Solo reposición física/i)).not.toBeNull();
      expect(within(footer!).getByText(/Pago seguro Stripe/i)).not.toBeNull();
    });
  });

  // =========================================================================
  // 3. AUTH SPLIT-SCREEN (AuthSplitCard + Login/Registro/Activar) Y /restablecer
  // =========================================================================
  describe('3. AuthSplitCard y páginas Auth (Login, Registro, Activar) + aislamiento /restablecer', () => {
    it('AuthSplitCard se exporta desde components/ui y AuthSplitCard.module.css define @media (min-width: 1024px)', async () => {
      const uiMod = await import(/* @vite-ignore */ '../src/components/ui/' + 'index');
      expect((uiMod as any).AuthSplitCard).toBeDefined();

      const cssPath = path.join(SRC_ROOT, 'components', 'ui', 'AuthSplitCard.module.css');
      expect(fs.existsSync(cssPath), 'Falta frontend/src/components/ui/AuthSplitCard.module.css').toBe(true);
      const css = fs.readFileSync(cssPath, 'utf-8');
      expect(css).toMatch(/@media\s*\(\s*min-width\s*:\s*1024px\s*\)/i);
    });

    it('Login, Registro y Activar renderizan panel data-testid="auth-brand-panel" y Registro conserva exactamente 1 input', async () => {
      const pages = [
        { name: 'Login', route: '/login' },
        { name: 'Registro', route: '/registro' },
        { name: 'Activar', route: '/activar?token=TOK-KAN30' },
      ];

      for (const { name, route } of pages) {
        const PageComp = await importPage(name);
        const view = renderInRouter(<PageComp />, route);

        const brandPanel = screen.getByTestId('auth-brand-panel');
        expect(brandPanel.textContent).toContain('Botica la Luz');
        expect(brandPanel.querySelectorAll('input')).toHaveLength(0);
        for (const svg of Array.from(brandPanel.querySelectorAll('svg'))) {
          expect(svg.getAttribute('aria-hidden')).toBe('true');
        }

        if (name === 'Registro') {
          expect(
            view.container.querySelectorAll('input[type="email"]'),
            'Registro debe mantener exactamente 1 <input type="email"> (LPDP CA-1)',
          ).toHaveLength(1);
          expect(
            view.container.querySelectorAll('input#acepta_tratamiento_datos[type="checkbox"]'),
            'Registro debe incluir exactamente 1 checkbox LPDP #acepta_tratamiento_datos (delta HU-12)',
          ).toHaveLength(1);
          expect(
            view.container.querySelectorAll('input'),
            'Registro debe contener únicamente email + checkbox LPDP (sin campos PII extra)',
          ).toHaveLength(2);
        }

        view.unmount();
      }
    });

    it('/restablecer conserva aislamiento estricto (sin <nav>, sin buscador, sin mini-carrito ni enlaces a tienda)', () => {
      mockStorefrontFetch();
      const { container } = renderAppAt('/restablecer?token=TOK-AISLADO-30');

      expect(container.querySelector('nav')).toBeNull();
      expect(screen.queryByLabelText('Buscar en el catálogo')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Abrir mini-carrito' })).toBeNull();

      const forbidden = new Set(['/', '/catalogo', '/carrito', '/receta', '/registro', '/login']);
      for (const link of Array.from(container.querySelectorAll('a[href]'))) {
        expect(forbidden.has(link.getAttribute('href') ?? '')).toBe(false);
      }
    });
  });
});
