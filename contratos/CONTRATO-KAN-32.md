# CONTRATO — KAN-32 [SV2-B4] Bloque 4: Auditoría visual E2E en navegador real Playwright (`375×812` y `1440×900`) y pulido final de píxeles

**Tipo:** Feature QA E2E Visual + Pulido UI final (Solo Frontend + Configuración Playwright)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, pre-aprobación humana Épica `KAN-28` Storefront V2 sobre `ADR-0021` y `ADR-0019`)  
**Origen:** Jira `KAN-32` (`SV2-B4`, Épica `KAN-28`) · `adrs/0021-arquitectura-ui-design-system.md` · `AGENTS.md`  
**Rama:** `feat/kan-32-auditoria-visual-playwright` (encadenada sobre `feat/kan-31-catalogo-grilla-filtros-toasts` `7972ffe`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-32` (`SV2-B4`, Épica `KAN-28`) | Define Bloque 4: suite visual E2E Playwright (`frontend/tests/e2e/storefront-v2-visual.spec.ts` + `frontend/playwright.config.ts`) contra backend + frontend en vivo en `375×812` y `1440×900` cubriendo 9 vistas clave; 0 overflow horizontal, 0 imágenes rotas, 0 `placehold.co`/CDN no autorizado, 0 errores de consola/`pageerror`; pulido final de píxeles si se detecta cualquier detalle. |
| `frontend/package.json`, `frontend/vite.config.ts` y `.gitignore` | Actualmente `@playwright/test` no está instalado en `devDependencies`, `vite.config.ts` requiere excluir `tests/e2e/**` de Vitest, y `test-results/` + `playwright-report/` ya están ignorados en `.gitignore`. |
| `backend/src/modules/despacho/seed.py` y `AGENTS.md` §8 | Prohibido hardcodear credenciales en código o tests; la autenticación `admin` para `/backoffice/despacho` y `/backoffice/reportes` se inyecta exclusivamente por variables de entorno (`E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`). |

---

## Interfaz observable

- **Infraestructura E2E (`DEV`):**
  - `frontend/package.json` (`devDependencies`: `@playwright/test`; script `"test:e2e": "playwright test"`) + `frontend/package-lock.json`
  - `frontend/vite.config.ts` (`test.exclude` excluyendo `tests/e2e/**` para no interferir con `npm test` / Vitest)
  - `frontend/playwright.config.ts` (`testDir: './tests/e2e'`, `use.baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173'`, proyecto `chromium`, salidas en `../test-results/kan-32-playwright`)
- **Suite E2E visual (`TESTER`):**
  - `frontend/tests/e2e/storefront-v2-visual.spec.ts`
- **Pulido final de píxeles (`DEV`, si la auditoría visual detecta desbordes, imágenes rotas, errores de consola o detalles de espaciado/contraste):**
  - Ajustes acotados en `frontend/src/**/*.module.css` / `frontend/src/**/*.tsx` preservando el 100 % de los 224 tests Vitest.

---

## Comportamiento observable

### 1. Cobertura de vistas y viewports (`frontend/tests/e2e/storefront-v2-visual.spec.ts`)

- **Viewports obligatorios:**
  - Móvil: **`375 × 812`** (`mobile-375`)
  - Desktop: **`1440 × 900`** (`desktop-1440`)
- **9 vistas auditadas contra aplicación en vivo (`E2E_BASE_URL`, default `http://127.0.0.1:5173` con proxy `/api` hacia backend `127.0.0.1:8000`):**
  1. `/` — Home comercial (hero `/images/hero-botica.png`, franja de confianza y vitrina `"Ofertas y Precios Bajos"`).
  2. `/catalogo` — Grilla responsive (`1` col en `375px`, `4` cols en `1440px`), chips de filtro rápido, ordenamiento e imágenes locales reales.
  3. `/catalogo/productos/2` — Detalle comercial/clínico con imagen real (`/images/productos/paracetamol-500mg.png`).
  4. `/carrito` — Carrito de compras + apertura verificada del `CartDrawer` (`aria-label="Abrir mini-carrito"`).
  5. `/receta` — Subida de receta OCR y recomendaciones LPDP.
  6. `/login` — Auth Split-Screen en `1440px` (`[data-testid="auth-brand-panel"]` visible en 2 columnas) y 1 columna limpia en `375px`.
  7. `/registro` — Auth Split-Screen y bloque neutro anti-enumeración (`ADR-0017`).
  8. `/backoffice/despacho` — Autenticado como `admin` mediante login real (`POST /api/v1/auth/login` usando `process.env.E2E_ADMIN_EMAIL` y `process.env.E2E_ADMIN_PASSWORD`, sin credenciales hardcodeadas).
  9. `/backoffice/reportes` — Autenticado como `admin` (tarjetas KPI + barras SVG/CSS puro CQRS).

### 2. Aserciones automáticas obligatorias en cada vista y viewport

| Regla | Aserción en Playwright | Origen |
|---|---|---|
| **Cero overflow horizontal** | `document.documentElement.scrollWidth <= window.innerWidth` en `375×812` y `1440×900` | Jira `KAN-32` §2 |
| **Cero imágenes rotas** | Para cada `<img>` visible en el DOM: `img.complete === true && img.naturalWidth > 0` | Jira `KAN-32` §2 |
| **Cero CDNs prohibidos / `placehold.co`** | Ninguna petición de red (`page.on('request')`) ni `<img src>` apunta a `placehold.co`, `fonts.googleapis.com` ni `fonts.gstatic.com` | Jira `KAN-32` §2 · `ADR-0021` |
| **Cero errores de consola y `pageerror`** | `pageerror` count === `0` y `console.error` count === `0` (con backend y frontend corriendo en vivo) | Jira `KAN-32` §2 |
| **Screenshots de evidencia** | Captura `page.screenshot({ path: '../test-results/kan-32-screenshots/{viewport}-{slug}.png', fullPage: true })` (carpeta ya ignorada por `.gitignore`, sin ensuciar Git) | Jira `KAN-32` §1 |

### 3. Reglas de ejecución y pulido final

- `cd frontend && npm test` (Vitest) **NO** debe recolectar ni fallar sobre `tests/e2e/**` y debe mantener **29/29 archivos / 224/224 tests PASS**.
- `cd frontend && npm run build` debe pasar con **EXIT 0**.
- `cd frontend && npm run test:e2e` contra backend (`127.0.0.1:8000`) + frontend (`127.0.0.1:5173`) en vivo debe pasar **100 % en verde** en `375×812` y `1440×900`.
- Si la auditoría visual descubre cualquier overflow, imagen rota, error de consola o detalle fino de espaciado/alineación/contraste, el LEAD arbitra y devuelve al `DEV` para el pulido final de píxeles antes de emitir `VEREDICTO-KAN-32.md`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Configuración Playwright | `frontend/playwright.config.ts` | Jira `KAN-32` §1 |
| Suite E2E visual | `frontend/tests/e2e/storefront-v2-visual.spec.ts` | Jira `KAN-32` §1 |
| Script npm | `"test:e2e": "playwright test"` en `frontend/package.json` | Contrato `KAN-32` |
| Variables de entorno E2E | `E2E_BASE_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` *(cero credenciales hardcodeadas)* | `AGENTS.md` §8 |
| Carpeta temporal de screenshots | `test-results/kan-32-screenshots/` *(ignorada por `.gitignore`)* | `.gitignore:16` |

---

## Pruebas que deben quedar 100 % en verde

```powershell
cd frontend
npm test
npm run build
npm run test:e2e
```

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **DEV** | `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/playwright.config.ts`, *(pulido de píxeles en `frontend/src/**` si la auditoría lo requiere)*, `informes/DEV-KAN-32.md` | `AGENTS.md` |
| **TESTER** | `frontend/tests/e2e/storefront-v2-visual.spec.ts`, `informes/TESTER-KAN-32.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-32.md`, `informes/VEREDICTO-KAN-32.md` | `AGENTS.md` |

> **Exclusiones estrictas:** No tocar `backend/**`, tests Vitest existentes, `accesos_user.txt` ni `SECURITY-REPORT.md`. No commitear screenshots de `test-results/`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial `KAN-32` (`SV2-B4` Bloque 4 — Auditoría visual Playwright + pulido final) | Pre-aprobación humana Épica `KAN-28` (2026-12-14) sobre `ADR-0021` y `ADR-0019` | Usuario humano (2026-12-14) |
