# Informe de Entrega — TESTER (KAN-32 / SV2-B4)

**Unidad:** `KAN-32` (`SV2-B4`, Épica `KAN-28` — Storefront V2) — Bloque 4: Suite visual E2E en navegador real Playwright (`375×812` y `1440×900`)  
**Documento base:** `contratos/CONTRATO-KAN-32.md` (v1.0, Aprobado 2026-12-14)  
**Tipo de tarea:** Feature QA E2E Visual (Solo Frontend, en caja negra estricta)  
**Rama:** `feat/kan-32-auditoria-visual-playwright`  
**Autor:** Agente TESTER (caja negra estricta contra `CONTRATO-KAN-32.md` v1.0)  

---

## 1. Matriz de cobertura (`frontend/tests/e2e/storefront-v2-visual.spec.ts` — 18 tests: 9 vistas × 2 viewports)

**Viewports cubiertos:**
- `mobile-375`: `375 × 812`
- `desktop-1440`: `1440 × 900`

**Aserciones automáticas aplicadas en cada una de las 9 vistas y ambos viewports:**
- **(a) Cero overflow horizontal:** `document.documentElement.scrollWidth <= window.innerWidth`
- **(b) Cero imágenes rotas:** todo `<img>` visible/renderizado cumple `complete === true && naturalWidth > 0` (incluye disparo natural de carga lazy previa verificación)
- **(c) Cero CDNs prohibidos / `placehold.co`:** ninguna petición de red (`page.on('request')`) ni atributo DOM (`img[src]`, `img[srcset]`, `link[href]`, `script[src]`) apunta a `placehold.co`, `fonts.googleapis.com` ni `fonts.gstatic.com`
- **(d) Cero errores de consola y `pageerror`:** `console.error` count === `0` y `pageerror` count === `0`
- **(e) Captura de evidencia `fullPage`:** `../test-results/kan-32-screenshots/{viewport}-{slug}.png` (creando el directorio con `fs.mkdirSync(..., { recursive: true })`, ignorado en `.gitignore`)

| # | Vista | Slug de captura | Verificaciones específicas adicionales | Viewports | Estado |
|---|---|---|---|---|---|
| 1 | `/` | `{vp}-home.png` | `<h1>Botica la Luz</h1>`, hero `/images/hero-botica.png`, sección `"Ofertas y Precios Bajos"` | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 2 | `/catalogo` | `{vp}-catalogo.png` | `#catalog-search`, `#catalog-sort`, `[data-filter="todos"]`, `[data-cols="1"]` en `375px` y `[data-cols="4"]` en `1440px` | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 3 | `/catalogo/productos/2` | `{vp}-detalle-producto-2.png` | `main h1` visible e imagen local `/images/productos/paracetamol-500mg.png` | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 4 | `/carrito` (+ `CartDrawer`) | `{vp}-carrito.png`, `{vp}-carrito-drawer.png` | Auditoría en `/carrito` + clic en botón `"Abrir mini-carrito"`, diálogo `role="dialog"` `"Mini-carrito"` visible, auditoría y captura con drawer abierto, cierre limpio con `"Cerrar mini-carrito"` | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 5 | `/receta` | `{vp}-receta.png` | `main h1`, `input[type="file"]` adjunto y nota `LPDP` visible | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 6 | `/login` | `{vp}-login.png` | Inputs `email`/`password`; en `1440px` verifica `[data-testid="auth-brand-panel"]` visible con dimensiones `> 0` | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 7 | `/registro` | `{vp}-registro.png` | Exactamente `1` `<input>` (`email`) en `<main>`; en `1440px` verifica `[data-testid="auth-brand-panel"]` visible | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 8 | `/backoffice/despacho` | `{vp}-backoffice-despacho.png` | Autenticación `admin` vía `POST /api/v1/auth/login` leyendo exclusivamente `E2E_ADMIN_EMAIL` y `E2E_ADMIN_PASSWORD` (fallo explícito si faltan); ausencia de `403 Acceso restringido`, `main h1` y `#estado` visibles | `375×812`, `1440×900` | Recolectada (`--list` PASS) |
| 9 | `/backoffice/reportes` | `{vp}-backoffice-reportes.png` | Autenticación `admin` con variables de entorno (cero credenciales hardcodeadas); ausencia de `403 Acceso restringido`, `main h1` y KPIs/reportes visibles | `375×812`, `1440×900` | Recolectada (`--list` PASS) |

---

## 2. Cómo se corren las pruebas

### Descubrimiento / validación sintáctica Playwright

```powershell
cd frontend
npx playwright test --list tests/e2e/storefront-v2-visual.spec.ts
```

### Ejecución E2E en navegador real (con backend `127.0.0.1:8000` y frontend `127.0.0.1:5173` levantados en vivo)

```powershell
cd frontend
$env:E2E_BASE_URL = "http://127.0.0.1:5173"
$env:E2E_ADMIN_EMAIL = "<correo-admin-seed>"
$env:E2E_ADMIN_PASSWORD = "<password-admin-seed>"
npx playwright test tests/e2e/storefront-v2-visual.spec.ts
```

*(O bien `npm run test:e2e` desde `frontend/` una vez configurado el script oficial.)*

### No-regresión unitaria / integración Vitest

```powershell
cd frontend
npm test
```

---

## 3. Evidencia de compilación, descubrimiento Playwright y no-regresión Vitest

### 3.1 Descubrimiento de la suite Playwright (`18 tests`)

```text
cd frontend
npx playwright test --list tests/e2e/storefront-v2-visual.spec.ts

Listing tests:
  [chromium] › storefront-v2-visual.spec.ts › KAN-32 Auditoría visual E2E — mobile-375 (375x812) › 1. Home comercial (/) ...
  ... (9 vistas en mobile-375) ...
  [chromium] › storefront-v2-visual.spec.ts › KAN-32 Auditoría visual E2E — desktop-1440 (1440x900) › 1. Home comercial (/) ...
  ... (9 vistas en desktop-1440) ...
Total: 18 tests in 1 file
PW_EXIT=0
```

### 3.2 Suite completa Vitest (sin interferencia de `tests/e2e/**`)

```text
cd frontend
npm test

 Test Files  29 passed (29)
      Tests  224 passed (224)
   Duration  84.14s
VITEST_EXIT=0
```

---

## 4. `NO VERIFICADO`

- Ejecución viva de `npx playwright test tests/e2e/storefront-v2-visual.spec.ts` contra backend (`127.0.0.1:8000`) + frontend (`127.0.0.1:5173`) levantados con credenciales `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` e inspección visual de los PNG generados en `test-results/kan-32-screenshots/`: corresponde al `veredicto` del LEAD una vez integradas la entrega del DEV y los servidores en vivo.
- `cd frontend && npm run build`: corresponde al `veredicto` del LEAD.

---

## 5. Alcance y seguridad respetados

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/e2e/storefront-v2-visual.spec.ts`
  - `informes/TESTER-KAN-32.md`
- **Cero credenciales hardcodeadas** (`AGENTS.md` §8): la autenticación de backoffice lee exclusivamente `process.env.E2E_ADMIN_EMAIL` y `process.env.E2E_ADMIN_PASSWORD`, fallando con error explícito si faltan.
- No se modificaron archivos del DEV (`frontend/src/**`, `frontend/package.json`, `frontend/vite.config.ts`, `frontend/playwright.config.ts`), `backend/**`, tests existentes, `accesos_user.txt`, `SECURITY-REPORT.md` ni `test-results/`.
- No se realizó `push` ni `merge`.
