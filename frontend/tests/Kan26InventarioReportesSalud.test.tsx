import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-26 [UX-T08] Fase 3B (Could):
 * Rediseño Backoffice Inventario (HU-10), Reportería CQRS (HU-11 con barras SVG/CSS puro) y /salud.
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-26.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar el código nuevo del DEV.
 */

const FRONTEND_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.resolve(FRONTEND_ROOT, 'src');

const PRODUCTOS_INVENTARIO = [
  {
    id: 55,
    nombre: 'Amoxicilina 500mg',
    componentes: 'Amoxicilina trihidrato',
    precio_regular: 12.5,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 100,
    stock_reservado: 2,
    precios_bajos: false,
    requiere_receta: true,
    presentacion: 'Caja con 20 cápsulas',
    detalle: 'Antibiótico de amplio espectro.',
    metodos_entrega: ['delivery', 'retiro'],
    imagen_url: 'https://ejemplo.com/amoxicilina.png',
    contraindicaciones: 'Hipersensibilidad a penicilinas.',
    precauciones_advertencias: 'Ajustar en insuficiencia renal.',
    reacciones_adversas: 'Náuseas.',
  },
  {
    id: 58,
    nombre: 'Loratadina 10mg',
    componentes: 'Loratadina',
    precio_regular: 9.0,
    moneda: 'PEN',
    descuento_porcentaje: 0,
    stock_disponible: 3,
    stock_reservado: 0,
    precios_bajos: true,
    requiere_receta: false,
    presentacion: 'Caja con 10 tabletas',
    detalle: 'Antihistamínico.',
    metodos_entrega: ['delivery', 'retiro'],
    imagen_url: null,
    contraindicaciones: 'Hipersensibilidad.',
    precauciones_advertencias: 'Ninguna.',
    reacciones_adversas: 'Somnolencia leve.',
  },
  {
    id: 56,
    nombre: 'Omeprazol 20mg',
    componentes: 'Omeprazol',
    precio_regular: 18.0,
    moneda: 'PEN',
    descuento_porcentaje: 15,
    stock_disponible: 0,
    stock_reservado: 0,
    precios_bajos: false,
    requiere_receta: false,
    presentacion: 'Frasco con 30 cápsulas',
    detalle: 'IBP.',
    metodos_entrega: ['delivery'],
    imagen_url: null,
    contraindicaciones: 'Hipersensibilidad.',
    precauciones_advertencias: 'Consultar médico.',
    reacciones_adversas: 'Cefalea.',
  },
];

const VENTAS_FIXTURE = {
  fecha_inicio: '2026-12-01',
  fecha_fin: '2026-12-14',
  total_ordenes: 12,
  unidades_vendidas: 34,
  monto_total_facturado: 456.7,
  moneda: 'PEN',
};

const BALANCE_FIXTURE = {
  balance: {
    Registrado: 3,
    'Preparando producto': 2,
    'En camino': 4,
    Entregado: 3,
  },
  total_pedidos: 12,
};

const CRITICO_FIXTURE = {
  stock_bajo: [
    { producto_id: 58, nombre: 'Loratadina 10mg', stock_disponible: 3 },
  ],
  quiebres: [
    { producto_id: 56, nombre: 'Omeprazol 20mg', stock_disponible: 0 },
  ],
  mayor_rotacion: [
    { producto_id: 55, nombre: 'Amoxicilina 500mg', unidades_vendidas: 18 },
    { producto_id: 57, nombre: 'Ibuprofeno 400mg', unidades_vendidas: 9 },
  ],
};

function ok(body: unknown, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return Promise.resolve({
    ok: status < 400,
    status,
    json: async () => body,
    text: async () => text,
    headers: { get: () => 'application/json' },
  });
}

async function importPage(fileName: string) {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + fileName);
  return (mod as any).default ?? (mod as any)[fileName] ?? null;
}

async function importHealthStatus() {
  const mod = await import(/* @vite-ignore */ '../src/components/' + 'HealthStatus');
  return (mod as any).default ?? (mod as any).HealthStatus ?? null;
}

