# Informe de Entrega DEV — KAN-32 (SV2-B4 Bloque 4: Configuración Playwright E2E)

- **Unidad:** `KAN-32` (`SV2-B4`, Épica `KAN-28` — Storefront V2)
- **Contrato:** `contratos/CONTRATO-KAN-32.md` v1.0 (Aprobado)
- **Rama:** `feat/kan-32-auditoria-visual-playwright`
- **Rol:** `DEV` (caja negra estricta — sin lectura ni ejecución de `frontend/tests/e2e/storefront-v2-visual.spec.ts`)

---

## 1. Resumen de entregables implementados

### 1.1 Dependencia y script E2E (`frontend/package.json` + `frontend/package-lock.json`)
- Instalado `@playwright/test` (`^1.66.0`) como `devDependency` mediante `npm install -D @playwright/test --no-audit --no-fund` (sin usar `pnpm` ni `npm ci`).
- Agregado el script `"test:e2e": "playwright test"` en `frontend/package.json`.
- Verificado `%LOCALAPPDATA%\ms-playwright`: previamente existía `chromium-1255`, mientras `@playwright/test@1.66.0` requiere `chromium-1259`; instalado el binario compatible mediante `npx playwright install chromium`.

### 1.2 Exclusión de specs E2E en Vitest (`frontend/vite.config.ts`)
- Añadido `exclude: ['**/node_modules/**', '**/dist/**', 'tests/e2e/**']` dentro del bloque `test` de `frontend/vite.config.ts`, evitando que Vitest (`npm test`) recolecte las pruebas Playwright de `tests/e2e/`.

### 1.3 Configuración Playwright (`frontend/playwright.config.ts`)
- Creado `frontend/playwright.config.ts` con:
  - `testDir: './tests/e2e'`
  - `timeout: 45_000`
  - `reporter: 'list'`
  - `outputDir: '../test-results/kan-32-playwright'`
  - `use.baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173'`
  - Proyecto `chromium` (`browserName: 'chromium'`)

---

## 2. Verificaciones ejecutadas

1. **Versión Playwright y navegador Chromium:**
   - `npx playwright --version` → `Version 1.66.0`.
   - `npx playwright install chromium` → Chromium `v1259` (Chrome for Testing + headless shell) instalado en `%LOCALAPPDATA%\ms-playwright`.
2. **Type-check de `playwright.config.ts`:**
   - `tsc --noEmit` sobre `frontend/playwright.config.ts` → **EXIT 0**.
3. **Build de producción (`tsc && vite build`):**
   - `Set-Location frontend; npm run build` → **EXIT 0**.
4. **Cumplimiento de caja negra y propiedad de rutas:**
   - No se leyó, modificó ni ejecutó `frontend/tests/e2e/storefront-v2-visual.spec.ts` ni ningún test existente.
   - No se tocaron `backend/**`, `SECURITY-REPORT.md`, `accesos_user.txt`, `contratos/**`, `docs/**` ni `adrs/**`.

---

## 3. Arbitraje Vuelta 1 y pulido final de píxeles (auditoría Playwright `375×812` y `1440×900`)

1. **Accesibilidad `/receta` (`frontend/src/pages/OcrReceta.tsx` + `OcrReceta.module.css`):**
   - Agregado encabezado semántico de página con `<h1>Lectura de receta médica (OCR)</h1>` y subtítulo breve dentro de `PageMain` antes de `<LeerReceta />`, resolviendo el hallazgo `main h1` en `/receta` sin modificar `LeerReceta.tsx`.
2. **Pulido visual en grilla de 4 columnas (`frontend/src/pages/Catalogo.module.css`):**
   - Añadido `min-width: 0` en `.card` y `.stockAlertWrap` (`max-width: 100%`), y estilizado `.stockAlertWrap > span` con `white-space: normal`, `line-height: 1.3`, `max-width: 100%`, `text-align: left`, `border-radius: var(--radius-md)`, `align-items: flex-start` y `overflow-wrap: anywhere` para que el badge `"Últimas unidades disponibles (menos de 6 en stock)"` envuelva limpiamente sin recortarse contra el borde derecho en desktop `1440px`.
3. **Verificación post-pulido:**
   - `Set-Location frontend; npm run build` → **EXIT 0**.
