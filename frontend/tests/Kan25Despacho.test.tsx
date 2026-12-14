import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra Frontend — KAN-25 [UX-T07] Fase 3A (Must):
 * Rediseño Despacho Logístico (HU-08): dropdowns motorizados/zonas, responsable en historial,
 * stepper de 4 estados y pestaña "Excepciones técnicas (Incidencia de stock)".
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-25.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación nueva del DEV.
 */

const PAGES_DIR = path.resolve(__dirname, '../src/pages');

const ZONAS_MOCK = [
  {
    id: 1,
    zona_id: 1,
    nombre: 'Botica Centro',
    distrito: 'Centro',
    tiempo_estimado_min: 30,
    pedidos_registrados: 1,
    pedidos_preparando: 0,
    pedidos_en_camino: 0,
    pedidos_entregados: 0,
  },
  {
    id: 2,
    zona_id: 2,
    nombre: 'Botica Miraflores',
    distrito: 'Miraflores',
    tiempo_estimado_min: 40,
    pedidos_registrados: 0,
    pedidos_preparando: 0,
    pedidos_en_camino: 0,
    pedidos_entregados: 0,
  },
];

const MOTORIZADOS_MOCK = [
  { id: 7, email: 'motorizado.uno@boticalaluz.pe', rol: 'motorizado' },
  { id: 9, email: 'motorizado.dos@boticalaluz.pe', rol: 'motorizado' },
];

const PEDIDO_NORMAL = {
  numero: 'BL-10045',
  estado: 'Registrado',
  zona_id: 1,
  distrito: 'Centro',
  metodo_entrega: 'delivery',
  motorizado_id: null,
  monto: 32.5,
  creado_en: '2026-12-13T10:00:00',
};

const PEDIDO_INCIDENCIA = {
  numero: 'BL-10099',
  estado: 'incidencia_stock',
  zona_id: 1,
  distrito: 'Centro',
  metodo_entrega: 'delivery',
  motorizado_id: null,
  monto: 19.0,
  creado_en: '2026-12-13T10:05:00',
};

const HISTORIAL_MOCK = [
  {
    estado_anterior: null,
    estado_nuevo: 'Registrado',
    usuario_id: null,
    usuario_email: null,
    usuario_rol: null,
    timestamp: '2026-12-13T10:00:00',
  },
  {
    estado_anterior: 'Registrado',
    estado_nuevo: 'Preparando producto',
    usuario_id: 1,
    usuario_email: 'admin.despacho@boticalaluz.pe',
    usuario_rol: 'admin',
    timestamp: '2026-12-13T10:15:00',
  },
];

function ok(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: async () => body });
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  return (mod as any).default ?? (mod as any)[fileName] ?? null;
}

