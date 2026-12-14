import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-22 [UX-T04] Fase 1C:
 * Rediseño Carrito (HU-05 CTA unificado PA-06/DT-07) y Checkout Stripe / Confirmación (HU-07 429/409).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-22.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación en curso del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');
const MSG_OTHER = 'El pago no pudo procesarse. Por favor intente con otra tarjeta';

vi.mock(
  '@stripe/stripe-js',
  () => ({
    loadStripe: async () => ({
      confirmPayment: vi.fn(async () => ({ paymentIntent: { id: 'pi_test', status: 'succeeded' } })),
      confirmCardPayment: vi.fn(async () => ({ paymentIntent: { id: 'pi_test', status: 'succeeded' } })),
      createPaymentMethod: vi.fn(async () => ({ paymentMethod: { id: 'pm_test' } })),
    }),
  }),
  { virtual: true },
);

vi.mock(
  '@stripe/react-stripe-js',
  () => ({
    Elements: ({ children }: any) => children,
    CardElement: () => 'card-element-mock',
    PaymentElement: () => 'payment-element-mock',
    useStripe: () => ({
      confirmPayment: vi.fn(async () => ({ paymentIntent: { id: 'pi_test', status: 'succeeded' } })),
      confirmCardPayment: vi.fn(async () => ({ paymentIntent: { id: 'pi_test', status: 'succeeded' } })),
      createPaymentMethod: vi.fn(async () => ({ paymentMethod: { id: 'pm_test' } })),
    }),
    useElements: () => ({ getElement: () => ({}) }),
  }),
  { virtual: true },
);

function buildCartPayload(overrides?: { reserva_expira_en?: string | null }) {
  return {
    items_oferta: [
      {
        producto_id: 1,
        nombre: 'Ibuprofeno 400mg',
        imagen_url: null,
        cantidad: 2,
        precio_regular: 12,
        descuento_porcentaje: 20,
        precio_final: 9.6,
        subtotal: 19.2,
        ahorro: 4.8,
        stock_disponible: 5,
      },
    ],
    items_regulares: [
      {
        producto_id: 2,
        nombre: 'Paracetamol 500mg',
        imagen_url: null,
        cantidad: 1,
        precio_regular: 8,
        descuento_porcentaje: 0,
        precio_final: 8,
        subtotal: 8,
        ahorro: 0,
        stock_disponible: 10,
      },
    ],
    subtotal: 32,
    ahorro_total: 4.8,
    total: 27.2,
    reserva_expira_en:
      overrides && 'reserva_expira_en' in overrides
        ? overrides.reserva_expira_en
        : null,
  };
}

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

function renderInRouter(ui: React.ReactElement, initialEntry: string, routePattern = '*') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path={routePattern}
            element={
              <>
                {ui}
                <LocationDisplay />
              </>
            }
          />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockCartFetch(options?: {
  cart?: ReturnType<typeof buildCartPayload>;
  checkoutStatus?: number;
  checkoutBody?: unknown;
}) {
  const cart = options?.cart ?? buildCartPayload({ reserva_expira_en: null });
  const checkoutStatus = options?.checkoutStatus ?? 200;
  const checkoutBody = options?.checkoutBody ?? {
    ...cart,
    reserva_expira_en: '2026-12-14T12:00:00Z',
  };

  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/api/v1/checkout') && method === 'POST') {
      return {
        ok: checkoutStatus >= 200 && checkoutStatus < 300,
        status: checkoutStatus,
        json: async () => checkoutBody,
      };
    }

    if (url.includes('/api/v1/carrito/items/') && method === 'PATCH') {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const updated = buildCartPayload({ reserva_expira_en: cart.reserva_expira_en });
      if (typeof body.cantidad === 'number') {
        updated.items_oferta[0].cantidad = body.cantidad;
      }
      return { ok: true, status: 200, json: async () => updated };
    }

    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => cart };
    }

    return { ok: true, status: 200, json: async () => ({}) };
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockCheckoutFlowFetch(options?: {
  checkoutStatus?: number;
  checkoutBody?: unknown;
}) {
  const cart = buildCartPayload({ reserva_expira_en: '2026-12-14T12:00:00Z' });
  const checkoutStatus = options?.checkoutStatus ?? 200;
  const checkoutBody = options?.checkoutBody ?? {
    payment_intent_id: 'pi_test',
    client_secret: 'pi_test_secret',
    monto: 27.2,
    moneda: 'PEN',
    reserva_expira_en: '2026-12-14T12:00:00Z',
  };

  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/api/v1/checkout') && method === 'POST') {
      return {
        ok: checkoutStatus >= 200 && checkoutStatus < 300,
        status: checkoutStatus,
        json: async () => checkoutBody,
      };
    }
    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => cart };
    }
    if (url.includes('/api/v1/zonas')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: 1, nombre: 'Lima', distrito: 'Miraflores', tiempo_estimado_min: 30 }],
      };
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
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

