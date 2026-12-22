import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — Fase 0 (Paso 2 de 2, en paralelo con DEV)
 * Contrato: contratos/CONTRATO-KAN-19.md (v1.0, Aprobado 2026-12-13)
 * Fuentes de verdad:
 *   - contratos/CONTRATO-KAN-19.md (v1.0)
 *   - docs/ux/DESIGN-SYSTEM.md (v1.0)
 *   - docs/ux/ARQUITECTURA-NAVEGACION.md (v1.0)
 *   - adrs/0021-arquitectura-ui-design-system.md (Aceptado)
 *
 * Escritas estrictamente contra la interfaz observable del contrato, sin
 * inspeccionar la implementación en curso del DEV.
 */

const FRONTEND_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.resolve(FRONTEND_ROOT, 'src');

function walkFiles(dir: string, exts?: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (!exts || exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function readCssTokenValue(css: string, tokenName: string): string | null {
  const escaped = tokenName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`, 'i'));
  return match ? match[1].trim() : null;
}

async function importUiBarrel(): Promise<Record<string, any>> {
  const target = '../src/components/ui/' + 'index';
  return await import(/* @vite-ignore */ target);
}

async function importFeaturesConfig(): Promise<Record<string, any>> {
  const target = '../src/config/' + 'features';
  return await import(/* @vite-ignore */ target);
}

function buildDefaultFetchMock(overrides?: {
  carritoFails?: boolean;
  carritoItems?: number;
  authMeHandler?: (url: string, init?: RequestInit) => Promise<any>;
}) {
  const count = overrides?.carritoItems ?? 2;
  return vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);

    if (u.includes('/api/v1/auth/me')) {
      if (overrides?.authMeHandler) {
        return overrides.authMeHandler(u, init);
      }
      return {
        ok: false,
        status: 401,
        json: async () => ({ detail: 'No autenticado' }),
      };
    }

    if (u.includes('/api/v1/carrito')) {
      if (overrides?.carritoFails) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ detail: 'Error interno' }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items_oferta:
            count >= 1
              ? [
                  {
                    producto_id: 1,
                    nombre: 'Ibuprofeno 400mg',
                    cantidad: 1,
                    precio_regular: 12,
                    descuento_porcentaje: 20,
                    precio_final: 9.6,
                    subtotal: 9.6,
                    ahorro: 2.4,
                  },
                ]
              : [],
          items_regulares:
            count >= 2
              ? [
                  {
                    producto_id: 2,
                    nombre: 'Paracetamol 500mg',
                    cantidad: count - 1,
                    precio_regular: 8,
                    descuento_porcentaje: 0,
                    precio_final: 8,
                    subtotal: 8 * (count - 1),
                    ahorro: 0,
                  },
                ]
              : [],
          subtotal: 20,
          ahorro_total: 2.4,
          total: 17.6,
          reserva_expira_en: '2026-12-14T12:00:00Z',
        }),
      };
    }

    if (u.includes('/api/v1/health')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'ok', mysql: 'connected', rabbitmq: 'connected' }),
      };
    }

    if (u.includes('/api/v1/productos')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [], next_cursor: null, has_next: false }),
      };
    }

    if (u.includes('/api/v1/reportes/ventas')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fecha_inicio: '2026-12-01',
          fecha_fin: '2026-12-13',
          moneda: 'PEN',
          total_ordenes: 5,
          monto_total_facturado: 245.5,
        }),
      };
    }

    if (u.includes('/api/v1/reportes/pedidos/balance')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total_pedidos: 4,
          por_estado: {
            Registrado: 1,
            'Preparando producto': 1,
            'En camino': 1,
            Entregado: 1,
          },
        }),
      };
    }

    if (u.includes('/api/v1/reportes/inventario-critico')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stock_bajo: [],
          quiebres: [],
          mayor_rotacion: [],
        }),
      };
    }

    if (u.includes('/api/v1/despacho/pendientes') || u.includes('/api/v1/despacho/mis-pedidos')) {
      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    }

    if (u.includes('/api/v1/despacho/buzon')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ zonas: [], motorizados: [] }),
      };
    }

    if (u.includes('/api/v1/inventario')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [] }),
      };
    }

    if (u.includes('/api/v1/reclamos')) {
      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({}),
    };
  });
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
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  useAuthStore.getState().clearSession();
  window.history.pushState({}, '', '/');
});

describe('KAN-19 Fase 0 — Fundación Design System y App Shells (CONTRATO-KAN-19.md v1.0)', () => {
  // =========================================================================
  // 1. TOKENS CSS WCAG 2.1 AA, GLOBAL.CSS Y MAIN.TSX
  // =========================================================================
  describe('1. Tokens CSS WCAG 2.1 AA, global.css y main.tsx', () => {
    const tokensPath = path.resolve(SRC_ROOT, 'styles/tokens.css');
    const globalPath = path.resolve(SRC_ROOT, 'styles/global.css');
    const mainPath = path.resolve(SRC_ROOT, 'main.tsx');

    it('frontend/src/styles/tokens.css existe y define en :root los tokens de marca, superficies y texto neutro WCAG AA', () => {
      expect(fs.existsSync(tokensPath), 'Falta frontend/src/styles/tokens.css').toBe(true);
      const css = fs.readFileSync(tokensPath, 'utf-8');

      expect(css).toMatch(/:root\s*\{/);

      const expectedHexTokens: Record<string, string> = {
        '--color-brand-primary': '#0F766E',
        '--color-brand-primary-hover': '#115E59',
        '--color-brand-primary-subtle': '#F0FDFA',
        '--color-brand-accent': '#0284C7',
        '--color-brand-accent-text': '#0369A1',
        '--color-bg-canvas': '#F8FAFC',
        '--color-bg-surface': '#FFFFFF',
        '--color-bg-subtle': '#F1F5F9',
        '--color-border-default': '#E2E8F0',
        '--color-border-strong': '#94A3B8',
        '--color-text-primary': '#0F172A',
        '--color-text-secondary': '#334155',
        '--color-text-muted': '#475569',
        '--color-text-inverse': '#FFFFFF',
      };

      for (const [token, hex] of Object.entries(expectedHexTokens)) {
        const actual = readCssTokenValue(css, token);
        expect(actual?.toUpperCase(), `Token ${token} debe ser ${hex}`).toBe(hex);
      }
    });

    it('tokens.css define tokens semánticos de negocio/estados/feedback, tipografía, espaciado, radios y sombras', () => {
      expect(fs.existsSync(tokensPath), 'Falta frontend/src/styles/tokens.css').toBe(true);
      const css = fs.readFileSync(tokensPath, 'utf-8');
      const cssUpper = css.toUpperCase();

      // Semánticos de negocio (§2.3), 4 estados + reclamos (§2.4) y feedback (§2.5)
      const requiredSemanticHexes = [
        '#FEF3C7', '#F59E0B', '#92400E', // Oferta / Preparando / Advertencia
        '#DCFCE7', '#22C55E', '#166534', // Precios bajos / Entregado
        '#FEE2E2', '#EF4444', '#991B1B', // Stock bajo / Escalado / Error
        '#F3E8FF', '#9333EA', '#6B21A8', // Necesita receta
        '#E0F2FE', '#38BDF8', '#075985', // Venta libre / Registrado
        '#FFFBEB', '#D97706',            // Reserva / Preparando
        '#EDE9FE', '#7C3AED', '#5B21B6', // En camino
        '#16A34A', '#DC2626',            // Entregado border / Escalado border
        '#ECFDF5', '#10B981', '#065F46', // Feedback éxito
        '#FEF2F2',                       // Feedback error bg
        '#EFF6FF', '#3B82F6', '#1E40AF', // Feedback info
      ];
      for (const hex of requiredSemanticHexes) {
        expect(cssUpper, `Falta color semántico WCAG AA ${hex} en tokens.css`).toContain(hex);
      }

      // Tipografía (§3)
      const fontSans = readCssTokenValue(css, '--font-sans');
      const fontMono = readCssTokenValue(css, '--font-mono');
      expect(fontSans, 'Falta --font-sans').not.toBeNull();
      expect(fontSans).toMatch(/Inter/i);
      expect(fontMono, 'Falta --font-mono').not.toBeNull();
      expect(fontMono).toMatch(/JetBrains Mono/i);

      for (const textToken of [
        '--text-h1',
        '--text-h2',
        '--text-h3',
        '--text-body',
        '--text-body-sm',
        '--text-caption',
        '--text-price-lg',
        '--text-kpi',
      ]) {
        expect(readCssTokenValue(css, textToken), `Falta token tipográfico ${textToken}`).not.toBeNull();
      }

      // Espaciado, radios y sombras (§4)
      const expectedDimensions: Record<string, RegExp> = {
        '--space-1': /^(4px|0\.25rem)$/i,
        '--space-2': /^(8px|0\.5rem)$/i,
        '--space-3': /^(12px|0\.75rem)$/i,
        '--space-4': /^(16px|1rem)$/i,
        '--space-5': /^(20px|1\.25rem)$/i,
        '--space-6': /^(24px|1\.5rem)$/i,
        '--space-8': /^(32px|2rem)$/i,
        '--space-12': /^(48px|3rem)$/i,
        '--radius-sm': /^6px$/i,
        '--radius-md': /^10px$/i,
        '--radius-lg': /^14px$/i,
        '--radius-pill': /^9999px$/i,
      };
      for (const [token, pattern] of Object.entries(expectedDimensions)) {
        const actual = readCssTokenValue(css, token);
        expect(actual, `Falta token ${token}`).not.toBeNull();
        expect(actual).toMatch(pattern);
      }

      for (const shadow of ['--shadow-xs', '--shadow-sm', '--shadow-md']) {
        expect(readCssTokenValue(css, shadow), `Falta token de sombra ${shadow}`).not.toBeNull();
      }
    });

    it('frontend/src/styles/global.css existe y define :focus-visible, .sr-only, prefers-reduced-motion y .tabular-nums', () => {
      expect(fs.existsSync(globalPath), 'Falta frontend/src/styles/global.css').toBe(true);
      const css = fs.readFileSync(globalPath, 'utf-8');

      expect(css).toMatch(/:focus-visible/);
      expect(css).toMatch(/2px\s+solid\s+(?:var\(--color-brand-accent\)|#0284c7)/i);
      expect(css).toMatch(/outline-offset\s*:\s*2px/i);
      expect(css).toMatch(/\.sr-only\b/);
      expect(css).toMatch(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i);
      expect(css).toMatch(/\.tabular-nums\b/);
      expect(css).toMatch(/font-variant-numeric\s*:\s*tabular-nums/i);
    });

    it('frontend/src/main.tsx importa una única vez fuentes @fontsource latin, tokens.css y global.css', () => {
      const mainSrc = fs.readFileSync(mainPath, 'utf-8');

      expect(mainSrc).toMatch(/import\s+['"]@fontsource-variable\/inter(?:\/[^'"]*)?['"]/);
      expect(mainSrc).toMatch(/import\s+['"]@fontsource\/jetbrains-mono\/[^'"]*500\.css['"]/);
      expect(mainSrc).toMatch(/import\s+['"]@fontsource\/jetbrains-mono\/[^'"]*600\.css['"]/);

      const tokensImports = mainSrc.match(/import\s+['"]\.\/styles\/tokens\.css['"]/g) ?? [];
      const globalImports = mainSrc.match(/import\s+['"]\.\/styles\/global\.css['"]/g) ?? [];
      expect(tokensImports).toHaveLength(1);
      expect(globalImports).toHaveLength(1);
    });
  });

  // =========================================================================
  // 2. DEPENDENCIAS SELF-HOSTED, CERO CDN, CERO IMPORT *, CERO PLACEHOLD.CO
  // =========================================================================
  describe('2. Paquetes npm, cero CDN, cero import * de lucide-react y cero placehold.co', () => {
    it('frontend/package.json declara lucide-react, @fontsource-variable/inter y @fontsource/jetbrains-mono sin dependencias prohibidas', () => {
      const pkg = JSON.parse(
        fs.readFileSync(path.resolve(FRONTEND_ROOT, 'package.json'), 'utf-8'),
      );
      const deps = pkg.dependencies ?? {};
      const allDeps = { ...deps, ...(pkg.devDependencies ?? {}) };

      expect(deps['lucide-react'], 'Falta lucide-react en dependencies').toBeTruthy();
      expect(
        deps['@fontsource-variable/inter'],
        'Falta @fontsource-variable/inter en dependencies',
      ).toBeTruthy();
      expect(
        deps['@fontsource/jetbrains-mono'],
        'Falta @fontsource/jetbrains-mono en dependencies',
      ).toBeTruthy();

      for (const forbidden of [
        'tailwindcss',
        'styled-components',
        '@emotion/react',
        'recharts',
        'chart.js',
      ]) {
        expect(allDeps[forbidden], `Dependencia prohibida presente: ${forbidden}`).toBeUndefined();
      }
    });

    it('cero referencias a CDNs de fuentes/íconos en frontend/src/** y frontend/index.html', () => {
      const files = [
        path.resolve(FRONTEND_ROOT, 'index.html'),
        ...walkFiles(SRC_ROOT, ['.ts', '.tsx', '.css']),
      ];
      const forbiddenCdns = [
        'fonts.googleapis.com',
        'fonts.gstatic.com',
        'fontawesome',
        'cdn.jsdelivr.net',
        'unpkg.com',
        'cdnjs.cloudflare.com',
      ];

      for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8').toLowerCase();
        for (const cdn of forbiddenCdns) {
          expect(content, `CDN prohibido "${cdn}" encontrado en ${file}`).not.toContain(cdn);
        }
      }
    });

    it('cero usos de import * desde lucide-react en todo frontend/src/**', () => {
      const tsFiles = walkFiles(SRC_ROOT, ['.ts', '.tsx']);
      for (const file of tsFiles) {
        const content = fs.readFileSync(file, 'utf-8');
        expect(
          content,
          `Uso prohibido de import * desde lucide-react en ${file}`,
        ).not.toMatch(/import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/);
      }
    });

    it('cero ocurrencias de placehold.co en todo frontend/src/** (DP-6)', () => {
      const files = walkFiles(SRC_ROOT, ['.ts', '.tsx', '.css']);
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        expect(content, `Aún existe placehold.co en ${file}`).not.toMatch(/placehold\.co/i);
      }
    });

    it('usa CSS Modules (*.module.css) en components/ui y layouts', () => {
      const uiCssModules = walkFiles(path.resolve(SRC_ROOT, 'components/ui'), ['.module.css']);
      const layoutCssModules = walkFiles(path.resolve(SRC_ROOT, 'layouts'), ['.module.css']);
      expect(uiCssModules.length, 'Faltan archivos *.module.css en components/ui/').toBeGreaterThan(0);
      expect(layoutCssModules.length, 'Faltan archivos *.module.css en layouts/').toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 3. LAS 8 PRIMITIVAS UI + PRODUCT_PLACEHOLDER_URL (DP-5, DP-6)
  // =========================================================================
  describe('3. Primitivas UI públicas y PRODUCT_PLACEHOLDER_URL (components/ui/index.ts)', () => {
    it('exporta exactamente Button, Badge, AlertBanner, Input, Card, ModalDialog, DataTable, MetricCard y PRODUCT_PLACEHOLDER_URL', async () => {
      const ui = await importUiBarrel();

      for (const name of [
        'Button',
        'Badge',
        'AlertBanner',
        'Input',
        'Card',
        'ModalDialog',
        'DataTable',
        'MetricCard',
      ]) {
        expect(ui[name], `Falta exportación pública "${name}" en components/ui/index.ts`).toBeDefined();
      }
      expect(typeof ui.PRODUCT_PLACEHOLDER_URL).toBe('string');
    });

    it('PRODUCT_PLACEHOLDER_URL es un SVG local/data-URI sin peticiones externas ni placehold.co', async () => {
      const { PRODUCT_PLACEHOLDER_URL } = await importUiBarrel();
      expect(typeof PRODUCT_PLACEHOLDER_URL).toBe('string');
      expect(PRODUCT_PLACEHOLDER_URL.length).toBeGreaterThan(0);
      expect(PRODUCT_PLACEHOLDER_URL).not.toMatch(/^(https?:)?\/\//i);
      expect(PRODUCT_PLACEHOLDER_URL).not.toMatch(/placehold\.co/i);
      expect(PRODUCT_PLACEHOLDER_URL).toMatch(/^(data:image\/svg\+xml|\/|src\/|\.\/|assets\/)/i);
    });

    it('Button soporta variantes (primary/secondary/danger-subtle/ghost), default type="button", disabled y props nativas', async () => {
      const { Button } = await importUiBarrel();
      const onClick = vi.fn();

      const { rerender } = render(
        <Button onClick={onClick}>Agregar al carrito</Button>,
      );
      const btn = screen.getByRole('button', { name: 'Agregar al carrito' }) as HTMLButtonElement;
      expect(btn.type).toBe('button');
      expect(btn.className.length).toBeGreaterThan(0);
      fireEvent.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);

      for (const variant of ['primary', 'secondary', 'danger-subtle', 'ghost'] as const) {
        rerender(
          <Button variant={variant} type="submit" disabled>
            Acción {variant}
          </Button>,
        );
        const vBtn = screen.getByRole('button', { name: `Acción ${variant}` }) as HTMLButtonElement;
        expect(vBtn.disabled).toBe(true);
        expect(vBtn.type).toBe('submit');
      }
    });

    it('Badge soporta las variantes semánticas del contrato, muestra texto explícito y oculta íconos decorativos con aria-hidden', async () => {
      const { Badge } = await importUiBarrel();
      const variants = [
        'oferta',
        'precios-bajos',
        'stock-bajo',
        'receta',
        'venta-libre',
        'reserva',
        'registrado',
        'preparando',
        'en-camino',
        'entregado',
        'success',
        'error',
        'warning',
        'info',
        'neutral',
      ] as const;

      const { container } = render(
        <div>
          {variants.map((variant) => (
            <Badge key={variant} variant={variant}>
              Etiqueta {variant}
            </Badge>
          ))}
        </div>,
      );

      for (const variant of variants) {
        expect(screen.getByText(`Etiqueta ${variant}`)).not.toBeNull();
      }
      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    });

    it('AlertBanner asigna role="alert" para error, role="status" para success/warning/info, soporta title y role explícito', async () => {
      const { AlertBanner } = await importUiBarrel();

      const { container, rerender } = render(
        <AlertBanner variant="error" title="Pago rechazado">
          Tarjeta sin fondos
        </AlertBanner>,
      );
      const alertNode = screen.getByRole('alert');
      expect(alertNode.textContent).toContain('Pago rechazado');
      expect(alertNode.textContent).toContain('Tarjeta sin fondos');
      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }

      for (const variant of ['success', 'warning', 'info'] as const) {
        rerender(<AlertBanner variant={variant}>Mensaje {variant}</AlertBanner>);
        const statusNode = screen.getByRole('status');
        expect(statusNode.textContent).toContain(`Mensaje ${variant}`);
      }

      rerender(
        <AlertBanner variant="warning" role="alert">
          Stock crítico
        </AlertBanner>,
      );
      expect(screen.getByRole('alert').textContent).toContain('Stock crítico');
    });

    it('Input asocia label htmlFor/id, soporta helperText y con error aplica aria-invalid, aria-describedby y role="alert"', async () => {
      const { Input } = await importUiBarrel();

      const { rerender } = render(
        <Input
          id="correo-cliente"
          label="Correo electrónico"
          helperText="Usaremos este correo para tu comprobante"
          name="email"
          type="email"
        />,
      );

      const input = screen.getByLabelText('Correo electrónico') as HTMLInputElement;
      expect(input.id).toBe('correo-cliente');
      expect(input.name).toBe('email');
      expect(screen.getByText('Usaremos este correo para tu comprobante')).not.toBeNull();
      expect(input.getAttribute('aria-invalid')).not.toBe('true');

      rerender(
        <Input
          id="correo-cliente"
          label="Correo electrónico"
          error="Ingresa un correo válido"
          name="email"
        />,
      );
      const inputErr = screen.getByLabelText('Correo electrónico') as HTMLInputElement;
      expect(inputErr.getAttribute('aria-invalid')).toBe('true');
      const describedBy = inputErr.getAttribute('aria-describedby');
      expect(describedBy, 'Input con error debe declarar aria-describedby').toBeTruthy();

      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain('Ingresa un correo válido');
      expect(
        describedBy!.split(/\s+/).some((refId) => {
          const el = document.getElementById(refId);
          return el !== null && el.textContent?.includes('Ingresa un correo válido');
        }),
      ).toBe(true);
    });

    it('Card estiliza contenedor con CSS Module y soporta prop as (div, section, article)', async () => {
      const { Card } = await importUiBarrel();

      const { container, rerender } = render(<Card>Contenido div</Card>);
      const divCard = container.firstElementChild as HTMLElement;
      expect(divCard.tagName).toBe('DIV');
      expect(divCard.className.length).toBeGreaterThan(0);

      rerender(<Card as="section">Contenido section</Card>);
      expect(container.firstElementChild?.tagName).toBe('SECTION');

      rerender(<Card as="article">Contenido article</Card>);
      expect(container.firstElementChild?.tagName).toBe('ARTICLE');
    });

    it('ModalDialog oculta contenido si open=false, muestra role="dialog" aria-modal="true" si open=true y cierra con Escape', async () => {
      const { ModalDialog } = await importUiBarrel();
      const onClose = vi.fn();

      const { rerender } = render(
        <ModalDialog open={false} onClose={onClose} aria-label="Validación asistida">
          <p>Contenido oculto</p>
        </ModalDialog>,
      );
      expect(screen.queryByRole('dialog')).toBeNull();

      rerender(
        <ModalDialog open={true} onClose={onClose} aria-label="Validación asistida">
          <p>Confirmar medicamento</p>
        </ModalDialog>,
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(
        dialog.getAttribute('aria-label') || dialog.getAttribute('aria-labelledby'),
      ).toBeTruthy();
      expect(dialog.textContent).toContain('Confirmar medicamento');

      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('DataTable renderiza <table> semántica con <thead> y <tbody> dentro de contenedor responsive', async () => {
      const { DataTable } = await importUiBarrel();

      const { container } = render(
        <DataTable>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Stock</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Amoxicilina 500mg</td>
              <td>14</td>
            </tr>
          </tbody>
        </DataTable>,
      );

      const table = container.querySelector('table');
      expect(table).not.toBeNull();
      expect(table?.querySelector('thead')).not.toBeNull();
      expect(table?.querySelector('tbody')).not.toBeNull();
      expect(screen.getByText('Amoxicilina 500mg')).not.toBeNull();
    });

    it('MetricCard muestra label, value y descriptor opcional', async () => {
      const { MetricCard } = await importUiBarrel();

      const { rerender } = render(
        <MetricCard label="Ventas totales" value="S/ 1,240.00" descriptor="PEN" />,
      );
      expect(screen.getByText('Ventas totales')).not.toBeNull();
      expect(screen.getByText('S/ 1,240.00')).not.toBeNull();
      expect(screen.getByText('PEN')).not.toBeNull();

      rerender(<MetricCard label="Pedidos activos" value={12} />);
      expect(screen.getByText('Pedidos activos')).not.toBeNull();
      expect(screen.getByText('12')).not.toBeNull();
    });
  });

  // =========================================================================
  // 4. FEATURE FLAG VITE_ENABLE_RECLAMOS E isReclamosEnabled()
  // =========================================================================
  describe('4. Feature flag VITE_ENABLE_RECLAMOS (config/features.ts y Despacho)', () => {
    it('isReclamosEnabled() retorna false por defecto (ausente, "false" u otro valor) y true solo con "true"', async () => {
      const { isReclamosEnabled } = await importFeaturesConfig();
      expect(typeof isReclamosEnabled).toBe('function');

      vi.stubEnv('VITE_ENABLE_RECLAMOS', '');
      expect(isReclamosEnabled()).toBe(false);

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      expect(isReclamosEnabled()).toBe(false);

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'yes');
      expect(isReclamosEnabled()).toBe(false);

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      expect(isReclamosEnabled()).toBe(true);
    });

    it('en /despacho oculta <InspeccionCampo /> cuando VITE_ENABLE_RECLAMOS=false y la muestra cuando es true', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());
      useAuthStore.getState().setSession('tok-moto', {
        id: 7,
        email: 'motorizado@boticalaluz.pe',
        rol: 'motorizado',
      });

      const mod = await import(/* @vite-ignore */ '../src/pages/' + 'Despacho');
      const Despacho = (mod as any).default ?? (mod as any).Despacho;

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      const qc1 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { unmount } = render(
        <QueryClientProvider client={qc1}>
          <MemoryRouter initialEntries={['/despacho']}>
            <Despacho />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      await waitFor(() => {
        expect(screen.queryAllByText(/pendientes|hoja de ruta|despacho/i).length).toBeGreaterThan(0);
      });
      expect(screen.queryByText(/validación física en campo/i)).toBeNull();
      unmount();

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc2}>
          <MemoryRouter initialEntries={['/despacho']}>
            <Despacho />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      await waitFor(() => {
        expect(screen.queryByText(/validación física en campo/i)).not.toBeNull();
      });
    });
  });

  // =========================================================================
  // 5. STOREFRONT LAYOUT Y MODO AUTH AISLADO (/restablecer)
  // =========================================================================
  describe('5. StorefrontLayout (estándar, enfocado /checkout) y Auth Aislado (/restablecer)', () => {
    it('modo estándar guest: skip link, marca, nav principal, Carrito: N con aria-live="polite", login/registro, drawer móvil y footer', async () => {
      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      vi.stubGlobal('fetch', buildDefaultFetchMock({ carritoItems: 2 }));

      const { container } = renderAppAt('/catalogo');

      // Skip link apuntando a #main-content
      const skipLink = screen.getByRole('link', { name: 'Saltar al contenido principal' });
      expect(skipLink.getAttribute('href')).toBe('#main-content');
      expect(container.querySelector('main#main-content')).not.toBeNull();

      // Marca y navegación principal
      const brandLinks = screen.getAllByRole('link', { name: /botica la luz/i });
      expect(brandLinks[0].getAttribute('href')).toBe('/');

      const mainNav = screen.getByRole('navigation', { name: 'Navegación principal' });
      expect(within(mainNav).getByRole('link', { name: 'Catálogo' }).getAttribute('href')).toBe('/catalogo');
      expect(within(mainNav).getByRole('link', { name: 'Leer receta' }).getAttribute('href')).toBe('/receta');

      // Contador global Carrito: 2 con aria-live="polite"
      await waitFor(() => {
        const cartLinks = screen.getAllByRole('link', { name: /Carrito:\s*2/i });
        expect(cartLinks[0].getAttribute('href')).toBe('/carrito');
        const liveAttr =
          cartLinks[0].getAttribute('aria-live') ??
          cartLinks[0].querySelector('[aria-live]')?.getAttribute('aria-live') ??
          cartLinks[0].closest('[aria-live]')?.getAttribute('aria-live');
        expect(liveAttr).toBe('polite');
      });

      // Enlaces auth guest y sin "Mis reclamos"
      expect(screen.getAllByRole('link', { name: 'Iniciar sesión' })[0].getAttribute('href')).toBe('/login');
      expect(screen.getAllByRole('link', { name: 'Registrarme' })[0].getAttribute('href')).toBe('/registro');
      expect(screen.queryByRole('link', { name: 'Mis reclamos' })).toBeNull();

      // Footer institucional
      expect(container.querySelector('footer')).not.toBeNull();

      // Botón de menú móvil con aria-expanded, apertura y cierre con Escape
      const header = container.querySelector('header') ?? container;
      const menuBtn = header.querySelector('button[aria-expanded]') as HTMLButtonElement | null;
      expect(menuBtn, 'StorefrontLayout debe tener botón de menú móvil con aria-expanded').not.toBeNull();
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(menuBtn!);
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('true');
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('false');
    });

    it('contador global del carrito cae silenciosamente a "Carrito: 0" si GET /api/v1/carrito falla (DP-4b)', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock({ carritoFails: true }));

      renderAppAt('/login');

      await waitFor(() => {
        const cartLinks = screen.getAllByRole('link', { name: /Carrito:\s*0/i });
        expect(cartLinks[0].getAttribute('href')).toBe('/carrito');
      });
    });

    it('cliente autenticado: muestra email, "Cerrar sesión" (clearSession), y condiciona "Mis reclamos" a VITE_ENABLE_RECLAMOS', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock({ carritoItems: 1 }));
      useAuthStore.getState().setSession('tok-cli', {
        id: 21,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      const first = renderAppAt('/catalogo');
      expect(screen.getAllByText('cliente@boticalaluz.pe').length).toBeGreaterThan(0);
      expect(screen.queryByRole('link', { name: 'Mis reclamos' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Panel operativo' })).toBeNull();
      first.unmount();

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      renderAppAt('/catalogo');
      const reclamosLink = screen.getAllByRole('link', { name: 'Mis reclamos' })[0];
      expect(reclamosLink.getAttribute('href')).toBe('/reclamos');

      const logoutBtn = screen.getAllByRole('button', { name: 'Cerrar sesión' })[0];
      fireEvent.click(logoutBtn);
      expect(useAuthStore.getState().usuario).toBeNull();
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(localStorage.getItem('access_token')).toBeNull();
    });

    it('roles operativos en StorefrontLayout ven "Panel operativo" hacia su ruta principal y NO ven "Mis reclamos"', async () => {
      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      const cases = [
        { rol: 'admin', expectedHref: '/backoffice/reportes' },
        { rol: 'supervisor', expectedHref: '/backoffice/reportes' },
        { rol: 'motorizado', expectedHref: '/despacho' },
      ] as const;

      for (const { rol, expectedHref } of cases) {
        useAuthStore.getState().setSession(`tok-${rol}`, {
          id: 50,
          email: `${rol}@boticalaluz.pe`,
          rol,
        });
        const view = renderAppAt('/catalogo');
        const panelLink = screen.getAllByRole('link', { name: 'Panel operativo' })[0];
        expect(panelLink.getAttribute('href')).toBe(expectedHref);
        expect(screen.queryByRole('link', { name: 'Mis reclamos' })).toBeNull();
        view.unmount();
      }
    });

    it('modo enfocado /checkout: cabecera reducida con marca, "Volver al carrito", indicador Stripe y sin nav completa de tienda', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      const { container } = renderAppAt('/checkout');

      expect(screen.getAllByText(/botica la luz/i).length).toBeGreaterThan(0);
      const backLink = screen.getByRole('link', { name: 'Volver al carrito' });
      expect(backLink.getAttribute('href')).toBe('/carrito');
      expect(screen.getByText(/stripe|pago seguro/i)).not.toBeNull();
      expect(screen.queryByRole('navigation', { name: 'Navegación principal' })).toBeNull();
      expect(container.querySelector('main#main-content')).not.toBeNull();
    });

    it('modo Auth Aislado /restablecer: marca textual "Botica la Luz", <main id="main-content">, sin <nav> ni enlaces hacia tienda', () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      const { container } = renderAppAt('/restablecer?token=TOKEN-FASE0');

      expect(screen.getByText(/botica la luz/i)).not.toBeNull();
      expect(container.querySelector('main#main-content')).not.toBeNull();
      expect(container.querySelector('nav')).toBeNull();

      const forbiddenHrefs = new Set(['/', '/catalogo', '/carrito', '/receta', '/registro', '/login']);
      for (const link of Array.from(container.querySelectorAll('a[href]'))) {
        expect(forbiddenHrefs.has(link.getAttribute('href') ?? '')).toBe(false);
      }
    });
  });

  // =========================================================================
  // 6. BACKOFFICE LAYOUT CON RBAC ESTRICTO Y /SALUD (DP-4a)
  // =========================================================================
  describe('6. BackofficeLayout con RBAC estricto y /salud (DP-4a)', () => {
    it('admin en /backoffice/reportes: menú filtrado sin "Hoja de ruta", "Reclamos" sujeto a flag, topbar y drawer móvil', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });

      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'false');
      const view1 = renderAppAt('/backoffice/reportes');

      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Despacho' })[0].getAttribute('href')).toBe('/backoffice/despacho');
      });
      expect(screen.getAllByRole('link', { name: 'Inventario' })[0].getAttribute('href')).toBe('/backoffice/inventario');
      expect(screen.getAllByRole('link', { name: 'Reportes' })[0].getAttribute('href')).toBe('/backoffice/reportes');
      expect(screen.getAllByRole('link', { name: 'Usuarios y Perfiles' })[0].getAttribute('href')).toBe('/backoffice/usuarios');
      expect(screen.getAllByRole('link', { name: 'Estado del sistema' })[0].getAttribute('href')).toBe('/salud');
      expect(screen.getAllByRole('link', { name: 'Ver tienda pública' })[0].getAttribute('href')).toBe('/');

      // DT-07.2: admin NO ve "Hoja de ruta" (/despacho)
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
      // Flag false: NO ve "Reclamos"
      expect(screen.queryByRole('link', { name: 'Reclamos' })).toBeNull();

      // Topbar: email, rol y botón Cerrar sesión
      expect(screen.getAllByText('admin@boticalaluz.pe').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/admin/i).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: 'Cerrar sesión' }).length).toBeGreaterThan(0);

      // Drawer móvil con aria-expanded + Escape
      const menuBtn = view1.container.querySelector('button[aria-expanded]') as HTMLButtonElement | null;
      expect(menuBtn).not.toBeNull();
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(menuBtn!);
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('true');
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
      expect(menuBtn?.getAttribute('aria-expanded')).toBe('false');

      view1.unmount();

      // Con flag true: admin SÍ ve "Reclamos" (/backoffice/reclamos)
      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      renderAppAt('/backoffice/reportes');
      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Reclamos' })[0].getAttribute('href')).toBe('/backoffice/reclamos');
      });
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
    });

    it('admin visitando /despacho por URL directa recibe 403 Acceso restringido + enlace a /backoffice/reportes', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());
      useAuthStore.getState().setSession('tok-admin', {
        id: 1,
        email: 'admin@boticalaluz.pe',
        rol: 'admin',
      });

      renderAppAt('/despacho');

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('403 Acceso restringido');
      const returnLink = screen.getAllByRole('link').find(
        (a) => a.getAttribute('href') === '/backoffice/reportes',
      );
      expect(returnLink).toBeDefined();
    });

    it('supervisor ve SOLO Reportes, Estado del sistema y Ver tienda pública; recibe 403 en rutas operativas no permitidas', async () => {
      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      vi.stubGlobal('fetch', buildDefaultFetchMock());
      useAuthStore.getState().setSession('tok-sup', {
        id: 2,
        email: 'supervisor@boticalaluz.pe',
        rol: 'supervisor',
      });

      const view = renderAppAt('/backoffice/reportes');
      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Reportes' })[0].getAttribute('href')).toBe('/backoffice/reportes');
      });
      expect(screen.getAllByRole('link', { name: 'Estado del sistema' })[0].getAttribute('href')).toBe('/salud');
      expect(screen.getAllByRole('link', { name: 'Ver tienda pública' })[0].getAttribute('href')).toBe('/');

      expect(screen.queryByRole('link', { name: 'Despacho' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Inventario' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Reclamos' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Usuarios y Perfiles' })).toBeNull();
      view.unmount();

      for (const disallowed of [
        '/backoffice/despacho',
        '/backoffice/inventario',
        '/backoffice/reclamos',
        '/backoffice/usuarios',
        '/despacho',
      ]) {
        const v = renderAppAt(disallowed);
        const alert = await screen.findByRole('alert');
        expect(alert.textContent, `Supervisor debe recibir 403 en ${disallowed}`).toContain(
          '403 Acceso restringido',
        );
        const backLink = screen
          .getAllByRole('link')
          .find((a) => a.getAttribute('href') === '/backoffice/reportes');
        expect(backLink).toBeDefined();
        v.unmount();
      }
    });

    it('motorizado ve SOLO Hoja de ruta y Ver tienda pública; recibe 403 en /backoffice/* con retorno a /despacho', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());
      useAuthStore.getState().setSession('tok-moto', {
        id: 3,
        email: 'motorizado@boticalaluz.pe',
        rol: 'motorizado',
      });

      const view = renderAppAt('/despacho');
      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Hoja de ruta' })[0].getAttribute('href')).toBe('/despacho');
      });
      expect(screen.getAllByRole('link', { name: 'Ver tienda pública' })[0].getAttribute('href')).toBe('/');
      expect(screen.queryByRole('link', { name: 'Despacho' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Inventario' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Reclamos' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Reportes' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Estado del sistema' })).toBeNull();
      view.unmount();

      for (const disallowed of ['/backoffice/reportes', '/backoffice/inventario']) {
        const v = renderAppAt(disallowed);
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        const backLink = screen
          .getAllByRole('link')
          .find((a) => a.getAttribute('href') === '/despacho');
        expect(backLink).toBeDefined();
        v.unmount();
      }
    });

    it('guest y cliente reciben 403 Acceso restringido en /backoffice/* y /despacho con enlace a /login o /catalogo', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      // Guest -> /login
      for (const route of ['/backoffice/reportes', '/despacho']) {
        const v = renderAppAt(route);
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        expect(
          screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/login'),
        ).toBe(true);
        v.unmount();
      }

      // Cliente -> /catalogo
      useAuthStore.getState().setSession('tok-cli', {
        id: 4,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      for (const route of ['/backoffice/reportes', '/despacho']) {
        const v = renderAppAt(route);
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        expect(
          screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/catalogo'),
        ).toBe(true);
        v.unmount();
      }
    });

    it('/salud (DA-01 B — retiro DP-4a): exclusivo admin/supervisor en BackofficeLayout; 403 Acceso restringido para guest, cliente, motorizado, farmaceutico y operador', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      // Admin y supervisor -> dentro de BackofficeLayout sin 403
      for (const staff of [
        { token: 'tok-admin', user: { id: 1, email: 'admin@boticalaluz.pe', rol: 'admin' } },
        { token: 'tok-sup', user: { id: 2, email: 'supervisor@boticalaluz.pe', rol: 'supervisor' } },
      ]) {
        useAuthStore.getState().clearSession();
        localStorage.clear();
        useAuthStore.getState().setSession(staff.token, staff.user);
        const v = renderAppAt('/salud');
        await waitFor(() => {
          expect(screen.queryByText(/mysql/i)).not.toBeNull();
          expect(screen.getAllByRole('link', { name: 'Reportes' }).length).toBeGreaterThan(0);
        });
        expect(screen.queryByText(/403 Acceso restringido/i)).toBeNull();
        v.unmount();
      }

      // Roles no autorizados en /salud -> 403 Acceso restringido con enlace de retorno por rol
      const disallowedSalud: Array<{
        session: { token: string; user: { id: number; email: string; rol: string } } | null;
        expectedReturn: string;
      }> = [
        { session: null, expectedReturn: '/login' },
        {
          session: { token: 'tok-cli', user: { id: 4, email: 'cliente@boticalaluz.pe', rol: 'cliente' } },
          expectedReturn: '/catalogo',
        },
        {
          session: { token: 'tok-moto', user: { id: 3, email: 'motorizado@boticalaluz.pe', rol: 'motorizado' } },
          expectedReturn: '/despacho',
        },
        {
          session: { token: 'tok-qf', user: { id: 5, email: 'qf@boticalaluz.pe', rol: 'farmaceutico' } },
          expectedReturn: '/backoffice/despacho',
        },
        {
          session: { token: 'tok-op', user: { id: 6, email: 'op@boticalaluz.pe', rol: 'operador' } },
          expectedReturn: '/backoffice/inventario',
        },
      ];

      for (const { session, expectedReturn } of disallowedSalud) {
        useAuthStore.getState().clearSession();
        localStorage.clear();
        if (session) {
          useAuthStore.getState().setSession(session.token, session.user);
        }
        const v = renderAppAt('/salud');
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('403 Acceso restringido');
        expect(
          screen.getAllByRole('link').some((a) => a.getAttribute('href') === expectedReturn),
          `En /salud se esperaba retorno a ${expectedReturn}`,
        ).toBe(true);
        v.unmount();
      }
    });

    it('farmaceutico y operador ven exactamente sus módulos PA-10 en BackofficeLayout', async () => {
      vi.stubEnv('VITE_ENABLE_RECLAMOS', 'true');
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      // Farmaceutico -> Despacho, Reclamos, Reportes, Ver tienda pública
      useAuthStore.getState().setSession('tok-qf', {
        id: 5,
        email: 'qf@boticalaluz.pe',
        rol: 'farmaceutico',
      });
      const vQf = renderAppAt('/backoffice/reportes');
      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Despacho' })[0].getAttribute('href')).toBe('/backoffice/despacho');
      });
      expect(screen.getAllByRole('link', { name: 'Reclamos' })[0].getAttribute('href')).toBe('/backoffice/reclamos');
      expect(screen.getAllByRole('link', { name: 'Reportes' })[0].getAttribute('href')).toBe('/backoffice/reportes');
      expect(screen.getAllByRole('link', { name: 'Ver tienda pública' })[0].getAttribute('href')).toBe('/');
      expect(screen.queryByRole('link', { name: 'Inventario' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Usuarios y Perfiles' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Estado del sistema' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
      vQf.unmount();

      // Operador -> Inventario, Reclamos, Reportes, Ver tienda pública
      useAuthStore.getState().setSession('tok-op', {
        id: 6,
        email: 'op@boticalaluz.pe',
        rol: 'operador',
      });
      const vOp = renderAppAt('/backoffice/reportes');
      await waitFor(() => {
        expect(screen.getAllByRole('link', { name: 'Inventario' })[0].getAttribute('href')).toBe('/backoffice/inventario');
      });
      expect(screen.getAllByRole('link', { name: 'Reclamos' })[0].getAttribute('href')).toBe('/backoffice/reclamos');
      expect(screen.getAllByRole('link', { name: 'Reportes' })[0].getAttribute('href')).toBe('/backoffice/reportes');
      expect(screen.getAllByRole('link', { name: 'Ver tienda pública' })[0].getAttribute('href')).toBe('/');
      expect(screen.queryByRole('link', { name: 'Despacho' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Usuarios y Perfiles' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Estado del sistema' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Hoja de ruta' })).toBeNull();
      vOp.unmount();
    });
  });

  // =========================================================================
  // 7. HIDRATACIÓN DE SESIÓN VÍA GET /api/v1/auth/me
  // =========================================================================
  describe('7. Hidratación de sesión vía GET /api/v1/auth/me', () => {
    it('sin sesión previa hidrata vía GET /api/v1/auth/me con credentials:include y SIN Authorization; ante 401 mantiene usuario en null', async () => {
      const fetchMock = buildDefaultFetchMock();
      vi.stubGlobal('fetch', fetchMock);

      renderAppAt('/catalogo');

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /botica la luz/i })).not.toBeNull();
      });

      // S-13: la hidratación SIEMPRE consulta /auth/me (la sesión vive en la cookie
      // HttpOnly, no en localStorage), con credentials:'include' y sin Bearer.
      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/auth/me')),
        ).toBe(true);
      });
      const [, init] = fetchMock.mock.calls.find(([u]) =>
        String(u).includes('/api/v1/auth/me'),
      ) as [string, RequestInit];
      expect(init?.credentials).toBe('include');
      expect(new Headers(init?.headers).get('Authorization')).toBeNull();

      // El mock responde 401 -> clearSession(): usuario queda null.
      await waitFor(() => {
        expect(useAuthStore.getState().usuario).toBeNull();
      });
    });

    it('hidrata la sesión con credentials:include (sin Bearer) y evita 403 prematuro mientras hidrata', async () => {
      let resolveAuthMe!: (value: any) => void;
      const authMePromise = new Promise((resolve) => {
        resolveAuthMe = resolve;
      });

      const fetchMock = buildDefaultFetchMock({
        authMeHandler: async () => authMePromise,
      });
      vi.stubGlobal('fetch', fetchMock);

      // Simular recarga de navegador: usuario aún null -> hidrata contra la cookie HttpOnly
      useAuthStore.setState({ accessToken: null, usuario: null });

      renderAppAt('/backoffice/reportes');

      // Mientras hidrata, NO debe mostrar 403 prematuro
      expect(screen.queryByText(/403 Acceso restringido/i)).toBeNull();

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/auth/me')),
        ).toBe(true);
      });

      const [, init] = fetchMock.mock.calls.find(([u]) =>
        String(u).includes('/api/v1/auth/me'),
      ) as [string, RequestInit];
      // S-13: cookie HttpOnly -> credentials:'include', sin header Authorization.
      expect(init?.credentials).toBe('include');
      expect(new Headers(init?.headers).get('Authorization')).toBeNull();

      resolveAuthMe({
        ok: true,
        status: 200,
        json: async () => ({
          id: 99,
          email: 'admin.hidratado@boticalaluz.pe',
          rol: 'admin',
          estado: 'activo',
          debe_cambiar_password: false,
        }),
      });

      await waitFor(() => {
        expect(useAuthStore.getState().usuario).toEqual({
          id: 99,
          email: 'admin.hidratado@boticalaluz.pe',
          rol: 'admin',
          debe_cambiar_password: false,
        });
      });

      await waitFor(() => {
        expect(screen.getAllByText('admin.hidratado@boticalaluz.pe').length).toBeGreaterThan(0);
      });
      expect(screen.queryByText(/403 Acceso restringido/i)).toBeNull();
    });

    it('ante 401 en GET /api/v1/auth/me ejecuta clearSession() y NO escribe access_token en localStorage', async () => {
      const fetchMock = buildDefaultFetchMock({
        authMeHandler: async () => ({
          ok: false,
          status: 401,
          json: async () => ({ detail: 'Token inválido o expirado' }),
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      // Estado en memoria con token previo; el 401 debe limpiarlo.
      useAuthStore.setState({ accessToken: 'jwt-expirado', usuario: null });

      renderAppAt('/catalogo');

      await waitFor(() => {
        expect(useAuthStore.getState().accessToken).toBeNull();
        expect(useAuthStore.getState().usuario).toBeNull();
      });
      // S-13: la sesión no vive en localStorage; clearSession no lo toca ni lo escribe.
      expect(localStorage.getItem('access_token')).toBeNull();
    });

    it('ante error de red en GET /api/v1/auth/me finaliza hidratación sin romper el árbol (usuario: null)', async () => {
      const fetchMock = buildDefaultFetchMock({
        authMeHandler: async () => {
          throw new Error('Network error');
        },
      });
      vi.stubGlobal('fetch', fetchMock);

      localStorage.setItem('access_token', 'jwt-red-caida');
      useAuthStore.setState({ accessToken: 'jwt-red-caida', usuario: null });

      renderAppAt('/catalogo');

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /botica la luz/i })).not.toBeNull();
      });
      expect(useAuthStore.getState().usuario).toBeNull();
    });
  });

  // =========================================================================
  // 8. REACT.LAZY + SUSPENSE EN APP.TSX Y CERO <main> ANIDADOS
  // =========================================================================
  describe('8. React.lazy + <Suspense> en App.tsx y cero <main> anidados', () => {
    it('App.tsx carga las 7 vistas de Backoffice/Operación con React.lazy y envuelve en <Suspense> con role="status"', () => {
      const appSrc = fs.readFileSync(path.resolve(SRC_ROOT, 'App.tsx'), 'utf-8');

      expect(appSrc).toMatch(/<\s*Suspense\b/);
      expect(appSrc).toMatch(/role\s*=\s*["']status["']/);

      const lazyViews = [
        'BackofficeDespacho',
        'BackofficeInventario',
        'ProductoForm',
        'BackofficeReclamos',
        'BackofficeReportes',
        'Despacho',
        'HealthStatus',
      ];
      for (const viewName of lazyViews) {
        const lazyRegex = new RegExp(
          `(?:React\\.)?lazy\\s*\\([\\s\\S]{0,180}import\\s*\\(\\s*['"][^'"]*${viewName}['"]\\s*\\)`,
        );
        expect(
          appSrc,
          `${viewName} debe cargarse mediante React.lazy en App.tsx`,
        ).toMatch(lazyRegex);
      }
    });

    it('mantiene exactamente 1 <main> (y <= 1 en /salud standalone) y cero <main> anidados en rutas de todos los Shells', async () => {
      vi.stubGlobal('fetch', buildDefaultFetchMock());

      const scenarios: Array<{
        route: string;
        allowZeroMain?: boolean;
        session?: { token: string; user: { id: number; email: string; rol: string } };
      }> = [
        { route: '/' },
        { route: '/catalogo' },
        { route: '/carrito' },
        { route: '/login' },
        { route: '/checkout' },
        { route: '/restablecer?token=TOK' },
        { route: '/salud', allowZeroMain: true },
        {
          route: '/backoffice/reportes',
          session: { token: 'tok-admin', user: { id: 1, email: 'admin@boticalaluz.pe', rol: 'admin' } },
        },
        {
          route: '/backoffice/inventario',
          session: { token: 'tok-admin', user: { id: 1, email: 'admin@boticalaluz.pe', rol: 'admin' } },
        },
        {
          route: '/backoffice/despacho',
          session: { token: 'tok-admin', user: { id: 1, email: 'admin@boticalaluz.pe', rol: 'admin' } },
        },
        {
          route: '/salud',
          session: { token: 'tok-admin', user: { id: 1, email: 'admin@boticalaluz.pe', rol: 'admin' } },
        },
        {
          route: '/despacho',
          session: { token: 'tok-moto', user: { id: 3, email: 'motorizado@boticalaluz.pe', rol: 'motorizado' } },
        },
      ];

      for (const { route, session, allowZeroMain } of scenarios) {
        useAuthStore.getState().clearSession();
        localStorage.clear();
        if (session) {
          useAuthStore.getState().setSession(session.token, session.user);
        }

        const view = renderAppAt(route);
        await waitFor(() => {
          const count = view.container.querySelectorAll('main').length;
          if (allowZeroMain) {
            expect(count, `Ruta ${route} nunca debe tener más de 1 <main>`).toBeLessThanOrEqual(1);
          } else {
            expect(count, `Ruta ${route} debe tener exactamente 1 <main>`).toBe(1);
          }
        });
        expect(
          view.container.querySelector('main main'),
          `Ruta ${route} no debe tener <main> anidado dentro de <main>`,
        ).toBeNull();
        view.unmount();
      }
    });
  });
});
