# CONTRATO — KAN-19 [UX-T01] Fase 0: Fundación Design System, tokens WCAG AA, fuentes self-hosted y App Shells (`StorefrontLayout` + `BackofficeLayout` RBAC)

**Tipo:** Refactor (UI / Fundación)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, usuario humano — Gate Humano `DP-1`..`DP-6`, `DP-2` Opción A)  
**Origen:** Jira `KAN-19` (`UX-T01`, Épica `KAN-18`) · `adrs/0021-arquitectura-ui-design-system.md` (Aceptado, 13/12/2026)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-19` (`UX-T01`, padre `KAN-18`) | Alcance y criterio de salida de Fase 0: tokens WCAG AA, `global.css`, CSS Modules, `lucide-react`, fuentes `@fontsource` self-hosted, 8 primitivas UI + placeholder SVG local, `StorefrontLayout`, `BackofficeLayout` RBAC, `VITE_ENABLE_RECLAMOS=false`, `React.lazy` + `<Suspense>` en `App.tsx`, cero `<main>` anidados e hidratación `GET /api/v1/auth/me`. |
| `AGENTS.md` (§3, §4, §6, §7, §8, Propiedad de rutas, Regla de estados) | Stack React 18 / Vite / IIS 10 LAN protegida (sin CDN), límites estrictos de rutas `TESTER` vs `DEV`, flujo de estados Jira/PR. |
| `adrs/0021-arquitectura-ui-design-system.md` (Aceptado) | Reglas vinculantes: CSS Modules + `tokens.css`/`global.css`, `lucide-react` nominal (`strokeWidth={1.75}`, `aria-hidden="true"`), `@fontsource-variable/inter` + `@fontsource/jetbrains-mono` subset `latin` sin CDN, placeholder SVG local, 2 App Shells + Auth Aislado, `React.lazy` + `<Suspense>`, hidratación `GET /api/v1/auth/me`. |
| `docs/ux/DESIGN-SYSTEM.md` (v1.0) | Valores exactos de tokens cromáticos WCAG 2.1 AA (§2), tipografía y `tabular-nums` (§3), espaciado/radios/sombras/breakpoints (§4), catálogo de primitivas (§5) y estándar de accesibilidad (§7). |
| `docs/ux/ARQUITECTURA-NAVEGACION.md` (v1.0) | Estructura de `StorefrontLayout` (§2.1), `BackofficeLayout` (§2.2), mapa de las 22 rutas (§3), aislamiento estricto de `/restablecer`, modo enfocado de `/checkout` y compatibilidad de landmarks con montaje aislado (§4.5). |
| `docs/pm/EVALUACION-UX-ALCANCE.md` (Aprobado, 13/12/2026) | Ratificación de Hallazgo #1 Opción A (`supervisor` solo `/backoffice/reportes`), Hallazgo #3 Opción A (`VITE_ENABLE_RECLAMOS=false` por defecto) y plan Fase 0 (§4.2). |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (Aprobado, 13/12/2026) | Ratificación de `DT-01`–`DT-08`, `/despacho` exclusivo de `motorizado` en `BackofficeLayout` (`DT-07.2`), `isReclamosEnabled()` (§2.2 Hallazgo #3), hidratación `useAuthStore` vía `GET /api/v1/auth/me` (§2.1 `#1`) y code-splitting `React.lazy` (§3.2). |
| `frontend/src/App.tsx`, `frontend/src/main.tsx`, `frontend/index.html`, `frontend/package.json` | Estado base real: 22 rutas registradas (`App.tsx:40-64`), sin hojas CSS en `main.tsx:1-9`, dependencias actuales (`React 18.3.1`, `Vite 7.3.1`, `Vitest 5.1.2`), script único permitido de Stripe en `index.html:8`. |
| `frontend/src/store/useAuthStore.ts`, `frontend/src/services/auth.ts`, `backend/src/modules/auth/router.py:108-115`, `backend/src/modules/auth/schemas.py:70-76` | Firma vigente de `useAuthStore` (`accessToken`, `usuario`, `setSession`, `clearSession`) y contrato real de `GET /api/v1/auth/me` (`200 OK` → `{ id, email, rol, estado }`; `401` si token inválido/expirado). |
| `frontend/src/pages/*.tsx` y `frontend/tests/*.test.tsx` (17 archivos, 68 tests) | Evidencia actual: 20 páginas con `<main>` propio, 3 ocurrencias de `https://placehold.co` (`Catalogo.tsx:119`, `Carrito.tsx:48`, `DetalleProducto.tsx:60`), `<InspeccionCampo />` en `Despacho.tsx:165` y línea base verificada (`17 passed / 68 passed`). |
| `.github/workflows/ci.yml:82-107` | Comandos oficiales de CI frontend: `npm ci`, `npm test`, `npm run build`, `npm audit --audit-level=high` sobre `frontend/package-lock.json`. |

---

## Alcance

