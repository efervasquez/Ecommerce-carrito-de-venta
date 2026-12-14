# Informe DEV — KAN-19 (UX-T01): Fase 0 Design System, Tokens WCAG AA, Fuentes Self-Hosted y App Shells

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-19.md` (v1.0, Aprobado, `DP-1`..`DP-6`)
- **ADR aplicado:** `adrs/0021-arquitectura-ui-design-system.md` (Aceptado)
- **Rama:** `feat/kan-19-fase0-design-system-shells`

---

## 1. Resumen de lo implementado

1. **Dependencias npm self-hosted (`DP-1`):**
   - Instalados con `npm` (actualizando `frontend/package.json` y `frontend/package-lock.json`, sin `pnpm` ni `pnpm-lock.yaml`):
     - `lucide-react`
     - `@fontsource-variable/inter`
     - `@fontsource/jetbrains-mono`
2. **Tokens WCAG 2.1 AA y estilos globales:**
   - Creado `frontend/src/styles/tokens.css` con la totalidad de tokens de `docs/ux/DESIGN-SYSTEM.md` §2–§4 bajo `:root` (marca/superficies, texto neutro, semánticos de negocio, 4 estados de pedido + sub-flujo reclamos, feedback, familias tipográficas `--font-sans`/`--font-mono`, escala responsive `--text-h1`..`--text-kpi`, espaciado `--space-1`..`--space-12`, radios `--radius-sm`..`--radius-pill` y sombras `--shadow-xs`..`--shadow-md`).
   - Creado `frontend/src/styles/global.css` con `:focus-visible`, `.sr-only` (con foco visible para skip links), `@media (prefers-reduced-motion: reduce)` y `.tabular-nums`.
   - Actualizado `frontend/src/main.tsx` para importar una única vez `@fontsource-variable/inter`, `@fontsource/jetbrains-mono/latin-500.css`, `@fontsource/jetbrains-mono/latin-600.css`, `./styles/tokens.css` y `./styles/global.css` (cero CDNs externos; `frontend/index.html` conserva únicamente `https://js.stripe.com/v3/`).
3. **Primitivas UI con CSS Modules y placeholder SVG local (`DP-5`, `DP-6`):**
   - Creadas en `frontend/src/components/ui/` y exportadas desde `frontend/src/components/ui/index.ts`:
     - `Button` (`Button.tsx` + `Button.module.css`)
     - `Badge` (`Badge.tsx` + `Badge.module.css`)
     - `AlertBanner` (`AlertBanner.tsx` + `AlertBanner.module.css`)
     - `Input` (`Input.tsx` + `Input.module.css`)
     - `Card` (`Card.tsx` + `Card.module.css`)
     - `ModalDialog` (`ModalDialog.tsx` + `ModalDialog.module.css`)
     - `DataTable` (`DataTable.tsx` + `DataTable.module.css`)
     - `MetricCard` (`MetricCard.tsx` + `MetricCard.module.css`)
     - `PRODUCT_PLACEHOLDER_URL` (`placeholder.ts`, Data-URI SVG local sin tráfico externo)
   - Uso exclusivo de importaciones nominales de `lucide-react` con `strokeWidth={1.75}` y `aria-hidden={true}` (cero `import *`).
   - Reemplazadas las 3 ocurrencias de `https://placehold.co` por `PRODUCT_PLACEHOLDER_URL` en `Catalogo.tsx`, `Carrito.tsx` y `DetalleProducto.tsx`.
4. **Feature flag de reclamos:**
   - Creado `frontend/src/config/features.ts` exportando `isReclamosEnabled()` (`import.meta.env.VITE_ENABLE_RECLAMOS === 'true'`, `false` por defecto).
   - Condicionado `<InspeccionCampo />` en `frontend/src/pages/Despacho.tsx` a `isReclamosEnabled()`.
5. **App Shells y RBAC estricto (`DP-4`):**
   - Creado `frontend/src/layouts/StorefrontLayout.tsx` (+ `StorefrontLayout.module.css`): skip link `<a href="#main-content">Saltar al contenido principal</a>`, navegación principal, contador global `<Link to="/carrito" aria-live="polite">Carrito: N</Link>` sincronizado con `['carrito']` (`retry: false`, fallback silencioso `0`), drawer móvil cerrable con `X` y `Escape`, enlace `"Panel operativo"` según rol (`admin`/`supervisor` → `/backoffice/reportes`, `motorizado` → `/despacho`), visibilidad condicional de `"Mis reclamos"`, modo enfocado en `/checkout` (`"Volver al carrito"` + indicador Stripe, sin nav ni drawer) y footer institucional.
   - Creado `frontend/src/layouts/AuthIsolatedLayout.tsx` (+ `AuthIsolatedLayout.module.css`): modo Auth Aislado para `/restablecer` con marca textual `"Botica la Luz"`, sin `<nav>` ni enlaces hacia la tienda en cabecera.
   - Creado `frontend/src/layouts/BackofficeLayout.tsx` (+ `BackofficeLayout.module.css`): menú lateral/drawer filtrado por RBAC (`admin` sin `/despacho`, `supervisor` solo `/backoffice/reportes` y `/salud`, `motorizado` solo `/despacho`), estado `403 Acceso restringido` (`role="alert"`) con enlace de retorno al intentar acceder a rutas no autorizadas sin montar el módulo protegido, y `/salud` en modo standalone sin `403` para `guest`/`cliente`/`motorizado` (`DP-4a`).
