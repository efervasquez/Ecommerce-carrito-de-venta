import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-31 [SV2-B3] Bloque 3 (Épica KAN-28):
 * Catálogo en grilla responsive 3–4 columnas virtualizada por filas, ?q=,
 * filtros rápidos, ordenamiento, Toasts flotantes globales y EmptyState.
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-31.md (v1.0, Aprobado 2026-12-14)
 * Escritas estrictamente contra el contrato sin inspeccionar el código nuevo del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');

const EMPTY_CART = {
  items_oferta: [],
  items_regulares: [],
  subtotal: 0,
  ahorro_total: 0,
  total: 0,
  reserva_expira_en: null,
};

const FILTER_PRODUCTS = [
  {
    id: 1,
    nombre: 'Ibuprofeno 400mg',
    componentes: 'Ibuprofeno',
    imagen_url: '/images/productos/ibuprofeno-400mg.png',
    precio_regular: 12,
    moneda: 'PEN',
    descuento_porcentaje: 20,
    stock_disponible: 10,
    stock_bajo: false,
    precios_bajos: false,
    requiere_receta: false,
  },
  {
    id: 2,
    nombre: 'Paracetamol 500mg',
    componentes: 'Paracetamol',
    imagen_url: '/images/productos/paracetamol-500mg.png',
    precio_regular: 8,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 20,
    stock_bajo: false,
    precios_bajos: true,
    requiere_receta: false,
  },
  {
    id: 3,
    nombre: 'Amoxicilina 500mg',
    componentes: 'Amoxicilina',
    imagen_url: '/images/productos/amoxicilina-500mg.png',
    precio_regular: 25,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 12,
    stock_bajo: false,
    precios_bajos: false,
    requiere_receta: true,
  },
  {
    id: 4,
    nombre: 'Vitamina C 500mg',
    componentes: 'Ácido ascórbico',
    imagen_url: '/images/productos/vitamina-c-500mg.png',
    precio_regular: 15,
    moneda: 'PEN',
    descuento_porcentaje: 10,
    stock_disponible: 18,
    stock_bajo: false,
    precios_bajos: true,
    requiere_receta: false,
  },
];

const SORT_PRODUCTS = [
  {
    id: 3,
    nombre: 'Amoxicilina 500mg',
    componentes: 'Amoxicilina',
    imagen_url: '/images/productos/amoxicilina-500mg.png',
    precio_regular: 25,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 12,
    stock_bajo: false,
    precios_bajos: false,
    requiere_receta: true,
  },
  {
    id: 1,
    nombre: 'Ibuprofeno 400mg',
    componentes: 'Ibuprofeno',
    imagen_url: '/images/productos/ibuprofeno-400mg.png',
    precio_regular: 20,
    moneda: 'PEN',
    descuento_porcentaje: 50,
    stock_disponible: 10,
    stock_bajo: false,
    precios_bajos: false,
    requiere_receta: false,
  },
  {
    id: 2,
    nombre: 'Paracetamol 500mg',
    componentes: 'Paracetamol',
    imagen_url: '/images/productos/paracetamol-500mg.png',
    precio_regular: 12,
    moneda: 'PEN',
    descuento_porcentaje: 10,
    stock_disponible: 20,
    stock_bajo: false,
    precios_bajos: true,
    requiere_receta: false,
  },
];

function mockVirtualizerMeasurements(width = 1440) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    configurable: true,
    writable: true,
  });

  class MockResizeObserver {
    private callback: (entries: unknown[]) => void;

    constructor(callback: (entries: unknown[]) => void) {
      this.callback = callback;
    }

    observe(target: Element) {
      this.callback([
        {
          target,
          contentRect: { width, height: 900 },
          borderBoxSize: [{ blockSize: 240, inlineSize: width }],
        },
      ]);
    }

    unobserve() {}
    disconnect() {}
  }

  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width,
    height: 900,
    top: 0,
    right: width,
    bottom: 900,
    left: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1800);
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  return (mod as any).default ?? (mod as any)[fileName] ?? null;
}

async function importToastStore() {
  const mod = await import(/* @vite-ignore */ '../src/store/' + 'useToastStore');
  return (mod as any).useToastStore;
}

async function importUiBarrel() {
  return await import(/* @vite-ignore */ '../src/components/ui/' + 'index');
}

function renderInRouter(ui: React.ReactElement, initialEntry: string, routePath = '*') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={routePath} element={ui} />
          <Route path="*" element={ui} />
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

