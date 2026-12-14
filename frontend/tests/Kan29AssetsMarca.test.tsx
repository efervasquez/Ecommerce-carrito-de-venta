import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-29 [SV2-B1] Bloque 1 (Épica KAN-28):
 * Assets reales de marca y catálogo (8 PNGs productos + hero-botica.png,
 * infra/catalogo-seed.json + infra/update-seed-imagenes.sql, BrandLogo SVG,
 * integración en los 3 layouts y favicon.svg + index.html).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-29.md (v1.0, Aprobado 2026-12-14)
 * Escritas estrictamente contra el contrato sin inspeccionar el código nuevo del DEV.
 */

const FRONTEND_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..');
const PUBLIC_DIR = path.join(FRONTEND_ROOT, 'public');
const SRC_ROOT = path.join(FRONTEND_ROOT, 'src');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const EXPECTED_PRODUCT_MAP: Array<{ id: number; slug: string; url: string }> = [
  { id: 1, slug: 'ibuprofeno-400mg', url: '/images/productos/ibuprofeno-400mg.png' },
  { id: 2, slug: 'paracetamol-500mg', url: '/images/productos/paracetamol-500mg.png' },
  { id: 3, slug: 'amoxicilina-500mg', url: '/images/productos/amoxicilina-500mg.png' },
  { id: 4, slug: 'loratadina-10mg', url: '/images/productos/loratadina-10mg.png' },
  { id: 5, slug: 'omeprazol-20mg', url: '/images/productos/omeprazol-20mg.png' },
  { id: 6, slug: 'vitamina-c-500mg', url: '/images/productos/vitamina-c-500mg.png' },
  { id: 7, slug: 'salbutamol-inhalador', url: '/images/productos/salbutamol-inhalador.png' },
  { id: 8, slug: 'clotrimazol-crema', url: '/images/productos/clotrimazol-crema.png' },
];

const REQUIRED_SEED_FIELDS = [
  'id',
  'nombre',
  'componentes',
  'precio_regular',
  'moneda',
  'descuento_porcentaje',
  'stock_disponible',
  'precios_bajos',
  'requiere_receta',
  'detalle',
  'presentacion',
  'metodos_entrega',
  'contraindicaciones',
  'precauciones_advertencias',
  'reacciones_adversas',
  'imagen_url',
] as const;

function assertValidPngFile(filePath: string) {
  expect(fs.existsSync(filePath), `Archivo PNG faltante: ${filePath}`).toBe(true);
  const buf = fs.readFileSync(filePath);
  expect(buf.length, `Archivo PNG debe ser > 1 KB: ${filePath}`).toBeGreaterThan(1024);
  expect(
    buf.subarray(0, 8).equals(PNG_SIGNATURE),
    `Cabecera mágica PNG inválida en ${filePath}`,
  ).toBe(true);
}

async function importBrandLogo() {
  const uiMod = await import(/* @vite-ignore */ '../src/components/ui/' + 'index');
  return (uiMod as any).BrandLogo as React.ComponentType<any> | undefined;
}

function buildAppFetchMock() {
  return vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/carrito')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items_oferta: [],
          items_regulares: [],
          subtotal: 0,
          ahorro_total: 0,
          total: 0,
          reserva_expira_en: null,
        }),
      };
    }
    if (url.includes('/api/v1/catalogo')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [], next_cursor: null, has_next: false }),
      };
    }
    if (url.includes('/api/v1/backoffice/reportes/ventas')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fecha_inicio: '2026-12-01',
          fecha_fin: '2026-12-14',
          moneda: 'PEN',
          total_ordenes: 0,
          unidades_vendidas: 0,
          monto_total_facturado: 0,
        }),
      };
    }
    if (url.includes('/api/v1/backoffice/reportes/pedidos-balance')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total_pedidos: 0,
          balance: { Registrado: 0, 'Preparando producto': 0, 'En camino': 0, Entregado: 0 },
        }),
      };
    }
    if (url.includes('/api/v1/backoffice/reportes/inventario-critico')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ stock_bajo: [], quiebres: [], mayor_rotacion: [] }),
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

