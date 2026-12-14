import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

/**
 * Suite visual E2E en navegador real Playwright — KAN-32 [SV2-B4] (Épica KAN-28).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-32.md (v1.0, Aprobado 2026-12-14).
 * Escrita en caja negra estricta contra el contrato observable.
 *
 * Audita en 2 viewports exactos (mobile-375: 375x812 y desktop-1440: 1440x900)
 * las 9 vistas clave de Storefront V2 + Backoffice verificando:
 *   (a) Cero overflow horizontal (scrollWidth <= innerWidth)
 *   (b) Cero imágenes rotas (visible img: complete && naturalWidth > 0)
 *   (c) Cero peticiones de red ni src hacia placehold.co, fonts.googleapis.com o fonts.gstatic.com
 *   (d) Cero errores de consola (console.error) ni pageerror no manejados
 *   (e) Captura fullPage en ../test-results/kan-32-screenshots/{viewport}-{slug}.png
 */

const BASE_URL = (process.env.E2E_BASE_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const SCREENSHOT_DIR = '../test-results/kan-32-screenshots';
const FORBIDDEN_HOST_RE = /(?:placehold\.co|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

const VIEWPORTS = [
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'desktop-1440', width: 1440, height: 900 },
] as const;

type ViewportSpec = (typeof VIEWPORTS)[number];

interface AuditTracker {
  consoleErrors: string[];
  pageErrors: string[];
  bannedRequests: string[];
}

let cachedAdminToken: string | null = null;

function ensureScreenshotDir(): void {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function createAuditTracker(page: Page): AuditTracker {
  const tracker: AuditTracker = {
    consoleErrors: [],
    pageErrors: [],
    bannedRequests: [],
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      tracker.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    tracker.pageErrors.push(err.stack || err.message || String(err));
  });

  page.on('request', (req) => {
    const url = req.url();
    if (FORBIDDEN_HOST_RE.test(url)) {
      tracker.bannedRequests.push(url);
    }
  });

  return tracker;
}

function getAdminCredentials(): { email: string; password: string } {
  const email = process.env.E2E_ADMIN_EMAIL?.trim();
  const password = process.env.E2E_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      'Faltan variables de entorno requeridas para autenticar Backoffice: define E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD antes de ejecutar esta suite.',
    );
  }

  return { email, password };
}

async function authenticateAsAdmin(page: Page): Promise<void> {
  const { email, password } = getAdminCredentials();

  if (!cachedAdminToken) {
    const response = await page.request.post(`${BASE_URL}/api/v1/auth/login`, {
      data: { email, password },
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok()) {
      const detail = await response.text().catch(() => '');
      throw new Error(
        `Fallo en autenticación E2E admin (POST /api/v1/auth/login): HTTP ${response.status()} ${detail}`,
      );
    }

    const payload = (await response.json()) as { access_token?: string };
    if (!payload.access_token || typeof payload.access_token !== 'string') {
      throw new Error('La respuesta de POST /api/v1/auth/login no incluyó access_token válido.');
    }

    cachedAdminToken = payload.access_token;
  }

  const token = cachedAdminToken;
  await page.addInitScript((jwt: string) => {
    window.localStorage.setItem('access_token', jwt);
  }, token);
}

async function waitForPageSettled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});

  // Esperar carga de fuentes self-hosted y estabilización de layout
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });

  // Disparar carga de imágenes lazy visibles que aún estén fuera del primer pliegue y volver arriba
  await page.evaluate(() => {
    const isRendered = (el: HTMLElement): boolean => {
      let cur: HTMLElement | null = el;
      while (cur) {
        const st = window.getComputedStyle(cur);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        cur = cur.parentElement;
      }
      return true;
    };
    const pending = Array.from(document.querySelectorAll('img')).filter(
      (img) => isRendered(img as HTMLElement) && (!img.complete || img.naturalWidth === 0),
    );
    if (pending.length > 0) {
      for (const img of pending) {
        img.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      window.scrollTo(0, 0);
    }
  });

  // Esperar decodificación de imágenes visibles (sin bloquear indefinidamente si alguna está rota)
  await page
    .waitForFunction(
      () => {
        const isRendered = (el: HTMLElement): boolean => {
          let cur: HTMLElement | null = el;
          while (cur) {
            const st = window.getComputedStyle(cur);
            if (st.display === 'none' || st.visibility === 'hidden') return false;
            cur = cur.parentElement;
          }
          return true;
        };
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) =>
          isRendered(img as HTMLElement),
        );
        return imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      { timeout: 5000 },
    )
    .catch(() => {});
}