function mockCatalogoFetch(items: unknown[] = FILTER_PRODUCTS) {
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/api/v1/carrito/items') && method === 'POST') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ...EMPTY_CART,
          items_oferta: [{ producto_id: 1, nombre: 'Ibuprofeno 400mg', cantidad: 1 }],
        }),
      };
    }
    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => EMPTY_CART };
    }
    if (url.includes('/api/v1/catalogo/productos/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ...FILTER_PRODUCTS[0],
          detalle: 'Analgésico y antiinflamatorio.',
          presentacion: 'Caja x 20 tabletas',
          metodos_entrega: ['Delivery', 'Retiro en botica'],
          contraindicaciones: 'Úlcera péptica.',
          precauciones_advertencias: 'Tomar con alimentos.',
          reacciones_adversas: 'Molestia gástrica.',
        }),
      };
    }
    if (url.includes('/api/v1/catalogo')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items, next_cursor: null, has_next: false }),
      };
    }
    if (url.includes('/api/v1/pedidos/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          numero: 'BL-31001',
          estado: 'Registrado',
          monto: 12,
          moneda: 'PEN',
          entrega: 'Retiro en botica',
          metodo_entrega: 'retiro',
          items: [{ producto_id: 1, nombre: 'Ibuprofeno 400mg', cantidad: 1, subtotal: 12 }],
        }),
      };
    }
    if (url.includes('/api/v1/despacho/zonas')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes('/api/v1/despacho/motorizados')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes('/api/v1/despacho/pedidos')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes('/api/v1/zonas')) {
      return { ok: true, status: 200, json: async () => [{ id: 1, nombre: 'Centro', distrito: 'Centro' }] };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(async () => {
  vi.restoreAllMocks();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
  try {
    const store = await importToastStore();
    store?.getState?.()?.clearToasts?.();
  } catch {
    // useToastStore puede aún estar en construcción por el DEV.
  }
});

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
  try {
    const store = await importToastStore();
    store?.getState?.()?.clearToasts?.();
  } catch {
    // noop
  }
});

