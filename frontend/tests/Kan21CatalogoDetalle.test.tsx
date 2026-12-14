import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

/**
 * Pruebas observables de caja negra — KAN-21 [UX-T03] Fase 1B:
 * Rediseño Catálogo Fuzzy Search (HU-03 con measureElement) y Detalle de Producto (HU-04).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-21.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación en curso del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');

const discountedProduct = {
  id: 1,
  nombre: 'Ibuprofeno 400mg',
  componentes: 'Ibuprofeno',
  imagen_url: null,
  precio_regular: 12,
  moneda: 'PEN',
  descuento_porcentaje: 20,
  stock_disponible: 4,
  stock_bajo: true,
  precios_bajos: true,
  requiere_receta: true,
};

const regularProduct = {
  id: 2,
  nombre: 'Paracetamol 500mg',
  componentes: 'Paracetamol',
  imagen_url: 'https://example.test/paracetamol.jpg',
  precio_regular: 8.5,
  moneda: 'PEN',
  descuento_porcentaje: 0,
  stock_disponible: 20,
  stock_bajo: false,
  precios_bajos: false,
  requiere_receta: false,
};

const detailProduct = {
  id: 1,
  nombre: 'Azitromicina 500mg',
  imagen_url: 'https://example.test/azitromicina.jpg',
  componentes: 'Azitromicina dihidrato 500mg',
  precio_regular: 18.5,
  moneda: 'PEN',
  descuento_porcentaje: 10,
  requiere_receta: true,
  detalle: 'Antibiótico de amplio espectro.',
  presentacion: 'Caja con 3 tabletas recubiertas',
  metodos_entrega: ['Delivery', 'Retiro en botica'],
  contraindicaciones: 'Hipersensibilidad a macrólidos.',
  precauciones_advertencias: 'Usar bajo supervisión profesional.',
  reacciones_adversas: 'Náuseas y dolor abdominal.',
  precios_bajos: true,
  stock_disponible: 3,
};

const emptyCart = {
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

function mockVirtualizerMeasurements() {
  class MockResizeObserver {
    private callback: (entries: unknown[]) => void;

    constructor(callback: (entries: unknown[]) => void) {
      this.callback = callback;
    }

    observe(target: Element) {
      this.callback([
        {
          target,
          contentRect: { width: 800, height: 600 },
          borderBoxSize: [{ blockSize: 220, inlineSize: 800 }],
        },
      ]);
    }

    unobserve() {}
    disconnect() {}
  }

  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 800,
    height: 600,
    top: 0,
    right: 800,
    bottom: 600,
    left: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1200);
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  return (mod as any).default ?? (mod as any)[fileName] ?? null;
}

function renderCatalogo(Catalogo: React.ComponentType<any>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/catalogo']}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <Catalogo />
                <LocationDisplay />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderDetalle(DetalleProducto: React.ComponentType<any>, entry = '/catalogo/productos/1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route
            path="/catalogo/productos/:id"
            element={
              <>
                <DetalleProducto />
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

function mockCatalogoFetch(items: unknown[] = [discountedProduct]) {
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => emptyCart };
    }
    if (url.includes('/api/v1/catalogo')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items, next_cursor: null, has_next: false }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockDetalleFetch(product: Record<string, unknown> = detailProduct) {
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/carrito/items')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ...emptyCart,
          items_oferta: [{ producto_id: 1, cantidad: 4, descuento_porcentaje: 10 }],
        }),
      };
    }
    if (url.includes('/api/v1/carrito')) {
      return { ok: true, status: 200, json: async () => emptyCart };
    }
    if (url.includes('/api/v1/catalogo/productos')) {
      return { ok: true, status: 200, json: async () => product };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('KAN-21 [UX-T03] Fase 1B — Catálogo (HU-03) y Detalle de Producto (HU-04)', () => {
  // =========================================================================
  // 1. CATÁLOGO (/catalogo)
  // =========================================================================
  describe('1. Catálogo (/catalogo) — Catalogo.tsx', () => {
    it('configura measureElement dinámico con data-index y sin height fijo virtualItem.size en Catalogo.tsx', async () => {
      const src = fs.readFileSync(path.join(PAGES_DIR, 'Catalogo.tsx'), 'utf-8');

      expect(src, 'Catalogo.tsx debe usar virtualizer.measureElement').toMatch(/measureElement/);
      expect(src, 'Catalogo.tsx debe asignar data-index a los ítems virtualizados').toMatch(
        /data-index/,
      );
      expect(src, 'Catalogo.tsx no debe fijar height: virtualItem.size').not.toMatch(
        /height\s*:\s*virtualItem\.size/,
      );
      expect(src, 'Catalogo.tsx debe definir getItemKey en useVirtualizer').toMatch(/getItemKey/);

      mockVirtualizerMeasurements();
      mockCatalogoFetch([discountedProduct]);

      const Catalogo = await importPage('Catalogo');
      const { container } = renderCatalogo(Catalogo);

      await waitFor(() => {
        expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      });

      const listContainer = screen.getByLabelText('Productos del catálogo');
      const virtualNode = listContainer.querySelector('[data-index="0"]') as HTMLElement | null;
      expect(virtualNode, 'El primer ítem virtualizado debe llevar data-index="0"').not.toBeNull();
      expect(virtualNode?.style.height).toBe('');

      // Sin paginación (ADR-0010 / HU-03)
      expect(screen.queryByText(/Página\s*1|Página\s*2|Siguiente|Anterior/i)).toBeNull();
      expect(container.querySelector('[data-index="0"]')).not.toBeNull();
    });

    it('durante la carga inicial muestra skeleton cards (aria-hidden="true") junto a "Cargando catálogo..."', async () => {
      vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => undefined)));

      const Catalogo = await importPage('Catalogo');
      const { container } = renderCatalogo(Catalogo);

      const status = screen.getByRole('status');
      expect(status.textContent).toContain('Cargando catálogo...');

      const hiddenSkeletons = Array.from(
        container.querySelectorAll('main [aria-hidden="true"]'),
      ).filter((el) => el.tagName.toLowerCase() !== 'svg');
      expect(
        hiddenSkeletons.length,
        'Durante isLoading deben renderizarse skeleton cards con aria-hidden="true"',
      ).toBeGreaterThan(0);
    });

    it('botón "Limpiar búsqueda" (aria-label) limpia el filtro y recarga el catálogo completo', async () => {
      mockVirtualizerMeasurements();
      const fetchMock = mockCatalogoFetch([discountedProduct]);

      const Catalogo = await importPage('Catalogo');
      renderCatalogo(Catalogo);

      await waitFor(() => {
        expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      });

      const input = screen.getByLabelText('Buscar productos') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'ibuprofeno' } });
      fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('q=ibuprofeno')),
        ).toBe(true);
      });

      const clearBtn = screen.getByRole('button', { name: 'Limpiar búsqueda' }) as HTMLButtonElement;
      expect(clearBtn.type).toBe('button');

      const callsBeforeClear = fetchMock.mock.calls.length;
      fireEvent.click(clearBtn);

      expect(input.value).toBe('');
      await waitFor(() => {
        const callsAfterClear = fetchMock.mock.calls
          .slice(callsBeforeClear)
          .map(([u]) => String(u));
        expect(
          callsAfterClear.some(
            (u) => u.includes('/api/v1/catalogo') && !u.includes('q=ibuprofeno'),
          ),
        ).toBe(true);
      });
    });

    it('muestra precio regular tachado (12.00) y precio descontado calculado al centavo (9.60) para 20%, y precio normal sin descuento', async () => {
      mockVirtualizerMeasurements();
      mockCatalogoFetch([discountedProduct]);

      const Catalogo = await importPage('Catalogo');
      const view1 = renderCatalogo(Catalogo);

      await waitFor(() => {
        expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      });

      // Precio regular tachado (<del> o <s>) con PEN 12.00
      const struck =
        view1.container.querySelector('del') ??
        view1.container.querySelector('s');
      expect(struck, 'Producto con descuento debe mostrar precio regular tachado (<del>)').not.toBeNull();
      expect(struck?.textContent).toContain('12.00');

      // Precio final descontado calculado al centavo: 12 * 0.8 = 9.60
      expect(screen.getByText(/9\.60/)).not.toBeNull();
      expect(screen.getByText(/Oferta\s*-20%/i)).not.toBeNull();

      view1.unmount();

      // Producto sin descuento: PEN 8.50 sin <del>
      mockCatalogoFetch([regularProduct]);
      const view2 = renderCatalogo(Catalogo);
      await waitFor(() => {
        expect(screen.getByText('Paracetamol 500mg')).not.toBeNull();
      });
      expect(screen.getByText(/8\.50/)).not.toBeNull();
      expect(view2.container.querySelector('del')).toBeNull();
    });

    it('coexistencia simultánea de badges (PA-UX-02): stock < 6 + Precios bajos + Oferta + Requiere receta y placeholder local sin placehold.co', async () => {
      mockVirtualizerMeasurements();
      mockCatalogoFetch([discountedProduct]);

      const Catalogo = await importPage('Catalogo');
      renderCatalogo(Catalogo);

      await waitFor(() => {
        expect(screen.getByText('Ibuprofeno 400mg')).not.toBeNull();
      });

      expect(screen.getByText('Últimas unidades disponibles (menos de 6 en stock)')).not.toBeNull();
      expect(screen.getByText('Precios bajos')).not.toBeNull();
      expect(screen.getByText(/Oferta\s*-20%/i)).not.toBeNull();
      expect(screen.getByText('Requiere receta')).not.toBeNull();

      // Imagen con imagen_url: null usa placeholder SVG local (sin placehold.co)
      const img = screen.getByRole('img', { name: 'Ibuprofeno 400mg' }) as HTMLImageElement;
      const srcAttr = img.getAttribute('src') ?? '';
      expect(srcAttr.length).toBeGreaterThan(0);
      expect(srcAttr).not.toMatch(/placehold\.co/i);
      expect(srcAttr).not.toMatch(/^(https?:)?\/\//i);
    });
  });

  // =========================================================================
  // 2. DETALLE DE PRODUCTO (/catalogo/productos/:id)
  // =========================================================================
  describe('2. Detalle de producto (/catalogo/productos/:id) — DetalleProducto.tsx', () => {
    it('muestra breadcrumb nav[aria-label="Ruta de navegación"] con link Catálogo y preserva enlace "Volver al catálogo"', async () => {
      mockDetalleFetch(detailProduct);

      const DetalleProducto = await importPage('DetalleProducto');
      renderDetalle(DetalleProducto);

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { level: 1, name: 'Azitromicina 500mg' }),
        ).not.toBeNull();
      });

      const breadcrumb = screen.getByRole('navigation', { name: 'Ruta de navegación' });
      const crumbCatalogLink = within(breadcrumb).getByRole('link', { name: 'Catálogo' });
      expect(crumbCatalogLink.getAttribute('href')).toBe('/catalogo');
      expect(breadcrumb.textContent).toContain('Azitromicina 500mg');

      const backLink = screen.getByRole('link', { name: 'Volver al catálogo' });
      expect(backLink.getAttribute('href')).toBe('/catalogo');

      fireEvent.click(crumbCatalogLink);
      expect(screen.getByTestId('current-location').textContent).toBe('/catalogo');
    });

    it('sincroniza botones "Disminuir cantidad" y "Aumentar cantidad" con el spinbutton respetando min 1 y max stock', async () => {
      mockDetalleFetch({ ...detailProduct, stock_disponible: 3 });

      const DetalleProducto = await importPage('DetalleProducto');
      const view1 = renderDetalle(DetalleProducto);

      await waitFor(() => {
        expect(screen.getByRole('spinbutton', { name: /cantidad/i })).not.toBeNull();
      });

      const spin = screen.getByRole('spinbutton', { name: /cantidad/i }) as HTMLInputElement;
      const decBtn = screen.getByRole('button', { name: 'Disminuir cantidad' }) as HTMLButtonElement;
      const incBtn = screen.getByRole('button', { name: 'Aumentar cantidad' }) as HTMLButtonElement;

      expect(decBtn.type).toBe('button');
      expect(incBtn.type).toBe('button');
      expect(spin.value).toBe('1');
      expect(decBtn.disabled).toBe(true);
      expect(incBtn.disabled).toBe(false);

      fireEvent.click(incBtn);
      expect(spin.value).toBe('2');
      expect(decBtn.disabled).toBe(false);
      expect(incBtn.disabled).toBe(false);

      fireEvent.click(incBtn);
      expect(spin.value).toBe('3');
      expect(incBtn.disabled).toBe(true);

      fireEvent.click(decBtn);
      expect(spin.value).toBe('2');
      expect(incBtn.disabled).toBe(false);

      view1.unmount();

      // Stock 0 -> ambos controles y Agregar al carrito deshabilitados
      mockDetalleFetch({ ...detailProduct, stock_disponible: 0 });
      renderDetalle(DetalleProducto);
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).not.toBeNull();
      });
      expect((screen.getByRole('button', { name: 'Disminuir cantidad' }) as HTMLButtonElement).disabled).toBe(true);
      expect((screen.getByRole('button', { name: 'Aumentar cantidad' }) as HTMLButtonElement).disabled).toBe(true);
      expect((screen.getByRole('button', { name: 'Agregar al carrito' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('muestra ayuda visual de límite 3 unidades por SKU (RF-03.6) sin bloquear compra válida y bloquea cantidad > stock', async () => {
      const fetchMock = mockDetalleFetch({ ...detailProduct, stock_disponible: 10 });

      const DetalleProducto = await importPage('DetalleProducto');
      renderDetalle(DetalleProducto);

      await waitFor(() => {
        expect(screen.getByRole('spinbutton', { name: /cantidad/i })).not.toBeNull();
      });

      // Ayuda visual visible mencionando límite 3 unidades / SKU
      expect(screen.getByText(/3\s*(u\.|unidades)\s*(por|\/)\s*(sku|producto)/i)).not.toBeNull();

      // Cantidad > stock bloquea sin POST
      const spin = screen.getByRole('spinbutton', { name: /cantidad/i }) as HTMLInputElement;
      fireEvent.change(spin, { target: { value: '11' } });
      fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));

      expect(
        screen.getAllByRole('alert').some((el) =>
          el.textContent?.includes('La cantidad supera el stock disponible.'),
        ),
      ).toBe(true);
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/carrito/items')),
      ).toBe(false);

      // Cantidad 4 (<= stock 10) NO queda bloqueada en cliente por la ayuda visual
      fireEvent.change(spin, { target: { value: '4' } });
      fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/carrito/items')),
        ).toBe(true);
      });
    });

    it('preserva metodos_entrega.join(", "), precio final descontado y bloques clínicos siempre desplegados sin tabs', async () => {
      mockDetalleFetch(detailProduct);

      const DetalleProducto = await importPage('DetalleProducto');
      const { container } = renderDetalle(DetalleProducto);

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { level: 1, name: 'Azitromicina 500mg' }),
        ).not.toBeNull();
      });

      // Modalidades de entrega exactas (join ', ')
      expect(screen.getByText(/Delivery,\s*Retiro en botica/)).not.toBeNull();

      // Precio regular 18.50 y precio final descontado 16.65 (10% dscto)
      expect(screen.getByText(/18\.50/)).not.toBeNull();
      expect(screen.getByText(/16\.65/)).not.toBeNull();

      // Bloques clínicos siempre visibles sin pestañas ocultas (RNF-02)
      expect(container.querySelector('[role="tablist"]')).toBeNull();
      expect(container.querySelector('[role="tab"]')).toBeNull();

      expect(screen.getByRole('heading', { level: 2, name: 'Contraindicaciones' })).not.toBeNull();
      expect(screen.getByText('Hipersensibilidad a macrólidos.')).not.toBeNull();

      expect(
        screen.getByRole('heading', { level: 2, name: 'Precauciones/Advertencias' }),
      ).not.toBeNull();
      expect(screen.getByText('Usar bajo supervisión profesional.')).not.toBeNull();

      expect(screen.getByRole('heading', { level: 2, name: 'Reacciones adversas' })).not.toBeNull();
      expect(screen.getByText('Náuseas y dolor abdominal.')).not.toBeNull();
    });
  });

  // =========================================================================
  // 3. ARQUITECTURA UI ADR-0021 EN CATALOGO.TSX Y DETALLEPRODUCTO.TSX
  // =========================================================================
  describe('3. Arquitectura UI ADR-0021 en Catalogo.tsx y DetalleProducto.tsx', () => {
    const pages = ['Catalogo.tsx', 'DetalleProducto.tsx'];

    it('elimina const styles inline, usa CSS Modules (*.module.css), cero placehold.co y cero import * de lucide-react', () => {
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