describe('KAN-22 [UX-T04] Fase 1C — Carrito (HU-05) y Checkout/Confirmación (HU-07)', () => {
  // =========================================================================
  // 1. CARRITO (/carrito)
  // =========================================================================
  describe('1. Carrito (/carrito) — Carrito.tsx', () => {
    it('muestra Ofertas antes que Regulares, moneda unificada S/, % DSCTO y CTA único sin "Reservar y continuar"', async () => {
      mockCartFetch();
      const Carrito = await importPage('Carrito');
      renderInRouter(<Carrito />, '/carrito', '/carrito');

      const ofertas = await screen.findByRole('heading', { name: 'Productos en Oferta' });
      const regulares = screen.getByRole('heading', { name: 'Productos regulares' });

      expect(
        ofertas.compareDocumentPosition(regulares) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      expect(screen.getByText(/S\/\s*32\.00/)).not.toBeNull();
      expect(screen.getByText(/S\/\s*4\.80/)).not.toBeNull();
      expect(screen.getByText(/S\/\s*27\.20/)).not.toBeNull();
      expect(screen.getByText(/20%\s*DSCTO/i)).not.toBeNull();

      // CTA único "Continuar al pago" y ausencia de "Reservar y continuar"
      expect(screen.getByRole('button', { name: 'Continuar al pago' })).not.toBeNull();
      expect(screen.queryByRole('button', { name: /reservar y continuar/i })).toBeNull();
    });

    it('botones stepper "Disminuir cantidad" y "Aumentar cantidad" junto a spinbutton disparan PATCH', async () => {
      const fetchMock = mockCartFetch();
      const Carrito = await importPage('Carrito');
      renderInRouter(<Carrito />, '/carrito', '/carrito');

      await screen.findByText('Ibuprofeno 400mg');

      const incButtons = screen.getAllByRole('button', { name: /Aumentar cantidad/i });
      const decButtons = screen.getAllByRole('button', { name: /Disminuir cantidad/i });
      expect(incButtons.length).toBeGreaterThan(0);
      expect(decButtons.length).toBeGreaterThan(0);

      fireEvent.click(incButtons[0]);
      await waitFor(() => {
        const patchCall = fetchMock.mock.calls.find(
          ([u, init]) =>
            String(u).includes('/api/v1/carrito/items/1') &&
            String((init as RequestInit)?.method).toUpperCase() === 'PATCH',
        );
        expect(patchCall).toBeDefined();
        expect(JSON.parse(String((patchCall![1] as RequestInit).body)).cantidad).toBe(3);
      });

      fireEvent.click(decButtons[0]);
      await waitFor(() => {
        const patchCalls = fetchMock.mock.calls.filter(
          ([u, init]) =>
            String(u).includes('/api/v1/carrito/items/1') &&
            String((init as RequestInit)?.method).toUpperCase() === 'PATCH',
        );
        expect(patchCalls.length).toBeGreaterThanOrEqual(2);
      });
    });

    it('CTA "Continuar al pago" con usuario autenticado navega directo a /checkout SIN llamar POST /api/v1/checkout (PA-06)', async () => {
      useAuthStore.getState().setSession('jwt-cliente-kan22', {
        id: 15,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      const fetchMock = mockCartFetch({ cart: buildCartPayload({ reserva_expira_en: null }) });
      const Carrito = await importPage('Carrito');
      renderInRouter(<Carrito />, '/carrito', '/carrito');

      const cta = await screen.findByRole('button', { name: 'Continuar al pago' });
      fireEvent.click(cta);

      await waitFor(() => {
        expect(screen.getByTestId('current-location').textContent).toBe('/checkout');
      });

      const checkoutPosts = fetchMock.mock.calls.filter(
        ([u, init]) =>
          String(u).includes('/api/v1/checkout') &&
          String((init as RequestInit)?.method).toUpperCase() === 'POST',
      );
      expect(checkoutPosts).toHaveLength(0);
    });

    it('CTA "Continuar al pago" con guest sin reserva llama POST /api/v1/checkout y redirige a /login?next=/checkout', async () => {
      const fetchMock = mockCartFetch({ cart: buildCartPayload({ reserva_expira_en: null }) });
      const Carrito = await importPage('Carrito');
      renderInRouter(<Carrito />, '/carrito', '/carrito');

      const cta = await screen.findByRole('button', { name: 'Continuar al pago' });
      fireEvent.click(cta);

      await waitFor(() => {
        expect(screen.getByTestId('current-location').textContent).toBe('/login?next=/checkout');
      });

      const checkoutPosts = fetchMock.mock.calls.filter(
        ([u, init]) =>
          String(u).includes('/api/v1/checkout') &&
          String((init as RequestInit)?.method).toUpperCase() === 'POST',
      );
      expect(checkoutPosts).toHaveLength(1);
    });

    it('CTA "Continuar al pago" con guest y reserva ya activa redirige a /login?next=/checkout SIN re-invocar POST /api/v1/checkout', async () => {
      const fetchMock = mockCartFetch({
        cart: buildCartPayload({ reserva_expira_en: '2026-12-14T12:00:00Z' }),
      });
      const Carrito = await importPage('Carrito');
      renderInRouter(<Carrito />, '/carrito', '/carrito');

      const cta = await screen.findByRole('button', { name: 'Continuar al pago' });
      fireEvent.click(cta);

      await waitFor(() => {
        expect(screen.getByTestId('current-location').textContent).toBe('/login?next=/checkout');
      });

      const checkoutPosts = fetchMock.mock.calls.filter(
        ([u, init]) =>
          String(u).includes('/api/v1/checkout') &&
          String((init as RequestInit)?.method).toUpperCase() === 'POST',
      );
      expect(checkoutPosts).toHaveLength(0);
    });

    it('CTA "Continuar al pago" con guest ante error 409 o 429 muestra role="alert" sin redirigir', async () => {
      const Carrito = await importPage('Carrito');

      for (const errCase of [
        { status: 409, detail: 'Receta médica pendiente de validación' },
        { status: 429, detail: 'Demasiados inicios de checkout. Intente nuevamente.' },
      ]) {
        mockCartFetch({
          cart: buildCartPayload({ reserva_expira_en: null }),
          checkoutStatus: errCase.status,
          checkoutBody: { detail: errCase.detail },
        });

        const view = renderInRouter(<Carrito />, '/carrito', '/carrito');
        const cta = await screen.findByRole('button', { name: 'Continuar al pago' });
        fireEvent.click(cta);

        const alerts = await screen.findAllByRole('alert');
        expect(alerts.some((a) => a.textContent?.includes(errCase.detail))).toBe(true);
        expect(screen.getByTestId('current-location').textContent).toBe('/carrito');

        view.unmount();
      }
    });
  });

  // =========================================================================
  // 2. SERVICES/PAGOS.TS Y CHECKOUT (/checkout)
  // =========================================================================
  describe('2. Pagos (services/pagos.ts) y Checkout (/checkout) — Checkout.tsx', () => {
    it('services/pagos.ts exporta PagosApiError con status y detail', async () => {
      const pagosMod = await import(/* @vite-ignore */ '../src/services/' + 'pagos');
      const PagosApiError = (pagosMod as any).PagosApiError;

      expect(typeof PagosApiError).toBe('function');
      const err = new PagosApiError(429, 'Demasiados inicios de checkout.');
      expect(err).toBeInstanceOf(Error);
      expect(err.status).toBe(429);
      expect(err.detail).toBe('Demasiados inicios de checkout.');
      expect(err.message).toContain('Demasiados inicios de checkout.');
    });

    it('muestra lista completa de múltiples ítems sin duplicar nombres exactos y condiciona badge "Modo Pruebas" a VITE_STRIPE_MODE', async () => {
      mockCheckoutFlowFetch();
      const Checkout = await importPage('Checkout');

      // Modo sandbox (por defecto) -> muestra "Modo Pruebas"
      vi.stubEnv('VITE_STRIPE_MODE', 'test');
      const view1 = renderInRouter(<Checkout />, '/checkout', '/checkout');

      await screen.findByRole('button', { name: /Pagar ahora/i });
      expect(screen.getAllByText('Ibuprofeno 400mg')).toHaveLength(1);
      expect(screen.getAllByText('Paracetamol 500mg')).toHaveLength(1);
      expect(screen.getByText(/Modo Pruebas/i)).not.toBeNull();
      view1.unmount();

      // Modo live -> oculta "Modo Pruebas"
      vi.stubEnv('VITE_STRIPE_MODE', 'live');
      const view2 = renderInRouter(<Checkout />, '/checkout', '/checkout');
      await screen.findByRole('button', { name: /Pagar ahora/i });
      expect(screen.queryByText(/Modo Pruebas/i)).toBeNull();
      view2.unmount();
    });

    it('maneja HTTP 429 y HTTP 409 en Checkout mostrando detail (NO MSG_OTHER) y enviando credentials: "include"', async () => {
      const Checkout = await importPage('Checkout');

      for (const errCase of [
        { status: 429, detail: 'Demasiados inicios de checkout. Intente nuevamente.' },
        { status: 409, detail: 'La reserva expiró antes de confirmar el pago.' },
      ]) {
        const fetchMock = mockCheckoutFlowFetch({
          checkoutStatus: errCase.status,
          checkoutBody: { detail: errCase.detail },
        });

        const view = renderInRouter(<Checkout />, '/checkout', '/checkout');
        fireEvent.click(await screen.findByRole('button', { name: /Pagar ahora/i }));

        const alerts = await screen.findAllByRole('alert');
        expect(alerts.some((a) => a.textContent?.includes(errCase.detail))).toBe(true);
        expect(screen.queryByText(MSG_OTHER)).toBeNull();

        const checkoutCall = fetchMock.mock.calls.find(
          ([u, init]) =>
            String(u).includes('/api/v1/checkout') &&
            String((init as RequestInit)?.method).toUpperCase() === 'POST',
        );
        expect(checkoutCall).toBeDefined();
        expect((checkoutCall![1] as RequestInit)?.credentials).toBe('include');

        view.unmount();
      }
    });
  });

  // =========================================================================
  // 3. CONFIRMACIÓN (/pedidos/:numero)
  // =========================================================================
  describe('3. Confirmación (/pedidos/:numero) — Confirmacion.tsx', () => {
    it('muestra el pedido, botón "Copiar #pedido" copia al portapapeles con confirmación role="status" y cero botones de reembolso', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          numero: 'BL-10045',
          estado: 'Registrado',
          monto: 27.2,
          moneda: 'PEN',
          entrega: 'Retiro en botica',
          metodo_entrega: 'retiro',
          items: [
            {
              producto_id: 1,
              nombre: 'Ibuprofeno 400mg',
              cantidad: 2,
              precio_unitario: 9.6,
              subtotal: 19.2,
            },
          ],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const Confirmacion = await importPage('Confirmacion');
      renderInRouter(<Confirmacion />, '/pedidos/BL-10045', '/pedidos/:numero');

      await waitFor(() => {
        expect(screen.getByText(/#BL-10045/)).not.toBeNull();
      });

      expect(screen.getByText(/¡Pago confirmado!/i)).not.toBeNull();
      expect(screen.getByText(/S\/\s*27\.20/)).not.toBeNull();
      expect(screen.getByRole('link', { name: 'Seguir comprando' }).getAttribute('href')).toBe('/catalogo');

      const copyBtn = screen.getByRole('button', { name: /Copiar #pedido/i }) as HTMLButtonElement;
      expect(copyBtn.type).toBe('button');
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(String(writeText.mock.calls[0][0])).toContain('#BL-10045');
      });

      const status = await screen.findByRole('status');
      expect(status.textContent?.length).toBeGreaterThan(0);

      // Política cerrada RF-04.2: cero botones de reembolso
      expect(
        screen.queryByRole('button', { name: /reembolso|devolucion|devolución|cancelar pago/i }),
      ).toBeNull();
    });
  });

  // =========================================================================
  // 4. ARQUITECTURA UI ADR-0021
  // =========================================================================
  describe('4. Arquitectura UI ADR-0021 en Carrito, Checkout y Confirmacion', () => {
    const pages = ['Carrito.tsx', 'Checkout.tsx', 'Confirmacion.tsx'];

    it('elimina const styles inline, usa CSS Modules (*.module.css), cero placehold.co y cero import * lucide-react', () => {
      for (const file of pages) {
        const src = fs.readFileSync(path.join(PAGES_DIR, file), 'utf-8');
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
        expect(src, `${file} no debe referenciar placehold.co`).not.toMatch(/placehold\.co/i);
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
      }
    });
  });
});