describe('KAN-31 [SV2-B3] Bloque 3 — Catálogo grilla, filtros, orden, Toasts y EmptyState', () => {
  // =========================================================================
  // 1. CATÁLOGO: ?q=, GRILLA VIRTUALIZADA POR FILAS, FILTROS, ORDEN, CONTADOR
  // =========================================================================
  describe('1. Catálogo en grilla responsive, ?q=, filtros rápidos, ordenamiento y contador único', () => {
    it('lee ?q=Amoxicilina desde URL precargando #catalog-search y disparando GET catálogo con q=Amoxicilina', async () => {
      mockVirtualizerMeasurements(1440);
      const fetchMock = mockCatalogoFetch([FILTER_PRODUCTS[2]]);

      const Catalogo = await importPage('Catalogo');
      const { container } = renderInRouter(<Catalogo />, '/catalogo?q=Amoxicilina', '/catalogo');

      await screen.findByText('Amoxicilina 500mg');
      const searchInput = container.querySelector('#catalog-search') as HTMLInputElement;
      expect(searchInput.value).toBe('Amoxicilina');
      expect(
        fetchMock.mock.calls.some(
          ([u]) => String(u).includes('/api/v1/catalogo') && String(u).includes('q=Amoxicilina'),
        ),
      ).toBe(true);
    });

    it('virtualiza por filas con measureElement, data-index, getItemKey, sin height: virtualItem.size y con data-cols responsive', async () => {
      const src = fs.readFileSync(path.join(PAGES_DIR, 'Catalogo.tsx'), 'utf-8');
      expect(src).toMatch(/measureElement/);
      expect(src).toMatch(/data-index/);
      expect(src).toMatch(/getItemKey/);
      expect(src).not.toMatch(/height\s*:\s*virtualItem\.size/);

      // Desktop 1440px -> 4 columnas
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch(FILTER_PRODUCTS);
      const Catalogo = await importPage('Catalogo');
      const v1 = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');

      await screen.findByText('Ibuprofeno 400mg');
      expect(v1.container.querySelector('[data-index="0"]')).not.toBeNull();
      expect(v1.container.querySelector('[data-cols="4"]')).not.toBeNull();
      v1.unmount();

      // Móvil 500px -> 1 columna
      mockVirtualizerMeasurements(500);
      mockCatalogoFetch(FILTER_PRODUCTS);
      const v2 = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');

      await screen.findByText('Ibuprofeno 400mg');
      expect(v2.container.querySelector('[data-cols="1"]')).not.toBeNull();
      v2.unmount();
    });

    it('chips de filtro rápido (todos, oferta, precios_bajos, venta_libre, receta con aria-pressed) filtran correctamente', async () => {
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch(FILTER_PRODUCTS);

      const Catalogo = await importPage('Catalogo');
      const { container } = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');

      await screen.findByText('Ibuprofeno 400mg');

      const group = screen.getByRole('group', { name: 'Filtros rápidos' });
      const chip = (key: string) =>
        group.querySelector(`button[data-filter="${key}"]`) as HTMLButtonElement | null;

      for (const key of ['todos', 'oferta', 'precios_bajos', 'venta_libre', 'receta']) {
        expect(chip(key), `Falta chip data-filter="${key}"`).not.toBeNull();
      }
      expect(chip('todos')!.getAttribute('aria-pressed')).toBe('true');

      // Filtro: oferta (Ibuprofeno 20% + Vitamina C 10%)
      fireEvent.click(chip('oferta')!);
      expect(chip('oferta')!.getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      expect(screen.getByText('Vitamina C 500mg')).not.toBeNull();
      expect(screen.queryByText('Paracetamol 500mg')).toBeNull();
      expect(screen.queryByText('Amoxicilina 500mg')).toBeNull();

      // Filtro: precios_bajos (Paracetamol + Vitamina C)
      fireEvent.click(chip('precios_bajos')!);
      expect(chip('precios_bajos')!.getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByText('Paracetamol 500mg')).not.toBeNull();
      expect(screen.getByText('Vitamina C 500mg')).not.toBeNull();
      expect(screen.queryByText('Ibuprofeno 400mg')).toBeNull();
      expect(screen.queryByText('Amoxicilina 500mg')).toBeNull();

      // Filtro: venta_libre (todos menos Amoxicilina)
      fireEvent.click(chip('venta_libre')!);
      expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      expect(screen.getByText('Paracetamol 500mg')).not.toBeNull();
      expect(screen.queryByText('Amoxicilina 500mg')).toBeNull();

      // Filtro: receta (solo Amoxicilina)
      fireEvent.click(chip('receta')!);
      expect(screen.getByText('Amoxicilina 500mg')).not.toBeNull();
      expect(screen.queryByText('Ibuprofeno 400mg')).toBeNull();

      // Volver a todos
      fireEvent.click(chip('todos')!);
      expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      expect(screen.getByText('Amoxicilina 500mg')).not.toBeNull();
      expect(container.querySelectorAll('article').length).toBeGreaterThanOrEqual(4);
    });

    it('selector #catalog-sort (relevancia, precio_asc, descuento_desc) reordena por precio efectivo y por descuento', async () => {
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch(SORT_PRODUCTS);

      const Catalogo = await importPage('Catalogo');
      const { container } = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');

      await screen.findByText('Amoxicilina 500mg');

      const sortSelect = container.querySelector('select#catalog-sort') as HTMLSelectElement | null;
      expect(sortSelect, 'Debe existir <select id="catalog-sort">').not.toBeNull();

      const getOrderedNames = () =>
        Array.from(container.querySelectorAll('article h2')).map((h) => h.textContent?.trim());

      // Relevancia (orden devuelto por API)
      expect(getOrderedNames()).toEqual([
        'Amoxicilina 500mg',
        'Ibuprofeno 400mg',
        'Paracetamol 500mg',
      ]);

      // Menor precio efectivo: Ibuprofeno (10.00) < Paracetamol (10.80) < Amoxicilina (25.00)
      fireEvent.change(sortSelect!, { target: { value: 'precio_asc' } });
      expect(getOrderedNames()).toEqual([
        'Ibuprofeno 400mg',
        'Paracetamol 500mg',
        'Amoxicilina 500mg',
      ]);

      // Mayor descuento: Ibuprofeno (50%) > Paracetamol (10%) > Amoxicilina (0%)
      fireEvent.change(sortSelect!, { target: { value: 'descuento_desc' } });
      expect(getOrderedNames()).toEqual([
        'Ibuprofeno 400mg',
        'Paracetamol 500mg',
        'Amoxicilina 500mg',
      ]);
    });

    it('omite contador Carrito: N local dentro de StorefrontLayout pero lo mantiene en montaje aislado', async () => {
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch(FILTER_PRODUCTS);

      // Aislado -> sí muestra enlace Carrito: N dentro del componente
      const Catalogo = await importPage('Catalogo');
      const isolated = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');
      await screen.findByText('Ibuprofeno 400mg');
      expect(screen.getAllByRole('link', { name: /Carrito:\s*\d+/i }).length).toBeGreaterThanOrEqual(1);
      isolated.unmount();

      // Dentro de StorefrontLayout (vía App) -> NO duplica contador dentro de <main>
      const inShell = renderAppAt('/catalogo');
      await screen.findByText('Ibuprofeno 400mg');
      const main = inShell.container.querySelector('main')!;
      expect(within(main).queryByRole('link', { name: /Carrito:\s*\d+/i })).toBeNull();
      const header = inShell.container.querySelector('header')!;
      expect(within(header).getAllByRole('link', { name: /Carrito:\s*\d+/i }).length).toBeGreaterThanOrEqual(1);
      inShell.unmount();
    });
  });

  // =========================================================================
  // 2. TOASTS GLOBALES (useToastStore + ToastViewport + DISPARADORES)
  // =========================================================================
  describe('2. Sistema global de Toasts flotantes (useToastStore y ToastViewport)', () => {
    it('useToastStore (addToast, removeToast, clearToasts) y ToastViewport (role status/alert y Cerrar notificación)', async () => {
      const useToastStore = await importToastStore();
      const { ToastViewport } = await importUiBarrel();

      expect(typeof useToastStore).toBe('function');
      expect(ToastViewport).toBeDefined();

      const { container } = render(<ToastViewport />);
      const viewport = screen.getByTestId('toast-viewport');
      expect(viewport).not.toBeNull();

      act(() => {
        useToastStore.getState().addToast({
          message: 'Producto guardado',
          variant: 'success',
          durationMs: 0,
        });
        useToastStore.getState().addToast({
          message: 'Fallo temporal',
          variant: 'error',
          durationMs: 0,
        });
      });

      const statusToast = await within(viewport).findByRole('status');
      expect(statusToast.textContent).toContain('Producto guardado');

      const alertToast = within(viewport).getByRole('alert');
      expect(alertToast.textContent).toContain('Fallo temporal');

      // Cero estilos inline
      expect(container.querySelectorAll('[style]')).toHaveLength(0);

      // Cerrar primer toast vía botón accesible
      const closeButtons = within(viewport).getAllByRole('button', { name: 'Cerrar notificación' });
      expect(closeButtons).toHaveLength(2);
      fireEvent.click(closeButtons[0]);

      await waitFor(() => {
        expect(within(viewport).queryByText('Producto guardado')).toBeNull();
        expect(within(viewport).queryByText('Fallo temporal')).not.toBeNull();
      });

      act(() => {
        useToastStore.getState().clearToasts();
      });
      await waitFor(() => {
        expect(within(viewport).queryByText('Fallo temporal')).toBeNull();
      });
    });

    it('agregar al carrito en Catalogo, DetalleProducto y Home y copiar #pedido en Confirmacion disparan toast en useToastStore', async () => {
      const useToastStore = await importToastStore();

      // 1) Catalogo
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch([FILTER_PRODUCTS[0]]);
      const Catalogo = await importPage('Catalogo');
      const vCat = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');
      const catBtn = await screen.findByRole('button', { name: 'Agregar Ibuprofeno 400mg al carrito' });
      fireEvent.click(catBtn);
      await waitFor(() => {
        expect(
          useToastStore
            .getState()
            .toasts.some((t: any) => t.message === 'Producto agregado al carrito.'),
        ).toBe(true);
      });
      vCat.unmount();
      act(() => {
        useToastStore.getState().clearToasts();
      });

      // 2) DetalleProducto
      mockCatalogoFetch([FILTER_PRODUCTS[0]]);
      const DetalleProducto = await importPage('DetalleProducto');
      const vDet = renderInRouter(<DetalleProducto />, '/catalogo/productos/1', '/catalogo/productos/:id');
      const detBtn = await screen.findByRole('button', { name: 'Agregar al carrito' });
      fireEvent.click(detBtn);
      await waitFor(() => {
        expect(
          useToastStore
            .getState()
            .toasts.some((t: any) => t.message === 'Producto agregado al carrito.'),
        ).toBe(true);
      });
      vDet.unmount();
      act(() => {
        useToastStore.getState().clearToasts();
      });

      // 3) Home
      mockCatalogoFetch([FILTER_PRODUCTS[0]]);
      const Home = await importPage('Home');
      const vHome = renderInRouter(<Home />, '/', '/');
      const homeBtn = await screen.findByRole('button', { name: 'Agregar Ibuprofeno 400mg al carrito' });
      fireEvent.click(homeBtn);
      await waitFor(() => {
        expect(
          useToastStore
            .getState()
            .toasts.some((t: any) => t.message === 'Producto agregado al carrito.'),
        ).toBe(true);
      });
      vHome.unmount();
      act(() => {
        useToastStore.getState().clearToasts();
      });

      // 4) Confirmacion (Copiar #pedido)
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockResolvedValue(undefined) },
        configurable: true,
      });
      mockCatalogoFetch();
      const Confirmacion = await importPage('Confirmacion');
      const vConf = renderInRouter(<Confirmacion />, '/pedidos/BL-31001', '/pedidos/:numero');
      const copyBtn = await screen.findByRole('button', { name: /Copiar #pedido/i });
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(
          useToastStore
            .getState()
            .toasts.some((t: any) => t.message === 'Número de pedido copiado'),
        ).toBe(true);
      });
      vConf.unmount();
    });
  });

  // =========================================================================
  // 3. EMPTY STATE (EmptyState + INTEGRACIONES)
  // =========================================================================
  describe('3. Componente EmptyState e integración en Catalogo, Carrito, Despacho y BackofficeDespacho', () => {
    it('EmptyState se exporta desde components/ui y renderiza data-testid="empty-state" sin estilos inline', async () => {
      const { EmptyState } = await importUiBarrel();
      expect(EmptyState).toBeDefined();

      const { container } = render(
        <EmptyState
          title="Sin resultados"
          description="Prueba otro término"
          action={<button type="button">Restablecer</button>}
        />,
      );
      const box = screen.getByTestId('empty-state');
      expect(box.textContent).toContain('Sin resultados');
      expect(box.textContent).toContain('Prueba otro término');
      expect(within(box).getByRole('button', { name: 'Restablecer' })).not.toBeNull();
      expect(container.querySelectorAll('[style]')).toHaveLength(0);
    });

    it('Catalogo sin resultados, Carrito vacío, Despacho y BackofficeDespacho sin pedidos renderizan EmptyState preservando textos exactos', async () => {
      // 1) Catalogo sin resultados
      mockVirtualizerMeasurements(1440);
      mockCatalogoFetch([]);
      const Catalogo = await importPage('Catalogo');
      const vCat = renderInRouter(<Catalogo />, '/catalogo', '/catalogo');
      const catEmpty = await screen.findByTestId('empty-state');
      expect(catEmpty.textContent).toContain('No se encontraron productos.');
      vCat.unmount();

      // 2) Carrito vacío
      mockCatalogoFetch([]);
      const Carrito = await importPage('Carrito');
      const vCart = renderInRouter(<Carrito />, '/carrito', '/carrito');
      const cartEmpty = await screen.findByTestId('empty-state');
      expect(cartEmpty.textContent).toContain('Tu carrito está vacío');
      expect(screen.getByText('No hay productos en oferta.')).not.toBeNull();
      expect(screen.getByText('No hay productos regulares.')).not.toBeNull();
      vCart.unmount();

      // 3) Despacho sin pendientes
      useAuthStore.getState().setSession('tok-moto', {
        id: 7,
        email: 'moto@boticalaluz.pe',
        rol: 'motorizado',
      });
      mockCatalogoFetch([]);
      const Despacho = await importPage('Despacho');
      const vDesp = renderInRouter(<Despacho />, '/despacho', '/despacho');
      await waitFor(() => {
        const despEmpties = screen.getAllByTestId('empty-state');
        expect(
          despEmpties.some((el) => el.textContent?.includes('No hay pedidos pendientes en la zona.')),
        ).toBe(true);
      });
      vDesp.unmount();

      // 4) BackofficeDespacho sin pedidos
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockCatalogoFetch([]);
      const BackofficeDespacho = await importPage('BackofficeDespacho');
      const vBo = renderInRouter(<BackofficeDespacho />, '/backoffice/despacho', '/backoffice/despacho');
      await waitFor(() => {
        const boEmpties = screen.getAllByTestId('empty-state');
        expect(
          boEmpties.some((el) => el.textContent?.includes('No hay pedidos para el filtro seleccionado.')),
        ).toBe(true);
      });
      vBo.unmount();
    });
  });
});