| Dentro (el DEV puede crear o modificar) | Fuera (no se toca en `KAN-19`) |
|---|---|
| `frontend/package.json` y `frontend/package-lock.json` *(DP-1)*: añadir `lucide-react`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` | `backend/**` (cero cambios de backend; `GET /api/v1/auth/me` ya existe) |
| `frontend/src/styles/tokens.css`, `frontend/src/styles/global.css`, y `frontend/src/main.tsx` (import único de fuentes `latin`, `tokens.css` y `global.css`) | `backend/web.config`, `frontend/web.config` y fix del verbo `PATCH` (corresponden a `KAN-27`) |
| `frontend/src/components/ui/**` (8 primitivas UI + `*.module.css` + placeholder SVG local + barril `index.ts`) *(DP-5)* | Rediseño visual/funcional de pantallas individuales de `HU-01`..`HU-11` (`KAN-20`..`KAN-26`) |
| `frontend/src/layouts/StorefrontLayout.tsx`, `frontend/src/layouts/BackofficeLayout.tsx`, modo Auth Aislado y sus `*.module.css` *(DP-5)* | Virtualización dinámica `measureElement` en `Catalogo.tsx` (`KAN-21`), CTA unificado en `Carrito.tsx` (`KAN-22`), redirección post-login por rol (`KAN-20`), manejo `429` en `Checkout.tsx` (`KAN-22`), selector OCR (`KAN-24`), dropdowns despacho (`KAN-25`) |
| `frontend/src/config/features.ts` (`isReclamosEnabled()` con `VITE_ENABLE_RECLAMOS=false` por defecto) *(DP-5)* | Activación o rediseño de `HU-09` Reclamos (Fase 4 diferida) |
| `frontend/src/services/auth.ts` (añadir `obtenerPerfil` para `GET /api/v1/auth/me`) y `frontend/src/store/useAuthStore.ts` (soporte de hidratación sin romper firma existente) | Tailwind CSS, CSS-in-JS (`styled-components`/Emotion), `recharts` o cualquier librería BI/charting |
| `frontend/src/App.tsx`: envolver las 22 rutas en sus Shells (`StorefrontLayout`, `BackofficeLayout`, Auth Aislado), `React.lazy` + `<Suspense>` para vistas de Backoffice/Operación, e hidratación de sesión al montar | Enlaces a CDNs externos (Google Fonts, icon fonts, `placehold.co`); no tocar `https://js.stripe.com/v3/` en `frontend/index.html:8` |
| Ajustes mínimos en páginas existentes **exclusivamente** para: (a) evitar `<main>` anidados al montarse dentro de un Shell preservando montaje aislado en tests; (b) reemplazar las 3 URLs `placehold.co` (`Catalogo.tsx:119`, `Carrito.tsx:48`, `DetalleProducto.tsx:60`) por el placeholder SVG local *(DP-6)*; (c) condicionar `<InspeccionCampo />` en `Despacho.tsx:165` a `isReclamosEnabled()` | Cambios de lógica de negocio, contratos HTTP existentes o textos verificados por la suite actual de 17 archivos en `frontend/tests/` |

---

## Interfaz observable

- **Estilos globales y tokens CSS:** `frontend/src/styles/tokens.css`, `frontend/src/styles/global.css`, importados una única vez en `frontend/src/main.tsx`.
- **Primitivas UI públicas:** `frontend/src/components/ui/index.ts` exportando `Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard` y `PRODUCT_PLACEHOLDER_URL` *(DP-5)*.
- **App Shells y configuración:** `frontend/src/layouts/StorefrontLayout.tsx`, `frontend/src/layouts/BackofficeLayout.tsx`, `frontend/src/config/features.ts` (`isReclamosEnabled`), y aplicación raíz `frontend/src/App.tsx` (22 rutas).
- **Variable de entorno cliente:** `VITE_ENABLE_RECLAMOS` (`'true'` habilita entradas de reclamos; cualquier otro valor o ausencia = `false`).
- **Consumo HTTP existente (sin cambios de contrato backend):**
  - `GET /api/v1/auth/me` con header `Authorization: Bearer <token>` (solo cuando existe `access_token` en `localStorage` y `usuario === null`).
  - `GET /api/v1/carrito` (query compartida `['carrito']`) para el contador global del carrito en `StorefrontLayout`.

---

## Comportamiento que no cambia

| Caso | Entrada | Respuesta actual | Se conserva aunque sea raro | Origen |
|---|---|---|---|---|
| 22 rutas registradas en `App.tsx` | Navegación a cualquiera de las 22 rutas exactas (`/`, `/catalogo`, `/catalogo/productos/:id`, `/carrito`, `/receta`, `/checkout`, `/pedidos/:numero`, `/reclamos`, `/reclamos/nuevo`, `/registro`, `/activar`, `/login`, `/recuperar`, `/restablecer`, `/backoffice/despacho`, `/despacho`, `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reclamos`, `/backoffice/reportes`, `/salud`) | Todas las 22 rutas están definidas sin renombrar paths ni parámetros (`:id`, `:numero`) | — | `frontend/src/App.tsx:40-64`, `ARQUITECTURA-NAVEGACION.md:159-184` |
| Suite completa de pruebas frontend | `cd frontend && npm test` (`vitest run --maxWorkers=2`) | **17 archivos passed (17), 68 tests passed (68)** | — | Verificado en baseline (`frontend/tests/*.test.tsx`) |
| Montaje aislado de cualquier página en tests | `<MemoryRouter><Pagina /></MemoryRouter>` (sin Shell padre) | Renderiza y supera todas sus aserciones ARIA, textos y mocks existentes | — | `ARQUITECTURA-NAVEGACION.md:198-199`, `frontend/tests/*.test.tsx` |
| Firma pública de `useAuthStore` | `useAuthStore.getState().setSession(token, usuario)` y `clearSession()` | Persiste/elimina `access_token` en `localStorage` y actualiza `accessToken` y `usuario` | Sí (`localStorage` se conserva hasta remediación `S-13`) | `frontend/src/store/useAuthStore.ts:4-22`, `ADR-0021:46` |
| Funciones existentes en `services/auth.ts` | `solicitarRegistro`, `activarCuenta`, `login`, `solicitarRecuperacion`, `restablecerContrasena`, `ApiError`, `UsuarioPublico` | Mantienen firmas, rutas `/auth/*` y manejo de `ApiError` intactos | — | `frontend/src/services/auth.ts:1-94` |
| Aislamiento estricto de `/restablecer` (`HU-02` CA-3) | Acceso a `/restablecer?token=...` | Renderiza formulario de restablecimiento (o bloqueo con `"Solicitar nuevo enlace"` hacia `/recuperar`) **sin** enlaces de navegación hacia la tienda | — | `Restablecer.test.tsx:35-100`, `ARQUITECTURA-NAVEGACION.md:99,176` |
| Flujo `/despacho` para motorizado (`HU-08`) | Render de `<Despacho />` con `rol: 'motorizado'` | Mantiene pendientes FIFO, `Auto-asignar`, `Mis pedidos`, transiciones `En camino`/`Entregado` y `Ver historial` | — | `Despacho.test.tsx:1-264`, `EVALUACION-ARCH-REDISENO-UX.md:252` |
| Acceso directo a `/salud` | Visita directa a `/salud` sin autenticación | Muestra estado global, MySQL, RabbitMQ y botón `"Actualizar Estado"` sin bloquear con 403 | Sí | `HealthStatus.test.tsx:23-148`, `ARQUITECTURA-NAVEGACION.md:150,184` |
| Único script externo en `frontend/index.html` | Lectura de `frontend/index.html` | Conserva `<script src="https://js.stripe.com/v3/"></script>` y no agrega CDNs de fuentes/íconos | — | `frontend/index.html:8`, `ADR-0019`, `ADR-0021:40` |

> Los valores exactos del comportamiento actual los confirma el `TESTER` al fotografiar el sistema actual con las pruebas de caracterización antes de invocar al `DEV`.

---

## Comportamiento nuevo observable (Fundación Fase 0)

### 1. Tokens CSS WCAG 2.1 AA y hoja global (`ADR-0021` §1, `DESIGN-SYSTEM.md` §2–§4, §7)
- `frontend/src/styles/tokens.css` declara bajo `:root` los tokens exactos de `DESIGN-SYSTEM.md` §2–§4:
  - **Marca y superficies:** `--color-brand-primary: #0F766E`, `--color-brand-primary-hover: #115E59`, `--color-brand-primary-subtle: #F0FDFA`, `--color-brand-accent: #0284C7`, `--color-brand-accent-text: #0369A1`, `--color-bg-canvas: #F8FAFC`, `--color-bg-surface: #FFFFFF`, `--color-bg-subtle: #F1F5F9`, `--color-border-default: #E2E8F0`, `--color-border-strong: #94A3B8`.
  - **Texto neutro:** `--color-text-primary: #0F172A`, `--color-text-secondary: #334155`, `--color-text-muted: #475569`, `--color-text-inverse: #FFFFFF`.
  - **Semánticos de negocio (§2.3), 4 estados de pedido + reclamos (§2.4) y feedback (§2.5)** con los valores hex exactos de `DESIGN-SYSTEM.md`.
  - **Tipografía (§3):** `--font-sans` (`'Inter Variable', 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`), `--font-mono` (`'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`) y escala responsive `--text-h1`, `--text-h2`, `--text-h3`, `--text-body`, `--text-body-sm`, `--text-caption`, `--text-price-lg`, `--text-kpi`.
  - **Espaciado, radios y sombras (§4):** `--space-1` (`4px`) a `--space-12` (`48px`), `--radius-sm` (`6px`), `--radius-md` (`10px`), `--radius-lg` (`14px`), `--radius-pill` (`9999px`), `--shadow-xs`, `--shadow-sm`, `--shadow-md`.
- `frontend/src/styles/global.css` define: `:focus-visible` visible (`2px solid var(--color-brand-accent)`, `outline-offset: 2px`), `.sr-only` (con foco visible para skip link), `@media (prefers-reduced-motion: reduce)` y `.tabular-nums` (`font-variant-numeric: tabular-nums`).
- `frontend/src/main.tsx` importa una única vez los CSS self-hosted de `@fontsource-variable/inter` (subset `latin`), `@fontsource/jetbrains-mono` (subset `latin`, pesos `500` y `600`), `./styles/tokens.css` y `./styles/global.css`.

### 2. Primitivas UI reutilizables y Placeholder SVG local (`ADR-0021` §1–§2, §5; `DESIGN-SYSTEM.md` §5; `DP-5`; `DP-6`)

| Primitiva | Comportamiento observable obligatorio | Origen |
|---|---|---|
| `Button` | Soporta `variant?: 'primary' \| 'secondary' \| 'danger-subtle' \| 'ghost'` (default `'primary'`), `type` (default `'button'`), `disabled`, props nativas `<button>` y clase vía CSS Module (área táctil mínima `44px` en móvil). | `DESIGN-SYSTEM.md:148-157`, `ADR-0021:28` |
| `Badge` | Soporta variantes semánticas de negocio/estados/feedback (`oferta`, `precios-bajos`, `stock-bajo`, `receta`, `venta-libre`, `reserva`, `registrado`, `preparando`, `en-camino`, `entregado`, `success`, `error`, `warning`, `info`, `neutral`); renderiza siempre texto explícito y cualquier ícono/punto decorativo lleva `aria-hidden="true"`. | `DESIGN-SYSTEM.md:178-180`, `ADR-0021:32` |
| `AlertBanner` | Soporta `variant: 'success' \| 'error' \| 'warning' \| 'info'`, `title?`, `children`, `role?`. Por defecto asigna `role="alert"` cuando `variant === 'error'` y `role="status"` en `success`/`warning`/`info`; ícono decorativo con `aria-hidden="true"`. | `DESIGN-SYSTEM.md:78-84,182-184` |
| `Input` | Recibe `id`, `label`, `error?`, `helperText?` y props nativas `<input>`. Asocia `<label htmlFor={id}>`; cuando hay `error`, aplica `aria-invalid="true"`, `aria-describedby` apuntando al error y renderiza el mensaje de error con `role="alert"`. | `DESIGN-SYSTEM.md:159-162` |
| `Card` | Contenedor de superficie elevada estilizado con CSS Module y tokens (`--color-bg-surface`, `--color-border-default`, `--radius-lg`, `--shadow-xs`), soportando `as?` (`'div' \| 'section' \| 'article'`). | `DESIGN-SYSTEM.md:37,130,132`, `ADR-0021:28` |
| `ModalDialog` | Cuando `open === true`, renderiza `role="dialog"` y `aria-modal="true"` con `aria-label` o `aria-labelledby`. Al pulsar `Escape` invoca `onClose` (si está definido). Cuando `open === false`, no renderiza el diálogo en el DOM. | `DESIGN-SYSTEM.md:186-189` |
| `DataTable` | Renderiza `<table>` semántica dentro de contenedor con scroll horizontal (`overflow-x: auto`) para móvil `375px`, con `<thead>`/`<tbody>` accesibles y soporte de alineación numérica (`tabular-nums`). | `DESIGN-SYSTEM.md:191-194` |
| `MetricCard` | Muestra `label`, `value` (en `tabular-nums`) y `descriptor?` opcional en una tarjeta KPI estilizada con tokens del Design System. | `DESIGN-SYSTEM.md:196-198` |
| `PRODUCT_PLACEHOLDER_URL` | Data-URI SVG local (`data:image/svg+xml,...`) o asset SVG empaquetado localmente por Vite (sin `http://` ni `https://`), usado en reemplazo de `placehold.co` en `Catalogo.tsx:119`, `Carrito.tsx:48` y `DetalleProducto.tsx:60`. | `ADR-0021:44`, `EVALUACION-ARCH-REDISENO-UX.md:277`, `DP-6` |

### 3. Feature flag `VITE_ENABLE_RECLAMOS` (`Hallazgo #3 Opción A` aprobado, `EVALUACION-ARCH-REDISENO-UX.md:252`)

| Escenario | Valor `VITE_ENABLE_RECLAMOS` | Salida observable | Origen |
|---|---|---|---|
| Defecto (ausente o `'false'`) | `undefined` o `'false'` | `isReclamosEnabled() === false`. Se ocultan: `"Mis reclamos"` en `StorefrontLayout`, `"Reclamos"` en `BackofficeLayout` y `<InspeccionCampo />` en `/despacho`. Las rutas `/reclamos`, `/reclamos/nuevo`, `/backoffice/reclamos` siguen existiendo en `App.tsx`. | `EVALUACION-UX-ALCANCE.md:131`, `EVALUACION-ARCH-REDISENO-UX.md:252`, `KAN-19` |
| Habilitado | `'true'` | `isReclamosEnabled() === true`. `"Mis reclamos"` visible en `StorefrontLayout` solo para `cliente`; `"Reclamos"` visible en `BackofficeLayout` solo para `admin`; `<InspeccionCampo />` visible en `/despacho`. | `ARQUITECTURA-NAVEGACION.md:65,148`, `EVALUACION-ARCH-REDISENO-UX.md:252` |

### 4. `StorefrontLayout` y Modo Auth Aislado (`ARQUITECTURA-NAVEGACION.md` §2.1 y §3, `KAN-19`)

| Modo / Caso | Rutas | Salida observable | Origen |
|---|---|---|---|
| Skip link accesible | Todas las rutas con Shell | Primer elemento enfocable `<a href="#main-content">Saltar al contenido principal</a>` apuntando al único `<main id="main-content">`. | `DESIGN-SYSTEM.md:217-218` |
| Modo estándar (`guest`) | `/`, `/catalogo`, `/catalogo/productos/:id`, `/carrito`, `/receta`, `/pedidos/:numero`, `/reclamos`, `/reclamos/nuevo`, `/registro`, `/activar`, `/login`, `/recuperar` | Header con marca `"Botica la Luz"` (`<Link to="/">`), `<nav aria-label="Navegación principal">` con enlaces SPA (`<Link>`): `"Catálogo"` (`/catalogo`), `"Leer receta"` (`/receta`), contador global `<Link to="/carrito" aria-live="polite">Carrito: N</Link>` (sincronizado con query `['carrito']`, fallback `0` si falla *(DP-4b)*), enlaces `"Iniciar sesión"` (`/login`) y `"Registrarme"` (`/registro`), botón de menú móvil (`aria-expanded`, abre drawer lateral cerrable con `X` o `Escape`) y `<footer>` institucional. Sin enlace `"Mis reclamos"`. | `ARQUITECTURA-NAVEGACION.md:56-98`, `KAN-19`, `DP-4b` |
| Modo estándar (autenticado) | Mismas rutas anteriores | Muestra `usuario.email` y botón `"Cerrar sesión"` (invoca `clearSession()`). Si `rol === 'cliente'` y `isReclamosEnabled() === true`, muestra `"Mis reclamos"` (`/reclamos`). Si `rol` es `admin` o `supervisor`, muestra enlace `"Panel operativo"` → `/backoffice/reportes`; si `rol === 'motorizado'`, muestra `"Panel operativo"` → `/despacho`. | `ARQUITECTURA-NAVEGACION.md:90-93,101`, `EVALUACION-ARCH-REDISENO-UX.md:138-140` |
| Modo enfocado `/checkout` | `/checkout` | Cabecera reducida con marca `"Botica la Luz"`, enlace `<Link to="/carrito">Volver al carrito</Link>` e indicador de pago seguro Stripe; **sin** barra completa de navegación ni drawer de tienda. | `ARQUITECTURA-NAVEGACION.md:100,168` |
| Modo Auth Aislado `/restablecer` | `/restablecer` | **Sin** `StorefrontLayout`, **sin** `<nav>` ni enlaces de navegación hacia `/`, `/catalogo`, `/carrito`, `/receta`, `/registro` o `/login` en el header. Solo marca textual `"Botica la Luz"` + `<main id="main-content">` con `<Restablecer />`. | `ARQUITECTURA-NAVEGACION.md:99,176`, `HU-02 CA-3` |

### 5. `BackofficeLayout` con RBAC estricto (`ARQUITECTURA-NAVEGACION.md` §2.2, `Hallazgo #1 Opción A`, `DT-07.2`, `KAN-19`)

| Rol autenticado | Ítems visibles en menú lateral/drawer | Rutas permitidas | Acceso por URL directa a ruta NO permitida | Origen |
|---|---|---|---|---|
| `admin` | `"Despacho"` (`/backoffice/despacho`), `"Inventario"` (`/backoffice/inventario`), `"Reclamos"` (`/backoffice/reclamos`, **solo si** `isReclamosEnabled()`), `"Reportes"` (`/backoffice/reportes`), `"Estado del sistema"` (`/salud`), `"Ver tienda pública"` (`/`). **NO muestra `"Hoja de ruta"` (`/despacho`).** | `/backoffice/despacho`, `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reclamos`, `/backoffice/reportes`, `/salud` | Al visitar `/despacho`: muestra `403 Acceso restringido` (`role="alert"`) + enlace de retorno a `/backoffice/reportes`, sin montar `<Despacho />`. | `Hallazgo #1 Opción A`, `DT-07.2`, `EVALUACION-ARCH-REDISENO-UX.md:240-242` |
| `supervisor` | `"Reportes"` (`/backoffice/reportes`), `"Estado del sistema"` (`/salud`), `"Ver tienda pública"` (`/`). **NO muestra** Despacho, Hoja de ruta, Inventario ni Reclamos. | `/backoffice/reportes`, `/salud` | Al visitar `/backoffice/despacho`, `/backoffice/inventario*`, `/backoffice/reclamos` o `/despacho`: muestra `403 Acceso restringido` (`role="alert"`) + enlace a `/backoffice/reportes`. | `Hallazgo #1 Opción A`, `EVALUACION-UX-ALCANCE.md:98`, `KAN-19` |
| `motorizado` | `"Hoja de ruta"` (`/despacho`), `"Ver tienda pública"` (`/`). **NO muestra** módulos `/backoffice/*` ni `/salud`. | `/despacho` | Al visitar `/backoffice/*`: muestra `403 Acceso restringido` (`role="alert"`) + enlace a `/despacho`. | `DT-07.2`, `ARQUITECTURA-NAVEGACION.md:146`, `KAN-19` |
| `guest` o `cliente` | No acceden al menú operativo | `/salud` en modo standalone *(DP-4a)* | Al visitar `/backoffice/*` o `/despacho` (una vez resuelta la hidratación): muestra `403 Acceso restringido` (`role="alert"`) + enlace a `/login` (si `guest`) o `/catalogo` (si `cliente`), sin montar el módulo protegido. | `ARQUITECTURA-NAVEGACION.md:150,153,184`, `DP-4a` |

- Topbar de `BackofficeLayout` muestra título del módulo activo, rol y correo del usuario (`usuario.email`), botón `"Cerrar sesión"` (`clearSession()`) y, en móvil (`375px`), botón de menú que abre/cierra el drawer RBAC (`aria-expanded`, cerrable con `X` o `Escape`).

### 6. Hidratación de sesión vía `GET /api/v1/auth/me` (`ADR-0021` §5, `EVALUACION-ARCH-REDISENO-UX.md:143`)

| Caso | Condición inicial al montar `App` | Comportamiento observable | Origen |
|---|---|---|---|
| Sin token | `localStorage.getItem('access_token') === null` | No llama a `GET /api/v1/auth/me`; sesión permanece como `guest` (`usuario: null`). | `EVALUACION-ARCH-REDISENO-UX.md:143` |
| Token válido | `access_token` en `localStorage` y `usuario === null`; `GET /api/v1/auth/me` responde `200 OK` `{ id, email, rol, estado }` | Envía `Authorization: Bearer <token>`, hidrata `useAuthStore` con `setSession(token, { id, email, rol })` y renderiza el menú/acceso correspondiente al rol sin mostrar `403` prematuro mientras hidrata. | `backend/src/modules/auth/router.py:108-115`, `EVALUACION-ARCH-REDISENO-UX.md:143` |
| Token expirado o inválido | `access_token` en `localStorage`; `GET /api/v1/auth/me` responde `401` | Ejecuta `clearSession()` (remueve `access_token` de `localStorage` y deja `usuario: null`). | `EVALUACION-ARCH-REDISENO-UX.md:143` |
| Error de red / `5xx` | `access_token` en `localStorage`; `GET /api/v1/auth/me` falla con error de red o `500` | Finaliza estado de hidratación sin romper el árbol de la aplicación (`usuario: null`). | `AGENTS.md` §6 (error handling explícito) |

### 7. `React.lazy` + `<Suspense>` y Cero `<main>` anidados (`ADR-0021` §5, `DESIGN-SYSTEM.md` §7.1, `ARQUITECTURA-NAVEGACION.md:199`)
- Las pantallas de Backoffice y operación (`BackofficeDespacho`, `BackofficeInventario`, `ProductoForm`, `BackofficeReclamos`, `BackofficeReportes`, `Despacho`, `HealthStatus`) se cargan mediante `React.lazy` en `App.tsx` envueltas en `<Suspense fallback={<p role="status">Cargando...</p>}>` (o equivalente con `role="status"`).
- Al renderizar **cualquiera** de las 22 rutas dentro de `App` / Shells:
  - `document.querySelectorAll('main').length === 1` (excepto `/salud` standalone si `HealthStatus` va envuelto en un `<main id="main-content">` de su wrapper; en todos los casos **nunca** `> 1` ni `<main>` dentro de `<main>`).
  - `document.querySelector('main main') === null`.
- Al renderizar una página directamente en un test aislado (sin `App`/Shell): la página sigue montándose y pasando sus tests sin errores.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Rutas (22 exactas) | `/`, `/catalogo`, `/catalogo/productos/:id`, `/carrito`, `/receta`, `/checkout`, `/pedidos/:numero`, `/reclamos`, `/reclamos/nuevo`, `/registro`, `/activar`, `/login`, `/recuperar`, `/restablecer`, `/backoffice/despacho`, `/despacho`, `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reclamos`, `/backoffice/reportes`, `/salud` | `frontend/src/App.tsx:40-64` |
| Hojas de estilo | `frontend/src/styles/tokens.css`, `frontend/src/styles/global.css` | `ADR-0021:27`, `KAN-19` |
| Tokens CSS clave | `--color-brand-primary` (`#0F766E`), `--color-brand-primary-hover` (`#115E59`), `--color-brand-accent` (`#0284C7`), `--color-bg-canvas` (`#F8FAFC`), `--color-bg-surface` (`#FFFFFF`), `--color-text-primary` (`#0F172A`), `--color-border-strong` (`#94A3B8`), `--font-sans`, `--font-mono`, `--text-h1`..`--text-kpi`, `--space-1`..`--space-12`, `--radius-sm`..`--radius-pill` | `DESIGN-SYSTEM.md` §2–§4 |
| Paquetes npm nuevos | `lucide-react`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` | `ADR-0021:31,39`, `KAN-19` |
| Exportaciones UI públicas | `frontend/src/components/ui/index.ts` → `Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard`, `PRODUCT_PLACEHOLDER_URL` | `ADR-0021:28`, `KAN-19`, **`DECISIÓN PROPUESTA` (DP-5)** |
| App Shells y feature flag | `frontend/src/layouts/StorefrontLayout.tsx` (`StorefrontLayout`), `frontend/src/layouts/BackofficeLayout.tsx` (`BackofficeLayout`), `frontend/src/config/features.ts` (`isReclamosEnabled`), variable `VITE_ENABLE_RECLAMOS` | `ADR-0021:45`, `EVALUACION-ARCH-REDISENO-UX.md:252`, **`DECISIÓN PROPUESTA` (DP-5)** |
| Endpoint hidratación | `GET /api/v1/auth/me` con header `Authorization: Bearer <token>` | `backend/src/modules/auth/router.py:108`, `ADR-0021:46` |
| Landmark principal y skip link | `<main id="main-content">` y `<a href="#main-content">Saltar al contenido principal</a>` | `DESIGN-SYSTEM.md:217-218`, `ARQUITECTURA-NAVEGACION.md:60,114` |
| Textos observables de Shells | `"Botica la Luz"`, `"Catálogo"`, `"Leer receta"`, `"Mis reclamos"`, `"Carrito: "` (`aria-live="polite"`), `"Volver al carrito"`, `"Panel operativo"`, `"Despacho"`, `"Hoja de ruta"`, `"Inventario"`, `"Reclamos"`, `"Reportes"`, `"Estado del sistema"`, `"Ver tienda pública"`, `"Cerrar sesión"`, `"403 Acceso restringido"` | `ARQUITECTURA-NAVEGACION.md:56-154`, `DESIGN-SYSTEM.md:218` |

---

## Mejora medible

| Qué se mide | Hoy (evidencia) | Esperado tras `KAN-19` | Cómo se comprueba |
|---|---|---|---|
| Tokens WCAG AA y estilos globales | `0` archivos `.css` en `frontend/src/` (`main.tsx:1-9`) | Existen `frontend/src/styles/tokens.css` y `frontend/src/styles/global.css` importados en `main.tsx`, con todos los tokens de `DESIGN-SYSTEM.md` §2–§4, `:focus-visible`, `.sr-only`, `prefers-reduced-motion`, `.tabular-nums` | Lectura/diff de `main.tsx`, `tokens.css`, `global.css` + prueba unitaria de tokens |
| Tipografía e iconografía self-hosted sin CDN | `0` fuentes self-hosted; `0` librería de íconos | `lucide-react`, `@fontsource-variable/inter` (subset `latin`) y `@fontsource/jetbrains-mono` (subset `latin`, 500/600) instalados; `0` referencias a `fonts.googleapis.com` / `fonts.gstatic.com` / CDN de íconos; `0` usos de `import *` desde `lucide-react` | Búsqueda en `frontend/index.html` y `frontend/src/**` + `package.json` + archivos `.woff2` en `frontend/dist/assets/` tras `npm run build` |
| Eliminación de `placehold.co` externo | **3 ocurrencias** (`Catalogo.tsx:119`, `Carrito.tsx:48`, `DetalleProducto.tsx:60`) | **0 ocurrencias** de `placehold.co` en todo `frontend/src/**` | `Select-String -Path frontend\src\**\* -Pattern "placehold\.co"` devuelve vacío |
| Primitivas UI reutilizables con CSS Modules | `0` primitivas compartidas | **8 primitivas** (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard`) + `PRODUCT_PLACEHOLDER_URL` estilizadas con `*.module.css` | Pruebas de `TESTER` sobre `components/ui/index.ts` + inspección de `*.module.css` |
| App Shells + RBAC estricto + `VITE_ENABLE_RECLAMOS` | `0` layouts compartidos en `App.tsx`; `<InspeccionCampo />` siempre montado en `Despacho.tsx:165` | `StorefrontLayout` (estándar + enfocado `/checkout` + drawer móvil), Auth Aislado `/restablecer`, `BackofficeLayout` (RBAC estricto `supervisor=Reportes`, `/despacho=motorizado`, `403` en rutas no autorizadas) y `VITE_ENABLE_RECLAMOS=false` por defecto | Pruebas de `TESTER` sobre ambos Shells, matriz RBAC completa y flag `false`/`true` |
| Cero `<main>` anidados (WCAG 2.1 AA) | 20 páginas tienen `<main>` interno (`pages/*.tsx`) sin Shell padre | En cualquier ruta montada vía `App` / Shell: `main main === null` y exactamente `1` `<main>` por vista; montaje aislado en tests sigue en verde | Prueba `TESTER` validando `querySelectorAll('main').length === 1` y `querySelector('main main') === null` |
| Code-splitting Storefront vs Backoffice (`RNF-01`) | `App.tsx:4-24` importa estáticamente los 21 componentes en un único chunk | Vistas de Backoffice/Operación cargadas vía `React.lazy` + `<Suspense>` en `App.tsx`, generando chunks JS separados en `frontend/dist/assets/` | Inspección de `App.tsx` + salida de `cd frontend && npm run build` mostrando múltiples chunks JS |
| Hidratación de sesión `GET /api/v1/auth/me` | `useAuthStore.ts:12-13` inicia en `null` sin consultar `/auth/me` tras recarga | Al montar `App` con `access_token` en `localStorage`, llama `GET /api/v1/auth/me`, hidrata `usuario` (`200`) o limpia sesión (`401`) | Pruebas `TESTER` cubriendo `sin token`, `200 OK` y `401` |
| Regresión cero + build + auditoría | `17` archivos / `68` tests PASS (`npm test`) | **17 archivos / 68 tests existentes** + nuevas pruebas de caracterización y Fase 0 en PASS; `npm run build` exit `0`; `npm audit --audit-level=high` sin vulnerabilidades HIGH/CRITICAL introducidas | `cd frontend && npm test`, `cd frontend && npm run build`, `cd frontend && npm audit --audit-level=high` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
npm audit --audit-level=high
```

*(Línea base verificada el 13/12/2026: `Test Files 17 passed (17) · Tests 68 passed (68)` con `vitest run --maxWorkers=2`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/**` (incluyendo pruebas de caracterización y pruebas observables de Fase 0), `frontend/src/**/*.test.tsx`, `frontend/src/**/*.spec.ts`, `informes/TESTER-KAN-19.md` | `AGENTS.md` (Propiedad de rutas) |
| **DEV** | `frontend/src/**` (excluyendo `*.test.*` / `*.spec.*`), `frontend/package.json`, **`frontend/package-lock.json` *(DECISIÓN PROPUESTA DP-1)***, `frontend/vite.config.*`, `frontend/tsconfig.*`, `frontend/index.html`, `frontend/public/**`, `informes/DEV-KAN-19.md` | `AGENTS.md` + **`DECISIÓN PROPUESTA` (DP-1)** |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-19.md`, `informes/VEREDICTO-KAN-19.md`, `AGENTS.md`, `docs/**`, `adrs/**`, `TECH-DESIGN.md` | `AGENTS.md` (Propiedad de rutas) |

---

## Decisiones propuestas (no venían explícitas en la tarea)

| # | Decisión propuesta | Por qué hace falta | Estado |
|---|---|---|---|
| **DP-1** | Autorizar `frontend/package-lock.json` dentro de las rutas del **DEV** (y no crear `pnpm-lock.yaml`). | `AGENTS.md` lista `frontend/pnpm-lock.yaml`, pero el proyecto y CI (`.github/workflows/ci.yml:95-98`) usan `npm` con `frontend/package-lock.json`. El DEV debe actualizarlo al añadir `lucide-react` y `@fontsource*`. | Aprobada por humano (2026-12-13) |
| **DP-2** | **Opción A:** Commitear primero los documentos aprobados del Gate UX/PM/ARCH/`ADR-0021` + `CONTRATO-KAN-19.md` sobre `security/actualizar-dependencias-ci` (sin incluir `SECURITY-REPORT.md`) y crear desde ahí la rama `feat/kan-19-fase0-design-system-shells`. | El árbol de trabajo actual está sobre `security/actualizar-dependencias-ci` con los documentos aprobados sin commitear. Conviene fijar explícitamente la rama base antes de crear la rama de construcción. | Aprobada por humano — Opción A (2026-12-13) |
| **DP-3** | Secuencia de verificación Refactor + Fundación para `TESTER` y `DEV`: **(1)** `TESTER` entrega primero `frontend/tests/Kan19Caracterizacion.test.tsx` fotografiando el comportamiento actual (las 22 rutas y suite base) y el `LEAD` comprueba que pasa **100% en verde sobre el código actual** (`PLAYBOOK-LEAD.md` paso 9); **(2)** con caracterización verde, `DEV` implementa Fase 0 y en paralelo `TESTER` escribe `frontend/tests/Kan19Fase0.test.tsx` contra este contrato en caja negra (sin ver el código del `DEV`) para validar tokens, primitivas, Shells RBAC, `VITE_ENABLE_RECLAMOS`, `/auth/me` y cero `<main>` anidados en el `veredicto`. | `KAN-19` es a la vez Refactor (preservar comportamiento actual) y Fundación (introducir Shells/primitivas nuevas). Esta secuencia cumple literalmente `PLAYBOOK-LEAD.md` paso 9 (caracterización verde antes del DEV) y mantiene total independencia entre TESTER y DEV para lo nuevo. | Aprobada por humano (2026-12-13) |
| **DP-4** | Detalles observables en 2 casos de borde de los Shells: **(a)** `/salud` se muestra dentro de `BackofficeLayout` si el usuario autenticado es `admin` o `supervisor`, y en modo **standalone sin `403`** para `guest`/`cliente`/`motorizado` (preservando `ARQUITECTURA-NAVEGACION.md:150,184` y `HealthStatus.test.tsx`); **(b)** el contador global `Carrito: N` en `StorefrontLayout` consulta `['carrito']` con `retry: false` y cae de forma silenciosa a `0` si falla la API, sin bloquear rutas Auth Focus (`/login`, `/registro`, `/activar`, `/recuperar`). | `ARQUITECTURA-NAVEGACION.md` deja `/salud` como *"BackofficeLayout (si staff) o standalone"* y no especifica el comportamiento del contador de carrito si la consulta falla o en vistas Auth. | Aprobada por humano (2026-12-13) |
| **DP-5** | Fijar las rutas de exportación pública para caja negra: `frontend/src/components/ui/index.ts` (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard`, `PRODUCT_PLACEHOLDER_URL`), `frontend/src/layouts/StorefrontLayout.tsx`, `frontend/src/layouts/BackofficeLayout.tsx` y `frontend/src/config/features.ts` (`isReclamosEnabled`). | Sin fijar la ruta de importación exacta, TESTER y DEV trabajando sin verse podrían elegir rutas de archivo distintas y provocar falsos rojos de importación en `veredicto`. | Aprobada por humano (2026-12-13) |
| **DP-6** | Extender el reemplazo de `https://placehold.co` a las **3** ocurrencias reales del código (`Catalogo.tsx:119`, `Carrito.tsx:48` **y** `DetalleProducto.tsx:60`). | `ADR-0021:44` citó 2 archivos, pero la inspección del repo detectó una 3.ª URL `placehold.co` en `DetalleProducto.tsx:60`. Reemplazar las 3 garantiza 0 llamadas externas en todo `frontend/src/`. | Aprobada por humano (2026-12-13) |

> **Nota informativa de gobernanza (Jira `KAN-19`):** Al consultar Jira vía MCP, `KAN-19` figura actualmente con estado `En curso` (creado así por el flujo por defecto del tablero `KAN`). El `LEAD` **no** ha modificado Jira ni creado rama; tras la aprobación humana de este contrato se creará la rama oficial y se confirmará el estado conforme a `AGENTS.md` (Regla de estados).

---

## Fuera del contrato (decide el DEV)

- Estructura interna de subcarpetas/archivos `.module.css` dentro de `frontend/src/components/ui/` y `frontend/src/layouts/`.
- Mecanismo interno para evitar `<main>` anidados manteniendo compatibilidad de montaje aislado (p. ej. React Context de Shell + wrapper interno en páginas, o prop/componente contenedor).
- Diseño exacto del gráfico vectorial dentro del placeholder SVG local (siempre que sea local/data-URI sin peticiones externas y respete la paleta neutra clínica).
- Nombres internos de clases CSS Modules, hooks privados, helpers de menú y pruebas de tipos internas.
- Estrategia interna de re-exportación `default` vs nominal para `React.lazy` en `App.tsx` (sin romper los exports actuales usados por `frontend/tests/`).

---

## Preguntas abiertas para el humano (Gate Humano)

Ninguna. Todas las decisiones propuestas (`DP-1` a `DP-6`, `DP-2` = Opción A) fueron aprobadas explícitamente en Gate Humano el 13/12/2026. Contrato `v1.0` aprobado para ejecutar el ciclo `TESTER (caracterización) → DEV + TESTER (Fase 0 en paralelo) → VEREDICTO`.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Versión inicial aprobada del contrato de Fase 0 (`KAN-19` / `UX-T01`), con `DP-1`..`DP-6` ratificadas (`DP-2` Opción A) | Gate Humano aprobado para inicio de construcción de Épica `KAN-18` / `KAN-19` | Usuario humano (13/12/2026) |