function renderInRouter(ui: React.ReactElement, entry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="*" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockBackofficeFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);

    if (url.includes('/api/v1/despacho/motorizados')) {
      return ok(MOTORIZADOS_MOCK);
    }
    if (url.includes('/api/v1/despacho/zonas')) {
      return ok(ZONAS_MOCK);
    }
    if (url.includes('/historial')) {
      return ok(HISTORIAL_MOCK);
    }
    if (url.includes('/api/v1/despacho/pedidos')) {
      if (url.includes('estado=incidencia_stock')) {
        return ok([PEDIDO_INCIDENCIA]);
      }
      return ok([PEDIDO_NORMAL, PEDIDO_INCIDENCIA]);
    }
    if (url.includes('/api/v1/zonas')) {
      return ok(ZONAS_MOCK);
    }
    return ok({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockMotorizadoFetch() {
  const pedidoMoto = {
    ...PEDIDO_NORMAL,
    numero: 'BL-20010',
    estado: 'Preparando producto',
    motorizado_id: 7,
  };
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);

    if (url.includes('/historial')) {
      return ok([
        {
          estado_anterior: null,
          estado_nuevo: 'Registrado',
          usuario_id: null,
          usuario_email: null,
          usuario_rol: null,
          timestamp: '2026-12-13T09:00:00',
        },
        {
          estado_anterior: 'Registrado',
          estado_nuevo: 'Preparando producto',
          usuario_id: 7,
          usuario_email: 'motorizado.uno@boticalaluz.pe',
          usuario_rol: 'motorizado',
          timestamp: '2026-12-13T09:10:00',
        },
      ]);
    }
    if (url.includes('/api/v1/despacho/pedidos/pendientes')) {
      return ok([PEDIDO_NORMAL]);
    }
    if (url.includes('/api/v1/despacho/pedidos')) {
      return ok([pedidoMoto]);
    }
    if (url.includes('/api/v1/zonas')) {
      return ok(ZONAS_MOCK);
    }
    return ok({});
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

describe('KAN-25 [UX-T07] Fase 3A — Despacho Logístico HU-08 (CONTRATO-KAN-25.md v1.0)', () => {
  // =========================================================================
  // 1. BACKOFFICE DESPACHO (/backoffice/despacho)
  // =========================================================================
  describe('1. Buzón de despacho (/backoffice/despacho) — BackofficeDespacho.tsx', () => {
    it('#estado contiene exclusivamente Todos + 4 estados obligatorios SIN incidencia_stock', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockBackofficeFetch();

      const BackofficeDespacho = await importPage('BackofficeDespacho');
      const { container } = renderInRouter(<BackofficeDespacho />, '/backoffice/despacho');

      await screen.findAllByText('BL-10045');

      const estadoSelect = container.querySelector('select#estado') as HTMLSelectElement | null;
      expect(estadoSelect, 'Debe existir <select id="estado">').not.toBeNull();

      const optionValues = Array.from(estadoSelect!.options).map((o) => o.value);
      expect(optionValues).toEqual([
        '',
        'Registrado',
        'Preparando producto',
        'En camino',
        'Entregado',
      ]);
      expect(optionValues).not.toContain('incidencia_stock');
    });

    it('pestaña "Excepciones técnicas (Incidencia de stock)" aísla incidencia_stock con contador y sin botones de transición logística', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockBackofficeFetch();

      const BackofficeDespacho = await importPage('BackofficeDespacho');
      renderInRouter(<BackofficeDespacho />, '/backoffice/despacho');

      await screen.findAllByText('BL-10045');

      // En la pestaña principal NO debe aparecer el pedido en incidencia_stock
      expect(screen.queryByText('BL-10099')).toBeNull();

      // Pestaña / botón dedicado con contador (1)
      const excTab = await screen.findByRole('button', {
        name: /Excepciones técnicas \(Incidencia de stock\)/i,
      }).catch(() =>
        screen.findByRole('tab', {
          name: /Excepciones técnicas \(Incidencia de stock\)/i,
        }),
      );
      expect(excTab.textContent).toContain('1');

      fireEvent.click(excTab);

      await waitFor(() => {
        expect(screen.queryByText('BL-10099')).not.toBeNull();
      });
      expect(screen.queryByRole('button', { name: /Ver historial/i })).not.toBeNull();

      // Sin botones de transición logística en la pestaña de excepciones
      expect(screen.queryByRole('button', { name: /^En camino$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Entregado$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Asignar lote/i })).toBeNull();
    });

    it('#motorizado es <select> poblado por GET /api/v1/despacho/motorizados mostrando email', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      const fetchMock = mockBackofficeFetch();

      const BackofficeDespacho = await importPage('BackofficeDespacho');
      const { container } = renderInRouter(<BackofficeDespacho />, '/backoffice/despacho');

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/despacho/motorizados')),
        ).toBe(true);
        const motorizadoSelect = container.querySelector('select#motorizado') as HTMLSelectElement | null;
        expect(motorizadoSelect, '#motorizado debe ser un <select>').not.toBeNull();
        const texts = Array.from(motorizadoSelect!.options).map((o) => o.textContent ?? '');
        expect(texts.some((t) => t.includes('motorizado.uno@boticalaluz.pe'))).toBe(true);
        expect(texts.some((t) => t.includes('motorizado.dos@boticalaluz.pe'))).toBe(true);
      });
    });

    it('historial en BackofficeDespacho muestra stepper de 4 estados y responsable (email o "Sistema")', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockBackofficeFetch();

      const BackofficeDespacho = await importPage('BackofficeDespacho');
      renderInRouter(<BackofficeDespacho />, '/backoffice/despacho');

      await screen.findAllByText('BL-10045');

      const histBtn = screen.getAllByRole('button', { name: /Ver historial/i })[0];
      fireEvent.click(histBtn);

      const histRegion = await screen.findByLabelText('Historial de BL-10045');
      expect((await within(histRegion).findAllByText(/Registrado/i)).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/Preparando producto/i).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/En camino/i).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/Entregado/i).length).toBeGreaterThan(0);

      // Responsables: email y "Sistema" para null
      expect(within(histRegion).getByText(/admin\.despacho@boticalaluz\.pe/i)).not.toBeNull();
      expect(within(histRegion).getByText(/Sistema/i)).not.toBeNull();
    });
  });

  // =========================================================================
  // 2. DESPACHO MOTORIZADO (/despacho)
  // =========================================================================
  describe('2. Hoja de ruta motorizado (/despacho) — Despacho.tsx', () => {
    it('#zona es <select> poblado por GET /api/v1/zonas mostrando "nombre - distrito"', async () => {
      useAuthStore.getState().setSession('tok-moto', {
        id: 7,
        email: 'motorizado.uno@boticalaluz.pe',
        rol: 'motorizado',
      });
      const fetchMock = mockMotorizadoFetch();

      const Despacho = await importPage('Despacho');
      const { container } = renderInRouter(<Despacho />, '/despacho');

      await waitFor(() => {
        expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/zonas'))).toBe(true);
      });

      const zonaSelect = container.querySelector('select#zona') as HTMLSelectElement | null;
      expect(zonaSelect, '#zona debe ser un <select>').not.toBeNull();

      await waitFor(() => {
        const texts = Array.from(zonaSelect!.options).map((o) => o.textContent ?? '');
        expect(texts.some((t) => /Botica Centro\s*-\s*Centro/i.test(t))).toBe(true);
        expect(texts.some((t) => /Botica Miraflores\s*-\s*Miraflores/i.test(t))).toBe(true);
      });
    });

    it('historial en Despacho muestra stepper de 4 estados y responsable (email o "Sistema")', async () => {
      useAuthStore.getState().setSession('tok-moto', {
        id: 7,
        email: 'motorizado.uno@boticalaluz.pe',
        rol: 'motorizado',
      });
      mockMotorizadoFetch();

      const Despacho = await importPage('Despacho');
      renderInRouter(<Despacho />, '/despacho');

      await screen.findAllByText('BL-20010');

      const histButtons = screen.getAllByRole('button', { name: /Ver historial/i });
      fireEvent.click(histButtons[histButtons.length - 1]);

      const histRegion = await screen.findByLabelText('Historial de BL-20010');
      expect((await within(histRegion).findAllByText(/Registrado/i)).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/Preparando producto/i).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/En camino/i).length).toBeGreaterThan(0);
      expect(within(histRegion).getAllByText(/Entregado/i).length).toBeGreaterThan(0);

      expect(within(histRegion).getByText(/motorizado\.uno@boticalaluz\.pe/i)).not.toBeNull();
      expect(within(histRegion).getByText(/Sistema/i)).not.toBeNull();
    });

    it('preserva feature flag VITE_ENABLE_RECLAMOS sobre <InspeccionCampo />', async () => {
      useAuthStore.getState().setSession('tok-moto', {
        id: 7,
        email: 'motorizado.uno@boticalaluz.pe',
        rol: 'motorizado',
      });
      mockMotorizadoFetch();
      const Despacho = await importPage('Despacho');

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      const v1 = renderInRouter(<Despacho />, '/despacho');
      await screen.findAllByText('BL-10045');
      expect(screen.queryByText(/Validación física en campo/i)).toBeNull();
      v1.unmount();

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      renderInRouter(<Despacho />, '/despacho');
      await screen.findAllByText('BL-10045');
      expect(screen.queryByText(/Validación física en campo/i)).not.toBeNull();
    });
  });

  // =========================================================================
  // 3. SERVICIO getMotorizados Y ARQUITECTURA UI ADR-0021
  // =========================================================================
  describe('3. Servicio despacho.ts y arquitectura UI ADR-0021', () => {
    it('services/despacho.ts exporta getMotorizados', async () => {
      const mod = await import(/* @vite-ignore */ '../src/services/' + 'despacho');
      expect(typeof (mod as any).getMotorizados).toBe('function');
    });

    it('elimina const styles inline, usa CSS Modules (*.module.css) y cero import * lucide-react en BackofficeDespacho y Despacho', () => {
      for (const file of ['BackofficeDespacho.tsx', 'Despacho.tsx']) {
        const src = fs.readFileSync(path.join(PAGES_DIR, file), 'utf-8');
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
      }
    });
  });
});