async function runVisualAuditAndCapture(
  page: Page,
  viewport: ViewportSpec,
  slug: string,
  tracker: AuditTracker,
): Promise<void> {
  await waitForPageSettled(page);

  // (a) Cero overflow horizontal
  const layoutMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    layoutMetrics.scrollWidth,
    `[${viewport.name} · ${slug}] Overflow horizontal: scrollWidth (${layoutMetrics.scrollWidth}) > innerWidth (${layoutMetrics.innerWidth})`,
  ).toBeLessThanOrEqual(layoutMetrics.innerWidth);

  // (b) Cero imágenes rotas (todas las <img> visibles cumplen complete && naturalWidth > 0)
  const brokenImages = await page.evaluate(() => {
    const isRendered = (el: HTMLElement): boolean => {
      let cur: HTMLElement | null = el;
      while (cur) {
        const st = window.getComputedStyle(cur);
        if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') {
          return false;
        }
        cur = cur.parentElement;
      }
      return true;
    };

    return Array.from(document.querySelectorAll('img'))
      .filter((img) => isRendered(img as HTMLElement))
      .map((img) => ({
        src: img.getAttribute('src') || img.currentSrc || '',
        alt: img.getAttribute('alt') || '',
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }))
      .filter((info) => !info.complete || info.naturalWidth <= 0);
  });
  expect(
    brokenImages,
    `[${viewport.name} · ${slug}] Imágenes visibles rotas detectadas: ${JSON.stringify(brokenImages)}`,
  ).toEqual([]);

  // (c) Cero peticiones de red ni atributos DOM hacia placehold.co, fonts.googleapis.com o fonts.gstatic.com
  const bannedDomRefs = await page.evaluate(() => {
    const re = /(?:placehold\.co|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;
    const found: string[] = [];

    for (const img of Array.from(document.querySelectorAll('img'))) {
      const src = img.getAttribute('src') || img.currentSrc || '';
      const srcset = img.getAttribute('srcset') || '';
      if (re.test(src)) found.push(`img[src]=${src}`);
      if (re.test(srcset)) found.push(`img[srcset]=${srcset}`);
    }

    for (const el of Array.from(document.querySelectorAll('link[href], script[src]'))) {
      const ref = el.getAttribute('href') || el.getAttribute('src') || '';
      if (re.test(ref)) found.push(`${el.tagName.toLowerCase()}=${ref}`);
    }

    return found;
  });

  expect(
    tracker.bannedRequests,
    `[${viewport.name} · ${slug}] Peticiones de red hacia dominios prohibidos: ${tracker.bannedRequests.join(', ')}`,
  ).toEqual([]);
  expect(
    bannedDomRefs,
    `[${viewport.name} · ${slug}] Referencias DOM hacia dominios prohibidos: ${bannedDomRefs.join(', ')}`,
  ).toEqual([]);

  // (d) Cero errores de consola ni pageerror no manejados
  expect(
    tracker.consoleErrors,
    `[${viewport.name} · ${slug}] Errores de console.error: ${tracker.consoleErrors.join(' | ')}`,
  ).toEqual([]);
  expect(
    tracker.pageErrors,
    `[${viewport.name} · ${slug}] Errores pageerror no manejados: ${tracker.pageErrors.join(' | ')}`,
  ).toEqual([]);

  // (e) Captura fullPage de evidencia
  ensureScreenshotDir();
  const screenshotPath = path.join(SCREENSHOT_DIR, `${viewport.name}-${slug}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
}

for (const viewport of VIEWPORTS) {
  test.describe(`KAN-32 Auditoría visual E2E — ${viewport.name} (${viewport.width}x${viewport.height})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('1. Home comercial (/) — hero, pilares de confianza y vitrina Ofertas y Precios Bajos', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });

      await expect(page.getByRole('heading', { level: 1, name: 'Botica la Luz' })).toBeVisible();
      await expect(page.locator('img[src*="/images/hero-botica.png"]')).toBeVisible();
      await expect(
        page.getByRole('heading', { name: /Ofertas y Precios Bajos/i }),
      ).toBeVisible();

      await runVisualAuditAndCapture(page, viewport, 'home', tracker);
    });

    test('2. Catálogo (/catalogo) — grilla responsive, chips de filtro y ordenamiento', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/catalogo`, { waitUntil: 'domcontentloaded' });

      await expect(page.locator('#catalog-search')).toBeVisible();
      await expect(page.locator('#catalog-sort')).toBeVisible();
      await expect(page.locator('[data-filter="todos"]')).toBeVisible();

      await page
        .getByText('Cargando catálogo...')
        .waitFor({ state: 'hidden', timeout: 10000 })
        .catch(() => {});

      const expectedCols = viewport.width >= 1280 ? '4' : '1';
      await expect(page.locator('[data-cols]').first()).toHaveAttribute('data-cols', expectedCols);

      await runVisualAuditAndCapture(page, viewport, 'catalogo', tracker);
    });

    test('3. Detalle de producto (/catalogo/productos/2) — ficha clínica e imagen real', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/catalogo/productos/2`, { waitUntil: 'domcontentloaded' });

      await expect(page.locator('main h1')).toBeVisible({ timeout: 10000 });
      await expect(
        page.locator('img[src*="/images/productos/paracetamol-500mg.png"]'),
      ).toBeVisible({ timeout: 10000 });

      await runVisualAuditAndCapture(page, viewport, 'detalle-producto-2', tracker);
    });

    test('4. Carrito (/carrito) + apertura verificada del CartDrawer (Mini-carrito)', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/carrito`, { waitUntil: 'domcontentloaded' });

      await expect(page.getByRole('heading', { level: 1, name: /Carrito/i })).toBeVisible();
      await runVisualAuditAndCapture(page, viewport, 'carrito', tracker);

      // Abrir CartDrawer con el botón oficial "Abrir mini-carrito"
      const openDrawerBtn = page.getByRole('button', { name: 'Abrir mini-carrito' });
      await expect(openDrawerBtn).toBeVisible();
      await openDrawerBtn.click();

      const drawerDialog = page.getByRole('dialog', { name: 'Mini-carrito' });
      await expect(drawerDialog).toBeVisible();

      // Auditar también con el CartDrawer abierto y capturar evidencia
      await runVisualAuditAndCapture(page, viewport, 'carrito-drawer', tracker);

      // Cierre limpio del CartDrawer
      await page.getByRole('button', { name: 'Cerrar mini-carrito' }).click();
      await expect(drawerDialog).toBeHidden();
    });

    test('5. Leer receta OCR (/receta) — formulario de carga y nota LPDP', async ({ page }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/receta`, { waitUntil: 'domcontentloaded' });

      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('input[type="file"]')).toBeAttached();
      await expect(page.getByText(/LPDP/i).first()).toBeVisible();

      await runVisualAuditAndCapture(page, viewport, 'receta', tracker);
    });

    test('6. Iniciar sesión (/login) — Auth Split-Screen en 1440px y vista móvil limpia', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });

      await expect(page.locator('input[type="email"]')).toBeVisible();
      await expect(page.locator('input[type="password"]')).toBeVisible();

      if (viewport.width >= 1024) {
        const brandPanel = page.getByTestId('auth-brand-panel');
        await expect(brandPanel).toBeVisible();
        const box = await brandPanel.boundingBox();
        expect(box && box.width > 0 && box.height > 0).toBe(true);
      }

      await runVisualAuditAndCapture(page, viewport, 'login', tracker);
    });

    test('7. Registro (/registro) — Auth Split-Screen y ayuda neutra anti-enumeración', async ({
      page,
    }) => {
      const tracker = createAuditTracker(page);
      await page.goto(`${BASE_URL}/registro`, { waitUntil: 'domcontentloaded' });

      await expect(page.locator('main input[type="email"]')).toBeVisible();
      await expect(page.locator('main input')).toHaveCount(1);

      if (viewport.width >= 1024) {
        await expect(page.getByTestId('auth-brand-panel')).toBeVisible();
      }

      await runVisualAuditAndCapture(page, viewport, 'registro', tracker);
    });

    test('8. Backoffice Despacho (/backoffice/despacho) — autenticado como admin', async ({
      page,
    }) => {
      await authenticateAsAdmin(page);
      const tracker = createAuditTracker(page);

      await page.goto(`${BASE_URL}/backoffice/despacho`, { waitUntil: 'domcontentloaded' });

      await page
        .getByText('Cargando...')
        .waitFor({ state: 'hidden', timeout: 10000 })
        .catch(() => {});

      await expect(page.locator('main h1')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('#estado')).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/403 Acceso restringido/i)).toHaveCount(0);

      await runVisualAuditAndCapture(page, viewport, 'backoffice-despacho', tracker);
    });

    test('9. Backoffice Reportes (/backoffice/reportes) — autenticado como admin', async ({
      page,
    }) => {
      await authenticateAsAdmin(page);
      const tracker = createAuditTracker(page);

      await page.goto(`${BASE_URL}/backoffice/reportes`, { waitUntil: 'domcontentloaded' });

      await page
        .getByText('Cargando...')
        .waitFor({ state: 'hidden', timeout: 10000 })
        .catch(() => {});

      await expect(page.locator('main h1')).toBeVisible({ timeout: 10000 });
      await expect(
        page.getByText(/Balance de pedidos|Ventas y facturación/i).first(),
      ).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/403 Acceso restringido/i)).toHaveCount(0);

      await runVisualAuditAndCapture(page, viewport, 'backoffice-reportes', tracker);
    });
  });
}