6. **Hidratación `GET /api/v1/auth/me`, `React.lazy` + `<Suspense>` y cero `<main>` anidados:**
   - Añadida `obtenerPerfil(token)` en `frontend/src/services/auth.ts` preservando intactas todas las firmas existentes.
   - Añadido soporte `isHydrating` y `hydrateSession()` en `frontend/src/store/useAuthStore.ts` conservando la firma pública existente (`accessToken`, `usuario`, `setSession`, `clearSession`).
   - Creado `frontend/src/layouts/AuthHydrationContext.tsx` para evitar cualquier `403` prematuro mientras hidrata la sesión al montar `App`.
   - Actualizado `frontend/src/App.tsx`: mantiene las **22 rutas exactas**, envuelve cada grupo en su Shell, carga mediante `React.lazy` + `<Suspense fallback={<p role="status">Cargando...</p>}>` las 7 vistas de Backoffice/Operación (`BackofficeDespacho`, `BackofficeInventario`, `ProductoForm`, `BackofficeReclamos`, `BackofficeReportes`, `Despacho`, `HealthStatus`) e hidrata sesión al montar si existe `access_token` en `localStorage` con `usuario === null`.
   - Creado `frontend/src/layouts/ShellContext.tsx` (`ShellProvider` + `PageMain`) y aplicado en las 20 páginas con `<main>` interno para garantizar exactamente `1` `<main id="main-content">` y `0` `<main>` anidados al montarse dentro de un Shell, conservando `<main>` al montarse aisladas en tests.

---

## 2. Mejora medible (Antes vs Después)

| Métrica | Antes | Después | Verificación |
|---|---|---|---|
| Hojas CSS y tokens WCAG 2.1 AA | `0` archivos `.css` en `frontend/src/` | `tokens.css` + `global.css` + 11 `*.module.css` importados | Inspección + `npm run build` (`dist/assets/index-*.css`: `20.46 kB`) |
| Fuentes e íconos self-hosted sin CDN | `0` fuentes self-hosted; `0` librería de íconos | `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` (500/600 latin), `lucide-react` nominal; `0` CDNs de fuentes/íconos; `0` `import *` | `Select-String` vacío + `.woff2` en `frontend/dist/assets/` |
| Referencias externas `placehold.co` | `3` ocurrencias (`Catalogo`, `Carrito`, `DetalleProducto`) | `0` ocurrencias en todo `frontend/src/**` | `Select-String` vacío |
| Primitivas UI reutilizables | `0` | `8` primitivas + `PRODUCT_PLACEHOLDER_URL` en `components/ui/index.ts` | Build TypeScript estricto (`tsc`) PASS |
| `<main>` crudos en `frontend/src/pages/*.tsx` | `20` páginas con `<main>` fijo | `0` `<main>` directos (todas usan `<PageMain>` sensible a `ShellProvider`) | `Select-String` vacío |
| Code-splitting Storefront vs Backoffice | `1` único chunk JS con las 21 vistas | Chunks separados para `BackofficeDespacho`, `BackofficeInventario`, `ProductoForm`, `BackofficeReclamos`, `BackofficeReportes`, `Despacho`, `HealthStatus` | `npm run build` (9 chunks JS emitidos) |
| Auditoría de seguridad npm (`high`) | — | `0 vulnerabilities` | `cd frontend && npm audit --audit-level=high` |

---

## 3. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (`✓ 2365 modules transformed`, `✓ built in 8.41s`, chunks JS separados y fuentes `.woff2` empaquetadas).
- `cd frontend && npm audit --audit-level=high`: **EXIT 0** (`found 0 vulnerabilities`).
- Comprobación estática sobre `frontend/src/**` y `frontend/index.html`:
  - `placehold.co`: 0 coincidencias.
  - `import *` desde `lucide-react`: 0 coincidencias.
  - CDNs externos de fuentes/íconos (`fonts.googleapis.com`, `fonts.gstatic.com`, `unpkg.com`, `jsdelivr`): 0 coincidencias.
  - `<main>` directos en `frontend/src/pages/*.tsx`: 0 coincidencias.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`.

---

## 4. Variables de entorno, migraciones y pruebas manuales

- **Variables de entorno nuevas:**
  - `VITE_ENABLE_RECLAMOS` (opcional, por defecto `'false'` / ausente). Establecer `VITE_ENABLE_RECLAMOS=true` para habilitar los accesos de reclamos en `StorefrontLayout`, `BackofficeLayout` y `<InspeccionCampo />` en `/despacho`.
- **Migraciones de base de datos:** Ninguna (cero cambios de backend).
- **Impacto en pruebas existentes:** Ninguno esperado. Se preservaron las 22 rutas exactas, las firmas de `useAuthStore` y `services/auth.ts`, los textos/ARIA existentes de páginas y el render de `<main>` en montaje aislado (`<PageMain>`).
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `http://localhost:5173/` y verificar header `StorefrontLayout`, contador `Carrito: N`, skip link al presionar `Tab` y drawer móvil a `375px`.
  3. Navegar a `/checkout` (cabecera reducida con `"Volver al carrito"` e indicador Stripe) y a `/restablecer?token=test` (cabecera aislada sin `<nav>` ni enlaces a tienda).
  4. Navegar a `/salud` como invitado (modo standalone sin `403`) y a `/backoffice/reportes` sin sesión (`403 Acceso restringido` + enlace a `/login`).
  5. Iniciar sesión con cada rol (`admin`, `supervisor`, `motorizado`) y comprobar el menú RBAC y los bloqueos `403` por URL directa.
