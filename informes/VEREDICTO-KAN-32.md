# VEREDICTO — KAN-32 [SV2-B4] Bloque 4: Auditoría visual E2E en navegador real Playwright (`375×812` y `1440×900`) y pulido final de píxeles

**Unidad de trabajo:** `KAN-32` (`SV2-B4`, Épica `KAN-28` — Storefront V2)  
**Tipo:** Feature QA E2E Visual + Pulido UI final (Solo Frontend + Configuración Playwright)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-32.md` (`v1.0`, Aprobado bajo pre-aprobación humana Épica `KAN-28`, 2026-12-14)  
**Rama:** `feat/kan-32-auditoria-visual-playwright` (encadenada sobre `feat/kan-31-catalogo-grilla-filtros-toasts` `7972ffe`)  
**Veredicto final:** **🟢 APROBADO** *(1 vuelta de arbitraje / pulido final de píxeles resuelta en DEV)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 949f12a..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `ed8cc8f` | `[DEV]` | DEV | `frontend/package.json`, `frontend/package-lock.json`, `frontend/playwright.config.ts`, `frontend/vite.config.ts`, `informes/DEV-KAN-32.md` | ✅ Sí |
| `095a8f0` | `[TESTER]` | TESTER | `frontend/tests/e2e/storefront-v2-visual.spec.ts`, `informes/TESTER-KAN-32.md` | ✅ Sí |
| `e82bb59` | `[DEV]` | DEV | `frontend/src/pages/Catalogo.module.css`, `frontend/src/pages/OcrReceta.{tsx,module.css}`, `informes/DEV-KAN-32.md` *(Pulido final Vuelta 1)* | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero credenciales hardcodeadas en la suite E2E (`E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` por entorno), cero cambios en `backend/**`, `accesos_user.txt` y `SECURITY-REPORT.md` intactos, y capturas bajo `test-results/` ignoradas por `.gitignore`.

---

## 2. Auditoría visual en navegador real y pulido final ejecutado (Vuelta 1)

1. **Primera corrida en vivo contra `uvicorn` (`127.0.0.1:8000`) + `vite` (`127.0.0.1:5173`):** `16/18 PASS`, **0 overflow horizontal**, **0 imágenes rotas**, **0 peticiones a `placehold.co`/CDNs externos**, **0 `console.error` / `pageerror`**.
2. **2 hallazgos reales detectados (Playwright + inspección visual de screenshots por el LEAD):**
   - **`/receta` (`OcrReceta.tsx` — Tests 5 y 14):** la página no renderizaba `<h1>` dentro de `<main>` (solo `<LeerReceta />` con `<h2>`). Corregido en `e82bb59` agregando encabezado semántico `<h1>Lectura de receta médica (OCR)</h1>` y subtítulo breve en `OcrReceta.tsx` + `OcrReceta.module.css`.
   - **`/catalogo` (`desktop-1440-catalogo.png`, tarjeta *Paracetamol 500mg*):** el badge `"Últimas unidades disponibles (menos de 6 en stock)"` se recortaba contra el borde derecho en la grilla de 4 columnas por `white-space: nowrap`. Corregido en `e82bb59` en `Catalogo.module.css` (`min-width: 0` + wrap limpio dentro de `.stockAlertWrap`).
3. **Re-validación completa tras pulido (`e82bb59`):**
   - `cd frontend && npm test` (Vitest, sin interferencia de `tests/e2e/**`): **29/29 archivos, 224/224 tests PASS**.
   - `cd frontend && npm run build`: **EXIT 0** (`7.78s`).
   - `cd frontend && npm run test:e2e -- --workers=1` en vivo: **18/18 tests PASS** (`1.5m`) en `375×812` y `1440×900`.
   - Inspección visual directa de `desktop-1440-catalogo.png`, `desktop-1440-receta.png` y `mobile-375-receta.png`: badge de stock bajo envuelto limpiamente sin recorte y `/receta` con jerarquía `h1` correcta y balanceada.

---

## 3. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-32.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| Setup Playwright (`@playwright/test@1.66.0`, Chromium `v1259`, `playwright.config.ts`, script `test:e2e`, exclusión `tests/e2e/**` en `vite.config.ts`) | `ed8cc8f` + `npm test` (`29/29` Vitest sin recolectar E2E) + `npm run test:e2e` (`EXIT 0`) | 🟢 |
| Auditoría E2E de las 9 vistas clave (`/`, `/catalogo`, `/catalogo/productos/2`, `/carrito` + `CartDrawer`, `/receta`, `/login`, `/registro`, `/backoffice/despacho`, `/backoffice/reportes`) en `375×812` y `1440×900` | `frontend/tests/e2e/storefront-v2-visual.spec.ts` en vivo: **18/18 PASS** | 🟢 |
| 0 overflow horizontal (`scrollWidth <= innerWidth`), 0 imágenes rotas (`complete && naturalWidth > 0`), 0 `placehold.co`/CDNs, 0 `console.error`/`pageerror` | Verificado automáticamente en los 18 escenarios en navegador real Chromium | 🟢 |
| Inspección visual directa de screenshots y pulido final de píxeles | Revisados por LEAD: `Home`, `Catálogo` (antes y después del fix del badge), `Detalle`, `Carrito + CartDrawer`, `Receta` (`375px` y `1440px`), `Login`, `Backoffice Despacho` y `Backoffice Reportes` | 🟢 |
| Suite completa Vitest + Build de producción | `npm test` (**29/29 archivos, 224/224 tests PASS**) + `npm run build` (**EXIT 0**, `7.78s`) | 🟢 |

---

## 4. `NO VERIFICADO`

- Ninguno dentro del alcance de `KAN-32` (todos los escenarios visuales de `375×812` y `1440×900` se ejecutaron en Chromium real contra FastAPI + MySQL + Vite en vivo).