function assertHasOwnBrandSvg(root: ParentNode) {
  const svgs = Array.from(root.querySelectorAll('svg'));
  expect(svgs.length, 'Debe renderizar el <svg> propio de BrandLogo').toBeGreaterThan(0);
  const hasOwnSvg = svgs.some(
    (svg) => !svg.classList.contains('lucide-plus') && !svg.classList.contains('lucide'),
  );
  expect(
    hasOwnSvg,
    'La marca debe usar el <svg> propio de BrandLogo y no el ícono genérico Plus de lucide-react',
  ).toBe(true);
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

describe('KAN-29 [SV2-B1] Bloque 1 — Assets reales de marca y catálogo (CONTRATO-KAN-29.md v1.0)', () => {
  // =========================================================================
  // 1. ASSETS PNG REALES (8 PRODUCTOS + HERO)
  // =========================================================================
  describe('1. Assets PNG en frontend/public/images/ (DP-1 Opción A)', () => {
    it('existen los 8 PNG válidos (> 1 KB y cabecera mágica PNG) en frontend/public/images/productos/', () => {
      for (const { slug } of EXPECTED_PRODUCT_MAP) {
        const filePath = path.join(PUBLIC_DIR, 'images', 'productos', `${slug}.png`);
        assertValidPngFile(filePath);
      }
    });

    it('existe frontend/public/images/hero-botica.png válido (> 1 KB y cabecera mágica PNG)', () => {
      const heroPath = path.join(PUBLIC_DIR, 'images', 'hero-botica.png');
      assertValidPngFile(heroPath);
    });
  });

  // =========================================================================
  // 2. SEED JSON Y SCRIPT SQL IDEMPOTENTE (DP-3 Opción A)
  // =========================================================================
  describe('2. infra/catalogo-seed.json e infra/update-seed-imagenes.sql', () => {
    it('infra/catalogo-seed.json conserva los 8 productos intactos con imagen_url local sin placehold.co ni http(s)://', () => {
      const seedPath = path.join(REPO_ROOT, 'infra', 'catalogo-seed.json');
      expect(fs.existsSync(seedPath)).toBe(true);

      const raw = fs.readFileSync(seedPath, 'utf-8');
      expect(raw).not.toMatch(/placehold\.co/i);

      const products = JSON.parse(raw) as Array<Record<string, any>>;
      expect(Array.isArray(products)).toBe(true);
      expect(products).toHaveLength(8);

      const byId = new Map<number, Record<string, any>>(products.map((p) => [p.id, p]));

      for (const expected of EXPECTED_PRODUCT_MAP) {
        const prod = byId.get(expected.id);
        expect(prod, `Falta producto ID ${expected.id} en infra/catalogo-seed.json`).toBeDefined();

        for (const field of REQUIRED_SEED_FIELDS) {
          expect(
            field in prod!,
            `Falta campo obligatorio "${field}" en producto ID ${expected.id}`,
          ).toBe(true);
        }

        const imgUrl = String(prod!.imagen_url ?? '');
        expect(imgUrl).toBe(expected.url);
        expect(imgUrl).not.toMatch(/^https?:\/\//i);
        expect(imgUrl).not.toMatch(/placehold\.co/i);

        const assetPath = path.join(PUBLIC_DIR, imgUrl.replace(/^\//, ''));
        expect(
          fs.existsSync(assetPath),
          `Asset referenciado por seed no existe en disco: ${assetPath}`,
        ).toBe(true);
      }
    });

    it('infra/update-seed-imagenes.sql existe con sentencias UPDATE idempotentes para los 8 IDs', () => {
      const sqlPath = path.join(REPO_ROOT, 'infra', 'update-seed-imagenes.sql');
      expect(fs.existsSync(sqlPath), 'Falta infra/update-seed-imagenes.sql (DP-3)').toBe(true);

      const sql = fs.readFileSync(sqlPath, 'utf-8');
      expect(sql).toMatch(/\bUPDATE\s+productos\b/i);
      expect(sql).toMatch(/\bSET\s+imagen_url\b/i);
      expect(sql).toMatch(/placehold\.co/i);
      expect(sql).not.toMatch(/\b(DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM)\b/i);

      for (const expected of EXPECTED_PRODUCT_MAP) {
        expect(
          sql,
          `update-seed-imagenes.sql debe incluir ruta exacta ${expected.url}`,
        ).toContain(expected.url);
        expect(
          sql,
          `update-seed-imagenes.sql debe referenciar el ID ${expected.id}`,
        ).toMatch(
          new RegExp(`(\\bid\\s*=\\s*${expected.id}\\b|\\bWHEN\\s+${expected.id}\\s+THEN\\b)`, 'i'),
        );
      }
    });
  });

  // =========================================================================
  // 3. COMPONENTE BrandLogo (DP-2)
  // =========================================================================
  describe('3. Componente BrandLogo (frontend/src/components/ui)', () => {
    it('se exporta desde frontend/src/components/ui y por defecto (showWordmark=true) renderiza SVG propio aria-hidden="true" + "Botica la Luz"', async () => {
      const BrandLogo = await importBrandLogo();
      expect(BrandLogo, 'BrandLogo debe exportarse desde frontend/src/components/ui/index.ts').toBeDefined();

      const { container } = render(<BrandLogo />);

      expect(screen.getByText('Botica la Luz')).not.toBeNull();
      assertHasOwnBrandSvg(container);

      const svg = container.querySelector('svg')!;
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelectorAll('[style]')).toHaveLength(0);
    });

    it('con showWordmark={false} renderiza <svg role="img" aria-label="Botica la Luz"> sin texto duplicado', async () => {
      const BrandLogo = await importBrandLogo();
      expect(BrandLogo).toBeDefined();

      const { container } = render(<BrandLogo showWordmark={false} />);

      const imgSvg = screen.getByRole('img', { name: 'Botica la Luz' });
      expect(imgSvg.tagName.toLowerCase()).toBe('svg');
      expect(imgSvg.getAttribute('aria-hidden')).not.toBe('true');
      expect(screen.queryByText('Botica la Luz')).toBeNull();
      expect(container.querySelectorAll('[style]')).toHaveLength(0);
    });

    it('soporta subtitle, variant="inverse", size="sm"|"lg" y className con CSS Modules sin estilos inline', async () => {
      const BrandLogo = await importBrandLogo();
      expect(BrandLogo).toBeDefined();

      const { container, rerender } = render(
        <BrandLogo size="sm" variant="inverse" subtitle="Backoffice" className="custom-brand" />,
      );
      expect(screen.getByText('Botica la Luz')).not.toBeNull();
      expect(screen.getByText('Backoffice')).not.toBeNull();
      expect(container.firstElementChild?.className).toContain('custom-brand');
      expect(container.querySelectorAll('[style]')).toHaveLength(0);

      rerender(<BrandLogo size="lg" variant="default" />);
      expect(screen.getByText('Botica la Luz')).not.toBeNull();
      expect(container.querySelectorAll('[style]')).toHaveLength(0);

      const logoPath = path.join(SRC_ROOT, 'components', 'ui', 'BrandLogo.tsx');
      expect(fs.existsSync(logoPath)).toBe(true);
      const logoSrc = fs.readFileSync(logoPath, 'utf-8');
      expect(logoSrc).toMatch(/BrandLogo\.module\.css/);
      expect(logoSrc).not.toMatch(/\bconst\s+styles\b/);
    });
  });

  // =========================================================================
  // 4. INTEGRACIÓN EN LOS 3 LAYOUTS
  // =========================================================================
  describe('4. Integración de BrandLogo en StorefrontLayout, BackofficeLayout y AuthIsolatedLayout', () => {
    it('StorefrontLayout (standard, drawer móvil y focused /checkout) usa BrandLogo preservando accesibilidad', async () => {
      vi.stubGlobal('fetch', buildAppFetchMock());

      // Modo standard (/catalogo) + drawer móvil
      const view1 = renderAppAt('/catalogo');
      const brandLinks = screen.getAllByRole('link', { name: /botica la luz/i });
      expect(brandLinks[0].getAttribute('href')).toBe('/');
      assertHasOwnBrandSvg(brandLinks[0]);

      const menuBtn = view1.container.querySelector('header button[aria-expanded]') as HTMLButtonElement | null;
      expect(menuBtn).not.toBeNull();
      fireEvent.click(menuBtn!);
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('true');
      // Al abrir el drawer, existen al menos 2 marcas (header + drawer) sin lucide-plus
      const headerAndDrawerBrands = screen.getAllByText('Botica la Luz');
      expect(headerAndDrawerBrands.length).toBeGreaterThanOrEqual(2);
      view1.unmount();

      // Modo focused (/checkout)
      const view2 = renderAppAt('/checkout');
      const focusedHeader = view2.container.querySelector('header');
      expect(focusedHeader).not.toBeNull();
      assertHasOwnBrandSvg(focusedHeader!);
      expect(screen.getByRole('link', { name: 'Volver al carrito' }).getAttribute('href')).toBe('/carrito');
      view2.unmount();
    });

    it('BackofficeLayout usa BrandLogo preservando texto "Backoffice" y RBAC estricto', async () => {
      vi.stubGlobal('fetch', buildAppFetchMock());
      useAuthStore.getState().setSession('tok-admin-kan29', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });

      const { container } = renderAppAt('/backoffice/reportes');

      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Reportes' }).length).toBeGreaterThan(0);
      });

      expect(screen.getAllByText('Botica la Luz').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Backoffice/i).length).toBeGreaterThan(0);
      assertHasOwnBrandSvg(container.querySelector('aside') ?? container);
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
    });

    it('AuthIsolatedLayout (/restablecer) usa BrandLogo preservando aislamiento estricto sin <nav> ni enlaces a tienda', () => {
      vi.stubGlobal('fetch', buildAppFetchMock());

      const { container } = renderAppAt('/restablecer?token=TOK-KAN29');

      const header = container.querySelector('header');
      expect(header).not.toBeNull();
      expect(header?.textContent).toContain('Botica la Luz');
      assertHasOwnBrandSvg(header!);

      expect(container.querySelector('nav')).toBeNull();
      const forbidden = new Set(['/', '/catalogo', '/carrito', '/receta', '/registro', '/login']);
      for (const link of Array.from(container.querySelectorAll('a[href]'))) {
        expect(forbidden.has(link.getAttribute('href') ?? '')).toBe(false);
      }
    });
  });

  // =========================================================================
  // 5. FAVICON.SVG E INDEX.HTML (DP-4)
  // =========================================================================
  describe('5. frontend/public/favicon.svg y frontend/index.html (DP-4)', () => {
    it('frontend/public/favicon.svg es SVG válido con color clínico #0F766E y sin #2563eb', () => {
      const faviconPath = path.join(PUBLIC_DIR, 'favicon.svg');
      expect(fs.existsSync(faviconPath), 'Falta frontend/public/favicon.svg').toBe(true);

      const raw = fs.readFileSync(faviconPath, 'utf-8');
      const noComments = raw.replace(/<!--[\s\S]*?-->/g, '');
      expect(noComments).toMatch(/<svg\b[^>]*>/i);
      expect(noComments).toMatch(/<\/svg>/i);
      expect(noComments.toLowerCase()).toContain('#0f766e');
      expect(noComments.toLowerCase()).not.toContain('#2563eb');
    });

    it('frontend/index.html enlaza /favicon.svg con type="image/svg+xml" y conserva Stripe como único script externo', () => {
      const indexPath = path.join(FRONTEND_ROOT, 'index.html');
      const html = fs.readFileSync(indexPath, 'utf-8');

      const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
      expect(headMatch, 'frontend/index.html debe contener <head>').not.toBeNull();
      const head = headMatch![1];

      const linkTags = Array.from(head.matchAll(/<link\b[^>]*>/gi)).map((m) => m[0]);
      const hasFaviconLink = linkTags.some(
        (tag) =>
          /\brel\s*=\s*["']icon["']/i.test(tag) &&
          /\btype\s*=\s*["']image\/svg\+xml["']/i.test(tag) &&
          /\bhref\s*=\s*["']\/favicon\.svg["']/i.test(tag),
      );
      expect(
        hasFaviconLink,
        'frontend/index.html debe incluir <link rel="icon" type="image/svg+xml" href="/favicon.svg" /> en <head>',
      ).toBe(true);

      const externalScripts = Array.from(
        html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi),
      )
        .map((m) => m[1])
        .filter((src) => /^(https?:)?\/\//i.test(src));
      expect(externalScripts).toEqual(['https://js.stripe.com/v3/']);
    });
  });
});
