# Informe de Entrega — TESTER (KAN-19 / UX-T01 — Pasos 1 y 2)

**Unidad:** `KAN-19` (`UX-T01`) — Fase 0: Fundación Design System, tokens WCAG AA, fuentes self-hosted y App Shells (`StorefrontLayout` + `BackofficeLayout` RBAC)  
**Etapas:**  
- **Paso 1 de 2 (Completado):** Pruebas de caracterización antes del DEV (`frontend/tests/Kan19Caracterizacion.test.tsx`, 12 tests — verificado 100 % en verde por LEAD: `18 passed / 80 passed`).  
- **Paso 2 de 2 (Entregado):** Pruebas observables de caja negra de Fase 0 en paralelo con DEV (`frontend/tests/Kan19Fase0.test.tsx`, 39 tests).  

**Documento base:** `contratos/CONTRATO-KAN-19.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Refactor (UI / Fundación) — `DP-3` aprobada  
**Rama:** `feat/kan-19-fase0-design-system-shells`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código interno en curso del DEV)  

---

## 1. Paso 1 — Fotografía base del "antes" (`Comportamiento que no cambia`)

Archivo: `frontend/tests/Kan19Caracterizacion.test.tsx` (12 tests) + línea base existente (17 archivos / 68 tests).

| Caso del contrato (`Comportamiento que no cambia`) | Archivo y prueba | Resultado base (antes del DEV) |
|---|---|---|
| 22 rutas registradas en `App.tsx` sin renombrar paths | `Kan19Caracterizacion.test.tsx` › `1. Presencia de las 22 rutas...` › `declara exactamente las 22 rutas del contrato sin renombrar paths` | **PASS** |
| Parámetros dinámicos exactos (`:id`, `:numero`) | `Kan19Caracterizacion.test.tsx` › `1. Presencia de las 22 rutas...` › `preserva los nombres exactos de parámetros dinámicos (:id y :numero)` | **PASS** |
| Suite completa de pruebas frontend (`17` archivos / `68` tests) | `cd frontend && npm test` (los 17 archivos existentes) | **PASS** |
| Montaje aislado de páginas sin Shell padre | Suite existente (`frontend/tests/*.test.tsx`, 17 archivos) | **PASS** |
| Firma pública de `useAuthStore` (`accessToken`, `usuario`, `setSession`, `clearSession`) | `Kan19Caracterizacion.test.tsx` › `2. Firma pública de useAuthStore` (3 tests) | **PASS** |
| Exportaciones, rutas `/auth/*` y `ApiError` en `services/auth.ts` | `Kan19Caracterizacion.test.tsx` › `3. Firma pública y manejo de ApiError...` (2 tests) | **PASS** |
| Aislamiento estricto de `/restablecer` (`HU-02` CA-3) — formulario y bloqueo | `Kan19Caracterizacion.test.tsx` › `4. Aislamiento estricto de /restablecer` (2 tests) | **PASS** |
| Flujo `/despacho` para motorizado (`HU-08`) | `frontend/tests/Despacho.test.tsx` (4 tests) | **PASS** |
| Acceso directo a `/salud` sin autenticación (sin `403`) | `Kan19Caracterizacion.test.tsx` › `5. Acceso directo a /salud sin autenticación` (1 test) | **PASS** |
| Único script externo Stripe y cero CDN en `frontend/index.html` | `Kan19Caracterizacion.test.tsx` › `6. frontend/index.html...` (2 tests) | **PASS** |

---

## 2. Paso 2 — Matriz de cobertura de caja negra (`Comportamiento nuevo observable`, `Nombres que no se negocian`, `Mejora medible`)

Archivo: `frontend/tests/Kan19Fase0.test.tsx` (**39 tests** en 8 grupos).

| Grupo / Sección del contrato | Casos cubiertos en `Kan19Fase0.test.tsx` | # Tests |
|---|---|---:|
| **§1 Tokens WCAG AA, `global.css` y `main.tsx`** | 1) `tokens.css` existe y declara en `:root` los 14 tokens de marca/superficies/texto neutro con hex exactos WCAG AA.<br>2) `tokens.css` declara hex semánticos de negocio (§2.3), 4 estados + reclamos (§2.4), feedback (§2.5), tipografía (`--font-sans`, `--font-mono`, `--text-h1`..`--text-kpi`), espaciado (`--space-1`..`--space-12`), radios (`--radius-sm`..`--radius-pill`) y sombras (`--shadow-xs`..`--shadow-md`).<br>3) `global.css` existe y define `:focus-visible` (`2px solid` + `outline-offset: 2px`), `.sr-only`, `@media (prefers-reduced-motion: reduce)` y `.tabular-nums` (`font-variant-numeric: tabular-nums`).<br>4) `main.tsx` importa una única vez `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` (`500` y `600`), `./styles/tokens.css` y `./styles/global.css`. | 4 |
| **§1–§2 Paquetes, cero CDN, cero `import *`, cero `placehold.co`, CSS Modules** | 1) `frontend/package.json` declara `lucide-react`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` y excluye Tailwind, CSS-in-JS y librerías BI (`recharts`, `chart.js`).<br>2) Cero referencias a CDNs externos (`fonts.googleapis.com`, `fonts.gstatic.com`, `fontawesome`, `cdn.jsdelivr.net`, `unpkg.com`, `cdnjs.cloudflare.com`) en `frontend/src/**` y `frontend/index.html`.<br>3) Cero usos de `import *` desde `lucide-react` en `frontend/src/**`.<br>4) Cero ocurrencias de `placehold.co` en todo `frontend/src/**` (`DP-6`).<br>5) Existencia de hojas `*.module.css` en `frontend/src/components/ui/` y `frontend/src/layouts/`. | 5 |
| **§2 Las 8 primitivas UI + `PRODUCT_PLACEHOLDER_URL` (`DP-5`, `DP-6`)** | 1) Barril `frontend/src/components/ui/index.ts` exporta los 9 símbolos públicos exactos.<br>2) `PRODUCT_PLACEHOLDER_URL`: string SVG local o `data:image/svg+xml`, sin `http(s)://` ni `placehold.co`.<br>3) `Button`: `type="button"` por defecto, variantes `primary`/`secondary`/`danger-subtle`/`ghost`, `disabled`, `onClick`, clase CSS Module.<br>4) `Badge`: las 15 variantes semánticas del contrato, texto explícito y `<svg aria-hidden="true">`.<br>5) `AlertBanner`: `role="alert"` en `error`, `role="status"` en `success`/`warning`/`info`, `title` opcional, override de `role`, `<svg aria-hidden="true">`.<br>6) `Input`: `<label htmlFor={id}>` ↔ `<input id={id}>`, `helperText`, y con `error` → `aria-invalid="true"`, `aria-describedby` y `role="alert"`.<br>7) `Card`: clase CSS Module y `as` (`div`, `section`, `article`).<br>8) `ModalDialog`: oculto con `open=false`; `role="dialog"` + `aria-modal="true"` + nombre accesible con `open=true`; cierre con `Escape`.<br>9) `DataTable`: `<table>` semántica con `<thead>`/`<tbody>`.<br>10) `MetricCard`: `label`, `value` y `descriptor` opcional. | 10 |
| **§3 Feature flag `VITE_ENABLE_RECLAMOS` (`config/features.ts` + `Despacho`)** | 1) `isReclamosEnabled()` retorna `false` por defecto (`""`, `"false"`, `"yes"`) y `true` únicamente con `"true"`.<br>2) En `/despacho` (`rol: 'motorizado'`), oculta `"Validación física en campo"` (`<InspeccionCampo />`) con `VITE_ENABLE_RECLAMOS=false` y la muestra con `VITE_ENABLE_RECLAMOS=true`. | 2 |
| **§4 `StorefrontLayout` y Modo Auth Aislado (`/restablecer`)** | 1) Modo estándar `guest`: skip link `<a href="#main-content">Saltar al contenido principal</a>`, marca `"Botica la Luz"` (`/`), `<nav aria-label="Navegación principal">` (`"Catálogo"`, `"Leer receta"`), contador `"Carrito: 2"` con `aria-live="polite"`, `"Iniciar sesión"`, `"Registrarme"`, sin `"Mis reclamos"`, drawer móvil (`aria-expanded` + `Escape`) y `<footer>`.<br>2) Fallback contador carrito (`DP-4b`): error `500` en `GET /api/v1/carrito` muestra `"Carrito: 0"` sin bloquear.<br>3) `cliente` autenticado: `usuario.email`, `"Cerrar sesión"` (`clearSession()`), `"Mis reclamos"` (`/reclamos`) solo si `VITE_ENABLE_RECLAMOS=true`, sin `"Panel operativo"`.<br>4) Roles operativos (`admin`/`supervisor` → `/backoffice/reportes`; `motorizado` → `/despacho`): muestran `"Panel operativo"` y NO muestran `"Mis reclamos"`.<br>5) Modo enfocado `/checkout`: marca `"Botica la Luz"`, `"Volver al carrito"` (`/carrito`), indicador Stripe, sin `nav[aria-label="Navegación principal"]`.<br>6) Auth Aislado `/restablecer`: marca textual `"Botica la Luz"`, `<main id="main-content">`, sin `<nav>` ni enlaces hacia tienda. | 6 |
| **§5 `BackofficeLayout` RBAC estricto y `/salud` (`DP-4a`)** | 1) `admin` en `/backoffice/reportes`: `"Despacho"`, `"Inventario"`, `"Reportes"`, `"Estado del sistema"`, `"Ver tienda pública"`, **sin** `"Hoja de ruta"` (`DT-07.2`), `"Reclamos"` condicionado a flag, topbar con email/rol/`"Cerrar sesión"` y drawer móvil (`aria-expanded` + `Escape`).<br>2) `admin` en `/despacho` → `403 Acceso restringido` (`role="alert"`) + enlace `/backoffice/reportes`.<br>3) `supervisor`: solo `"Reportes"`, `"Estado del sistema"` y `"Ver tienda pública"`; `403` + `/backoffice/reportes` en `/backoffice/despacho`, `/backoffice/inventario`, `/backoffice/reclamos` y `/despacho`.<br>4) `motorizado`: solo `"Hoja de ruta"` (`/despacho`) y `"Ver tienda pública"` (`/`), sin `/backoffice/*` ni `/salud`; `403` + `/despacho` en `/backoffice/*`.<br>5) `guest` y `cliente` en `/backoffice/reportes` y `/despacho`: `403 Acceso restringido` + enlace `/login` (`guest`) o `/catalogo` (`cliente`).<br>6) `/salud` (`DP-4a`): dentro de `BackofficeLayout` para `admin`; standalone sin `403` ni sidebar Backoffice para `guest`, `cliente` y `motorizado`. | 6 |
| **§6 Hidratación `GET /api/v1/auth/me`** | 1) Sin token: no llama `/api/v1/auth/me`, `usuario: null`.<br>2) Token válido (`200 OK`): envía `Authorization: Bearer <token>`, hidrata `useAuthStore` y evita `403` prematuro en `/backoffice/reportes` mientras resuelve.<br>3) Token inválido/expirado (`401`): ejecuta `clearSession()` y limpia `localStorage`.<br>4) Error de red: termina hidratación sin romper el árbol (`usuario: null`). | 4 |
| **§7 `React.lazy` + `<Suspense>` y cero `<main>` anidados** | 1) `App.tsx` usa `lazy()` (`React.lazy`) para las 7 vistas de Backoffice/operación (`BackofficeDespacho`, `BackofficeInventario`, `ProductoForm`, `BackofficeReclamos`, `BackofficeReportes`, `Despacho`, `HealthStatus`) y `<Suspense>` con `role="status"`.<br>2) En 12 escenarios cubriendo todos los Shells (`/`, `/catalogo`, `/carrito`, `/login`, `/checkout`, `/restablecer`, `/salud` guest, `/salud` admin, `/backoffice/reportes`, `/backoffice/inventario`, `/backoffice/despacho`, `/despacho`): `querySelectorAll('main').length === 1` (`<= 1` en `/salud` standalone) y `querySelector('main main') === null`. | 2 |

---

## 3. Cómo se corren las pruebas

Suite completa del proyecto (17 archivos base + caracterización + Fase 0 = 19 archivos / 119 tests):

```powershell
cd frontend
npm test
```

Por etapa:

```powershell
cd frontend
npx vitest run tests/Kan19Caracterizacion.test.tsx
npx vitest run tests/Kan19Fase0.test.tsx
```

---

## 4. Evidencia de ejecución

### 4.1 Paso 1 — Caracterización en verde (antes del DEV, commit `ca6da57`)

```text
> frontend@0.1.0 test
> vitest run --maxWorkers=2

 Test Files  18 passed (18)
      Tests  80 passed (80)
   Duration  40.74s
```

### 4.2 Paso 2 — Validación de compilación y recolección de `Kan19Fase0.test.tsx` (en paralelo con DEV)

```text
cd frontend
npx vitest run tests/Kan19Fase0.test.tsx

 Test Files  1 failed (1)
      Tests  21 failed | 18 passed (39)
   Duration  19.41s
```

> **Nota (`PLAYBOOK-TESTER.md`):** Corrida previa al cierre del DEV; las 21 fallas correspondían a partes todavía en construcción.

### 4.3 Arbitraje — Vuelta 1 (corrección de prueba y corrida completa 100 % en verde)

- **Hallazgo arbitrado por LEAD:** En `frontend/tests/Kan19Fase0.test.tsx` (grupo 4, caso `/despacho` con `VITE_ENABLE_RECLAMOS=false`), `screen.queryByText(/pendientes|hoja de ruta|despacho/i)` lanzó `TestingLibraryElementError: Found multiple elements` porque la pantalla renderiza múltiples encabezados/mensajes legítimos que coinciden con el patrón.
- **Corrección aplicada (solo en la prueba, sin leer ni tocar código del DEV):** reemplazada la aserción de sincronización por `expect(screen.queryAllByText(/pendientes|hoja de ruta|despacho/i).length).toBeGreaterThan(0)`, manteniendo intactas las aserciones de ocultamiento/visibilidad de `"Validación física en campo"` (`<InspeccionCampo />`) según `VITE_ENABLE_RECLAMOS`.
- **Evidencia de ejecución completa (`cd frontend && npm test`):**

```text
> frontend@0.1.0 test
> vitest run --maxWorkers=2

 ✓ tests/Kan19Fase0.test.tsx (39 tests) 1730ms
 ✓ tests/DetalleProducto.test.tsx (6 tests) 650ms
 ✓ tests/Checkout.test.tsx (4 tests) 1041ms
 ✓ tests/Receta.test.tsx (5 tests) 11080ms
 ✓ tests/Despacho.test.tsx (4 tests) 530ms
 ✓ tests/Reclamos.test.tsx (5 tests) 626ms
 ✓ tests/Carrito.test.tsx (5 tests) 793ms
 ✓ tests/Catalogo.test.tsx (7 tests) 664ms
 ✓ tests/InventarioContingencia.test.tsx (5 tests) 601ms
 ✓ tests/BackofficeDespacho.test.tsx (4 tests) 453ms
 ✓ tests/ReportesBackoffice.test.tsx (4 tests) 420ms
 ✓ tests/Login.test.tsx (3 tests) 275ms
 ✓ tests/Kan19Caracterizacion.test.tsx (12 tests) 334ms
 ✓ tests/Restablecer.test.tsx (3 tests) 257ms
 ✓ tests/Recuperar.test.tsx (2 tests) 180ms
 ✓ tests/Registro.test.tsx (3 tests) 214ms
 ✓ tests/Activacion.test.tsx (3 tests) 324ms
 ✓ tests/HU02Login.test.tsx (1 test) 202ms
 ✓ tests/HealthStatus.test.tsx (4 tests) 182ms

 Test Files  19 passed (19)
      Tests  119 passed (119)
   Duration  35.66s
```

---

## 5. `NO VERIFICADO` y supuestos de caja negra

- **`NO VERIFICADO` en pruebas automatizadas de Vitest/jsdom:**
  - Generación física de archivos `.woff2` y múltiples chunks JS separados en `frontend/dist/assets/` tras `npm run build` (requiere ejecución de build en `veredicto`: `cd frontend && npm run build`).
  - Auditoría de dependencias `npm audit --audit-level=high` tras la instalación de los 3 paquetes nuevos (se verifica con comando en `veredicto`: `cd frontend && npm audit --audit-level=high`).
  - Reglas de tamaño táctil computado (`44px`) en viewport móvil `375px` y scroll horizontal visual real en navegador (`jsdom` no calcula layout CSS de CSS Modules).
- **Supuestos de interfaz no fijados literalmente en el contrato (documentados para `veredicto`):**
  1. `DataTable`: el contrato no nombra props `columns`/`rows`; se prueba como contenedor semántico envolviendo `<thead>` y `<tbody>` vía `children`.
  2. Tokens semánticos §2.3–§2.5 en `tokens.css`: dado que los nombres exactos de variables para negocio/estados/feedback no están en *Nombres que no se negocian*, se validan por presencia de sus valores hex exactos WCAG AA de `DESIGN-SYSTEM.md` §2.3–§2.5; los tokens listados en *Nombres que no se negocian* sí se validan por nombre y valor exactos.
  3. `--space-1`..`--space-12`: se aceptan tanto equivalentes en `px` (`4px`..`48px`) como en `rem` (`0.25rem`..`3rem`) según `DESIGN-SYSTEM.md` §4.1.
  4. `PRODUCT_PLACEHOLDER_URL`: se acepta tanto `data:image/svg+xml,...` como ruta local `.svg` empaquetada por Vite, siempre sin `http(s)://` ni `placehold.co`.

---

## 6. Alcance respetado

- Rutas creadas/actualizadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan19Caracterizacion.test.tsx` (Paso 1)
  - `frontend/tests/Kan19Fase0.test.tsx` (Paso 2)
  - `informes/TESTER-KAN-19.md` (Pasos 1 y 2)
- No se leyó ni modificó código en curso del DEV (`frontend/src/**`), ni `frontend/package.json`, `frontend/package-lock.json`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