function renderRoute(ui: React.ReactElement, initialEntry: string, routePath = '*') {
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

function mockInventarioFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (/\/api\/v1\/backoffice\/productos\/\d+$/.test(url)) {
      return ok(PRODUCTOS_INVENTARIO[0]);
    }
    if (/\/api\/v1\/backoffice\/productos(\?|$)/.test(url)) {
      const q = url.match(/[?&]q=([^&]*)/)?.[1];
      let items = [...PRODUCTOS_INVENTARIO];
      if (q) {
        const term = decodeURIComponent(q).toLowerCase();
        items = items.filter(
          (p) =>
            p.nombre.toLowerCase().includes(term) || p.componentes.toLowerCase().includes(term),
        );
      }
      return ok({ items, total: items.length });
    }
    return ok({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockReportesFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/backoffice/reportes/ventas')) {
      const inicio = url.match(/[?&]fecha_inicio=([^&]*)/)?.[1];
      const fin = url.match(/[?&]fecha_fin=([^&]*)/)?.[1];
      return ok({
        ...VENTAS_FIXTURE,
        fecha_inicio: inicio ? decodeURIComponent(inicio) : VENTAS_FIXTURE.fecha_inicio,
        fecha_fin: fin ? decodeURIComponent(fin) : VENTAS_FIXTURE.fecha_fin,
      });
    }
    if (url.includes('/api/v1/backoffice/reportes/pedidos-balance')) {
      return ok(BALANCE_FIXTURE);
    }
    if (url.includes('/api/v1/backoffice/reportes/inventario-critico')) {
      return ok(CRITICO_FIXTURE);
    }
    return ok({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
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

describe('KAN-26 [UX-T08] Fase 3B — Inventario (HU-10), Reportería CQRS (HU-11) y /salud', () => {
  // =========================================================================
  // 1. BACKOFFICE INVENTARIO (/backoffice/inventario)
  // =========================================================================
  describe('1. Inventario contingencia (/backoffice/inventario) — BackofficeInventario.tsx', () => {
    it('filtro rápido "Solo stock bajo (< 6)" filtra stock_disponible < 6 y restaura al desactivar', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockInventarioFetch();

      const BackofficeInventario = await importPage('BackofficeInventario');
      renderRoute(<BackofficeInventario />, '/backoffice/inventario', '/backoffice/inventario');

      await screen.findByText('Amoxicilina 500mg');
      expect(screen.getByText('Loratadina 10mg')).not.toBeNull();
      expect(screen.getByText('Omeprazol 20mg')).not.toBeNull();

      const lowStockCheckbox = screen.getByLabelText('Solo stock bajo (< 6)') as HTMLInputElement;
      expect(lowStockCheckbox.type).toBe('checkbox');
      expect(lowStockCheckbox.checked).toBe(false);

      // Activar filtro: solo stock < 6 (Loratadina=3 y Omeprazol=0), oculta Amoxicilina=100
      fireEvent.click(lowStockCheckbox);
      expect(lowStockCheckbox.checked).toBe(true);
      expect(screen.queryByText('Amoxicilina 500mg')).toBeNull();
      expect(screen.getByText('Loratadina 10mg')).not.toBeNull();
      expect(screen.getByText('Omeprazol 20mg')).not.toBeNull();

      // Desactivar filtro: restaura todos
      fireEvent.click(lowStockCheckbox);
      expect(lowStockCheckbox.checked).toBe(false);
      expect(screen.getByText('Amoxicilina 500mg')).not.toBeNull();
    });

    it('lee ?q= desde URL al montar y precarga la búsqueda inicial', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      const fetchMock = mockInventarioFetch();

      const BackofficeInventario = await importPage('BackofficeInventario');
      const { container } = renderRoute(
        <BackofficeInventario />,
        '/backoffice/inventario?q=Amoxicilina',
        '/backoffice/inventario',
      );

      await screen.findByText('Amoxicilina 500mg');
      const searchInput = container.querySelector('#buscar-inventario') as HTMLInputElement;
      expect(searchInput.value).toBe('Amoxicilina');
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('q=Amoxicilina')),
      ).toBe(true);
    });
  });

  // =========================================================================
  // 2. PRODUCTO FORM (/backoffice/inventario/nuevo y /:id/editar)
  // =========================================================================
  describe('2. Formulario de producto — ProductoForm.tsx', () => {
    it('vista previa en vivo de imagen_url con referrerPolicy="no-referrer" para https:// y data:image/, bloqueando http:// y javascript:', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockInventarioFetch();

      const ProductoForm = await importPage('ProductoForm');
      const { container } = renderRoute(
        <ProductoForm />,
        '/backoffice/inventario/nuevo',
        '/backoffice/inventario/nuevo',
      );

      const urlInput = container.querySelector('#imagen_url') as HTMLInputElement;
      expect(urlInput).not.toBeNull();

      // URL https:// permitida -> muestra preview con referrerPolicy="no-referrer"
      fireEvent.change(urlInput, { target: { value: 'https://cdn.ejemplo.com/caja.png' } });
      const imgHttps = (await screen.findByAltText(
        'Vista previa de imagen del producto',
      )) as HTMLImageElement;
      expect(imgHttps.getAttribute('src')).toBe('https://cdn.ejemplo.com/caja.png');
      expect(imgHttps.getAttribute('referrerpolicy')).toBe('no-referrer');

      // URL data:image/ permitida
      fireEvent.change(urlInput, {
        target: { value: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' },
      });
      const imgData = screen.getByAltText(
        'Vista previa de imagen del producto',
      ) as HTMLImageElement;
      expect(imgData.getAttribute('referrerpolicy')).toBe('no-referrer');

      // http:// inseguro -> bloqueado (no renderiza preview)
      fireEvent.change(urlInput, { target: { value: 'http://inseguro.test/img.png' } });
      expect(screen.queryByAltText('Vista previa de imagen del producto')).toBeNull();

      // javascript: -> bloqueado
      fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
      expect(screen.queryByAltText('Vista previa de imagen del producto')).toBeNull();
    });

    it('en modo edición NO renderiza campo de ajuste de stock (§3.2 #8 diferido)', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockInventarioFetch();

      const ProductoForm = await importPage('ProductoForm');
      const { container } = renderRoute(
        <ProductoForm />,
        '/backoffice/inventario/55/editar',
        '/backoffice/inventario/:id/editar',
      );

      await waitFor(() => {
        expect((container.querySelector('#nombre') as HTMLInputElement)?.value).toBe(
          'Amoxicilina 500mg',
        );
      });

      expect(screen.getByRole('button', { name: /Guardar cambios/i })).not.toBeNull();
      expect(container.querySelector('#stock_disponible')).toBeNull();
      expect(container.querySelector('input[name="stock_disponible"]')).toBeNull();
    });
  });

  // =========================================================================
  // 3. BACKOFFICE REPORTES (/backoffice/reportes)
  // =========================================================================
  describe('3. Reportería CQRS (/backoffice/reportes) — BackofficeReportes.tsx', () => {
    it('atajos "Hoy", "Últimos 7 días" y "Mes actual" actualizan fechas y consultan GET ventas; incluye etiqueta Solo lectura CQRS', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      const fetchMock = mockReportesFetch();

      const BackofficeReportes = await importPage('BackofficeReportes');
      const { container } = renderRoute(
        <BackofficeReportes />,
        '/backoffice/reportes',
        '/backoffice/reportes',
      );

      const hoyBtn = (await screen.findByRole('button', { name: 'Hoy' })) as HTMLButtonElement;
      const last7Btn = screen.getByRole('button', { name: 'Últimos 7 días' }) as HTMLButtonElement;
      const monthBtn = screen.getByRole('button', { name: 'Mes actual' }) as HTMLButtonElement;
      expect(hoyBtn.type).toBe('button');
      expect(last7Btn.type).toBe('button');
      expect(monthBtn.type).toBe('button');
      expect(screen.getByText(/Solo lectura\s*·\s*CQRS/i)).not.toBeNull();

      const inicioInput = container.querySelector('#fecha_inicio') as HTMLInputElement;
      const finInput = container.querySelector('#fecha_fin') as HTMLInputElement;

      // Atajo "Hoy"
      fireEvent.click(hoyBtn);
      await waitFor(() => {
        expect(inicioInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(inicioInput.value).toBe(finInput.value);
        expect(
          fetchMock.mock.calls.some(
            ([u]) =>
              String(u).includes('/api/v1/backoffice/reportes/ventas') &&
              String(u).includes(`fecha_inicio=${inicioInput.value}`) &&
              String(u).includes(`fecha_fin=${finInput.value}`),
          ),
        ).toBe(true);
      });

      // Atajo "Últimos 7 días"
      fireEvent.click(last7Btn);
      await waitFor(() => {
        expect(inicioInput.value < finInput.value).toBe(true);
      });

      // Atajo "Mes actual"
      fireEvent.click(monthBtn);
      await waitFor(() => {
        expect(inicioInput.value.endsWith('-01')).toBe(true);
      });
    });

    it('renderiza barras proporcionales SVG/CSS puro (aria-hidden="true") en Balance de pedidos y Mayor rotación junto a tablas semánticas', async () => {
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      mockReportesFetch();

      const BackofficeReportes = await importPage('BackofficeReportes');
      const { container } = renderRoute(
        <BackofficeReportes />,
        '/backoffice/reportes',
        '/backoffice/reportes',
      );

      await screen.findByText('Amoxicilina 500mg');

      // Tablas semánticas preservadas
      expect(container.querySelectorAll('table').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('columnheader', { name: 'Unidades vendidas' })).not.toBeNull();

      // Barras proporcionales decorativas (SVG o div/span no-lucide con aria-hidden="true")
      const decorativeBars = Array.from(container.querySelectorAll('[aria-hidden="true"]')).filter(
        (el) => !el.classList.contains('lucide'),
      );
      expect(
        decorativeBars.length,
        'Deben existir barras proporcionales SVG/CSS puro con aria-hidden="true"',
      ).toBeGreaterThanOrEqual(2);
    });

    it('enlace rápido /backoffice/inventario?q=... visible SOLO para rol admin y OCULTO para rol supervisor', async () => {
      mockReportesFetch();
      const BackofficeReportes = await importPage('BackofficeReportes');

      // Rol admin -> SÍ muestra enlaces hacia /backoffice/inventario?q=...
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });
      const adminView = renderRoute(
        <BackofficeReportes />,
        '/backoffice/reportes',
        '/backoffice/reportes',
      );
      await screen.findByText('Loratadina 10mg');

      const adminInvLinks = Array.from(
        adminView.container.querySelectorAll('a[href*="/backoffice/inventario?q="]'),
      );
      expect(adminInvLinks.length).toBeGreaterThanOrEqual(2);
      expect(
        adminInvLinks.some((a) =>
          a.getAttribute('href')?.includes(encodeURIComponent('Loratadina 10mg')),
        ),
      ).toBe(true);
      expect(
        adminInvLinks.some((a) =>
          a.getAttribute('href')?.includes(encodeURIComponent('Omeprazol 20mg')),
        ),
      ).toBe(true);
      adminView.unmount();

      // Rol supervisor -> NO muestra ningún enlace a /backoffice/inventario
      useAuthStore.getState().setSession('tok-sup', {
        id: 2,
        email: 'supervisor@boticalaluz.pe',
        rol: 'supervisor',
      });
      const supView = renderRoute(
        <BackofficeReportes />,
        '/backoffice/reportes',
        '/backoffice/reportes',
      );
      await screen.findByText('Loratadina 10mg');

      const supInvLinks = supView.container.querySelectorAll('a[href*="/backoffice/inventario"]');
      expect(supInvLinks).toHaveLength(0);
    });

    it('frontend/package.json no incorpora librerías BI (recharts, chart.js, d3, apexcharts)', () => {
      const pkg = JSON.parse(
        fs.readFileSync(path.resolve(FRONTEND_ROOT, 'package.json'), 'utf-8'),
      );
      const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      for (const biLib of ['recharts', 'chart.js', 'react-chartjs-2', 'd3', 'apexcharts', 'echarts']) {
        expect(allDeps[biLib], `Librería BI prohibida encontrada: ${biLib}`).toBeUndefined();
      }
    });
  });

  // =========================================================================
  // 4. HEALTH STATUS (/salud)
  // =========================================================================
  describe('4. Estado del sistema (/salud) — HealthStatus.tsx', () => {
    it('conserva todos los data-testid obligatorios y renderiza sin estilos inline', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ status: 'ok', mysql: 'connected', rabbitmq: 'connected' }),
        }),
      );

      const HealthStatus = await importHealthStatus();
      const { container } = renderRoute(<HealthStatus />, '/salud', '/salud');

      await screen.findByTestId('health-data');
      expect(screen.getByTestId('health-status-container')).not.toBeNull();
      expect(screen.getByTestId('global-status').textContent).toContain('Operativo');
      expect(screen.getByTestId('mysql-status').textContent).toContain('Disponible');
      expect(screen.getByTestId('rabbitmq-status').textContent).toContain('Disponible');
      expect(screen.getByTestId('health-refresh').textContent).toContain('Actualizar Estado');

      // Sin estilos inline en HealthStatus
      expect(container.querySelectorAll('[style]').length).toBe(0);
    });
  });

  // =========================================================================
  // 5. ARQUITECTURA UI ADR-0021 EN LOS 4 ARCHIVOS
  // =========================================================================
  describe('5. Arquitectura UI ADR-0021 en BackofficeInventario, ProductoForm, BackofficeReportes y HealthStatus', () => {
    const files = [
      path.join(SRC_ROOT, 'pages/BackofficeInventario.tsx'),
      path.join(SRC_ROOT, 'pages/ProductoForm.tsx'),
      path.join(SRC_ROOT, 'pages/BackofficeReportes.tsx'),
      path.join(SRC_ROOT, 'components/HealthStatus.tsx'),
    ];

    it('elimina const styles inline, usa CSS Modules (*.module.css) y cero import * lucide-react', () => {
      for (const file of files) {
        const src = fs.readFileSync(file, 'utf-8');
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
      }
    });
  });
});
