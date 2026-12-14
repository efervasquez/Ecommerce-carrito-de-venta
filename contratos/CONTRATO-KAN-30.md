# CONTRATO — KAN-30 [SV2-B2] Bloque 2: Home comercial viva, Header con buscador global + Cart Drawer, Footer corporativo y Auth Split-Screen

**Tipo:** Feature / Rediseño UI (Solo Frontend)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, pre-aprobación humana Épica `KAN-28` Storefront V2 sobre `ADR-0021`, `ADR-0017` y `PA-06`)  
**Origen:** Jira `KAN-30` (`SV2-B2`, Épica `KAN-28`) · `adrs/0021-arquitectura-ui-design-system.md` (Aceptado) · `adrs/0017-tokens-seguridad.md` (Aceptado) · `AGENTS.md`  
**Rama:** `feat/kan-30-home-header-drawer-footer-auth` (encadenada sobre `feat/kan-29-assets-marca-catalogo` `bbf0d7c`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-30` (`SV2-B2`, Épica `KAN-28`) | Define Bloque 2: Home comercial con `hero-botica.png`, buscador a `/catalogo?q=`, CTA OCR, franja de confianza y vitrina viva `"Ofertas y Precios Bajos"`; Header con buscador global + `CartDrawer` lateral + Footer corporativo; Auth Split-Screen (`>= 1024px`) en `/login`, `/registro`, `/activar` preservando `AuthIsolatedLayout` en `/restablecer`. |
| `adrs/0021-arquitectura-ui-design-system.md` y `frontend/src/styles/tokens.css` | CSS Modules (`*.module.css`), tokens WCAG AA, `lucide-react` nominal con `aria-hidden="true"`, cero `style={{}}` inline para estilos estáticos, cero CDNs externos. |
| `frontend/src/pages/{Home,Login,Registro,Activar}.tsx` y `frontend/src/layouts/StorefrontLayout.tsx` | Estado actual y contratos de regresión vigentes en `Kan19Fase0.test.tsx`, `Kan20Auth.test.tsx`, `Login.test.tsx`, `Registro.test.tsx`, `Activacion.test.tsx` y `HU02Login.test.tsx`. |
| `frontend/src/services/catalog.ts` y `frontend/src/services/cart.ts` | Funciones existentes `buscarCatalogo`, `getCart`, `addCartItem` y tipos `ProductoCatalogo`, `CartResponse`, `CartItem`. |

---

## Interfaz observable

- **Rutas SPA:** `/` (`Home.tsx`), `/login` (`Login.tsx`), `/registro` (`Registro.tsx`), `/activar` (`Activar.tsx`) y todas las rutas bajo `StorefrontLayout.tsx`.
- **Componentes nuevos:**
  - `frontend/src/components/CartDrawer.tsx` + `CartDrawer.module.css`
  - `frontend/src/components/ui/AuthSplitCard.tsx` + `AuthSplitCard.module.css` (exportado desde `frontend/src/components/ui/index.ts`)
- **Backend y dependencias:** Cero cambios en `backend/**` y cero paquetes npm nuevos.

---

## Comportamiento observable

### 1. Home comercial viva (`/`) — `frontend/src/pages/Home.tsx` + `Home.module.css`

- **Compatibilidad estricta con pruebas existentes (`Kan20Auth.test.tsx:76-124`):**
  - Mantiene exactamente `<h1>Botica la Luz</h1>` (nivel 1, nombre accesible exacto `"Botica la Luz"`).
  - En estado **guest**: mantiene los enlaces SPA únicos `"Iniciar sesión"` (`href="/login"`), `"Registrarme"` (`href="/registro"`), `"Explorar catálogo"` (`href="/catalogo"`) y `"Ver carrito"` (`href="/carrito"`). *(Evitar duplicar esos textos exactos en otros `<Link>` de `Home.tsx` para no romper `getByRole('link', { name })`.)*
  - En estado **autenticado**: muestra `"Sesión iniciada como {usuario.email}"` y botón `"Cerrar sesión"` que ejecuta `clearSession()`.
  - **Todos** los `<svg>` dentro de `Home.tsx` llevan `aria-hidden="true"`.
- **Hero banner comercial (`KAN-30` §1):**
  - Muestra la imagen local `<img src="/images/hero-botica.png" alt="Botica la Luz — Atención farmacéutica moderna" />` (cero URLs externas).
  - Incluye **buscador directo de portada** (`<form role="search" aria-label="Buscar medicamentos en portada">` con `<input type="search" aria-label="Buscar medicamentos en portada" placeholder="Busca medicamentos o principio activo..." />` y botón `"Buscar"`): al enviar con texto (ej. `"Paracetamol"`), navega vía SPA a `/catalogo?q=Paracetamol`; si está vacío, navega a `/catalogo`.
  - Incluye CTA protagonista `<Link to="/receta">Leer receta médica (OCR)</Link>`.
- **Franja de confianza (4 pilares):**
  - Muestra los 4 pilares con íconos `lucide-react` (`aria-hidden="true"`): **`"Entrega por zona"`**, **`"Reserva de stock 24h"`**, **`"Retiro en botica"`** y **`"Pago seguro Stripe"`**.
- **Vitrina viva `"Ofertas y Precios Bajos"`:**
  - Encabezado de sección `<h2>Ofertas y Precios Bajos</h2>`.
  - Consulta en vivo `buscarCatalogo('', null, 8)` mediante React Query (`queryKey: ['home-ofertas']`, `retry: false`).
  - Prioriza productos con `descuento_porcentaje > 0 || precios_bajos` (y si ninguno cumple, muestra los primeros ítems devueltos).
  - Por cada producto muestra: imagen local `producto.imagen_url || PRODUCT_PLACEHOLDER_URL` (con `onError` a `PRODUCT_PLACEHOLDER_URL`), nombre enlazado a `/catalogo/productos/${producto.id}`, badges (`-{descuento}%` / `"Precios bajos"` cuando aplique), precio en `S/` (`.tabular-nums`) y botón `aria-label="Agregar {nombre} al carrito"` (`"Agregar al carrito"`) que llama `addCartItem(producto.id, 1)` e invalida la query `['carrito']`.
  - **Degradación segura:** si `buscarCatalogo` falla (p. ej. sin backend o en tests unitarios sin mock de fetch), **no** lanza excepciones no capturadas ni oculta el hero/enlaces principales.

### 2. Header con buscador global + Mini-carrito (`CartDrawer`) + Footer corporativo — `StorefrontLayout.tsx` + `CartDrawer.tsx`

- **Compatibilidad estricta con `Kan19Fase0.test.tsx:788-895`:**
  - En modo `standard`, el botón de menú móvil (`aria-label="Abrir menú de navegación"`, `aria-expanded={drawerOpen}`) **permanece como el primer `button[aria-expanded]` dentro de `<header>`** y cierra con tecla `Escape`.
  - Conserva el enlace `<Link to="/carrito" aria-live="polite">Carrito: {cartCount}</Link>` (href `"/carrito"`), `VITE_ENABLE_RECLAMOS`, enlaces de auth/sesión, `"Panel operativo"` para roles operativos y el modo `focused` en `/checkout` (sin buscador global ni mini-carrito en `/checkout`).
- **Buscador global en Header (modo `standard`):**
  - `<form role="search" aria-label="Buscar en catálogo">` en `<header>` con `<input type="search" aria-label="Buscar en el catálogo" placeholder="Buscar medicamentos..." />` y botón de envío `aria-label="Buscar"` (`type="submit"`).
  - Al enviar con término `"Ibuprofeno"`, navega vía SPA a `/catalogo?q=Ibuprofeno`; si está vacío, navega a `/catalogo`.
- **Mini-carrito lateral (`CartDrawer.tsx`):**
  - Botón disparador en `<header>` (`type="button"`, `aria-label="Abrir mini-carrito"`, `aria-controls="storefront-cart-drawer"`, `aria-expanded={cartDrawerOpen}`) que abre `<CartDrawer />`.
  - Diálogo accesible: `id="storefront-cart-drawer"`, `role="dialog"`, `aria-modal="true"`, `aria-label="Mini-carrito"`.
  - Cierra al pulsar botón `aria-label="Cerrar mini-carrito"`, al pulsar tecla `Escape`, o al hacer clic en el backdrop o en un enlace de navegación.
  - Muestra los ítems de `cartQuery.data` agrupados (**Ofertas** primero `items_oferta`, luego **Regulares** `items_regulares`) con imagen local (fallback `PRODUCT_PLACEHOLDER_URL`), nombre, cantidad y monto en `S/`; si no hay ítems muestra `"Tu carrito está vacío"` y enlace a `/catalogo`.
  - Muestra resumen de `Subtotal` / `Total` en `S/` (`.tabular-nums`) y accesos SPA: `<Link to="/carrito">Ver carrito completo</Link>` y (cuando hay al menos 1 ítem) `<Link to="/checkout">Ir a pagar</Link>`. *(No ejecuta `POST /api/v1/checkout` al abrir el drawer, preservando `PA-06`.)*
- **Footer comercial estructurado (`<footer>` en `StorefrontLayout.tsx`):**
  - Reemplaza la línea única por un footer multi-columna responsive con:
    - `<BrandLogo size="sm" />` (o `variant="inverse"` según superficie oscura/clara con contraste WCAG AA `>= 4.5:1`).
    - Bloque de horarios y cobertura: **`"Atención digital 24/7"`** y **`"Cobertura por zonas"`**.
    - Bloque de enlaces rápidos: `<Link to="/catalogo">Catálogo</Link>`, `<Link to="/receta">Leer receta</Link>`, `<Link to="/carrito">Mi carrito</Link>`.
    - Bloque legal y pagos: **`"Política de privacidad (LPDP)"`**, **`"Solo reposición física"`** (cero reembolsos monetarios, `PRD §3.2`) y sello **`"Pago seguro Stripe"`**.

### 3. Auth Split-Screen (`/login`, `/registro`, `/activar`) — `AuthSplitCard.tsx` + páginas Auth

- **Componente `AuthSplitCard`** (`frontend/src/components/ui/AuthSplitCard.tsx` + `AuthSplitCard.module.css`, exportado desde `frontend/src/components/ui/index.ts`):
  - En desktop (`@media (min-width: 1024px)`): grilla de 2 columnas — panel izquierdo de marca clínica (`data-testid="auth-brand-panel"`, `<BrandLogo variant="inverse" size="md" />` + título/beneficios de confianza de Botica la Luz, **cero `<input>`** y todos los `<svg>` con `aria-hidden="true"`) + panel derecho con el formulario.
  - En móvil (`< 1024px`): tarjeta limpia de 1 columna sin desbordamiento horizontal.
- **Integración:** usada en `Login.tsx`, `Registro.tsx` y `Activar.tsx`, preservando al 100% todos los inputs (`Registro` sigue teniendo **exactamente 1 `<input>`**), labels, validaciones, mensajes exactos, bloque anti-enumeración (`ADR-0017`), redirección por rol (`getDefaultRouteForRole`) y `next` anti-Open-Redirect.
- **Aislamiento preservado:** `/restablecer` (`Restablecer.tsx` + `AuthIsolatedLayout.tsx`) **NO** se modifica.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Home hero y secciones | `<h1>Botica la Luz</h1>`, `<img src="/images/hero-botica.png" ... />`, enlace `"Leer receta médica (OCR)"` (`/receta`), sección `"Ofertas y Precios Bajos"`, enlaces únicos `"Iniciar sesión"`, `"Registrarme"`, `"Explorar catálogo"`, `"Ver carrito"` | Jira `KAN-30` §1 · `Kan20Auth.test.tsx` |
| Franja de confianza Home | `"Entrega por zona"`, `"Reserva de stock 24h"`, `"Retiro en botica"`, `"Pago seguro Stripe"` | Jira `KAN-30` §1 |
| Header buscador y `CartDrawer` | `input[aria-label="Buscar en el catálogo"]`, botón `aria-label="Abrir mini-carrito"`, diálogo `id="storefront-cart-drawer"` `role="dialog"` `aria-label="Mini-carrito"`, botón `aria-label="Cerrar mini-carrito"`, enlaces `"Ver carrito completo"` (`/carrito`) e `"Ir a pagar"` (`/checkout`), preservación `<Link to="/carrito" aria-live="polite">Carrito: N</Link>` | Jira `KAN-30` §2 · `Kan19Fase0.test.tsx` |
| Footer comercial | `"Atención digital 24/7"`, `"Cobertura por zonas"`, `"Política de privacidad (LPDP)"`, `"Solo reposición física"`, `"Pago seguro Stripe"` | Jira `KAN-30` §2 · `PRD §3.2` |
| Auth Split-Screen | `AuthSplitCard` exportado desde `src/components/ui/index.ts`, panel `data-testid="auth-brand-panel"`, `@media (min-width: 1024px)` en `AuthSplitCard.module.css` | Jira `KAN-30` §3 |

---

## Pruebas existentes que deben seguir 100 % en verde

```powershell
cd frontend
npm test
npm run build
```

*(Base a preservar: **27 archivos / 204 tests PASS** + nuevas pruebas `frontend/tests/Kan30HomeHeaderAuth.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan30HomeHeaderAuth.test.tsx`, `informes/TESTER-KAN-30.md` | `AGENTS.md` |
| **DEV** | `frontend/src/pages/{Home,Login,Registro,Activar}.{tsx,module.css}`, `frontend/src/layouts/StorefrontLayout.{tsx,module.css}`, `frontend/src/components/CartDrawer.{tsx,module.css}`, `frontend/src/components/ui/AuthSplitCard.{tsx,module.css}`, `frontend/src/components/ui/index.ts`, `informes/DEV-KAN-30.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-30.md`, `informes/VEREDICTO-KAN-30.md` | `AGENTS.md` |

> **Exclusiones estrictas:** No tocar `backend/**`, `AuthIsolatedLayout.tsx`, `Restablecer.tsx`, tests existentes, `accesos_user.txt` ni `SECURITY-REPORT.md`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial `KAN-30` (`SV2-B2` Bloque 2) | Pre-aprobación humana Épica `KAN-28` (2026-12-14) sobre `ADR-0021`, `ADR-0017` y `PA-06` | Usuario humano (2026-12-14) |
