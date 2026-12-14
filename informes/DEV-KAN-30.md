# Informe de Entrega DEV — KAN-30 (SV2-B2 Bloque 2: Home comercial, Header buscador + CartDrawer, Footer y Auth Split-Screen)

- **Unidad:** `KAN-30` (`SV2-B2`, Épica `KAN-28` — Storefront V2)
- **Contrato:** `contratos/CONTRATO-KAN-30.md` v1.0 (Aprobado)
- **Rama:** `feat/kan-30-home-header-drawer-footer-auth`
- **Rol:** `DEV` (caja negra estricta — sin lectura ni ejecución de `frontend/tests/Kan30HomeHeaderAuth.test.tsx`)

---

## 1. Resumen de entregables implementados

### 1.1 Home comercial viva (`frontend/src/pages/Home.tsx` + `Home.module.css`)
- **Hero comercial:**
  - Mantiene `<h1>Botica la Luz</h1>` y agrega la imagen local `<img src="/images/hero-botica.png" alt="Botica la Luz — Atención farmacéutica moderna" />` (cero URLs externas).
  - Buscador directo de portada (`<form role="search" aria-label="Buscar medicamentos en portada">`, `<input type="search" aria-label="Buscar medicamentos en portada" placeholder="Busca medicamentos o principio activo..." />` y botón `"Buscar"`), navegando vía SPA a `/catalogo?q={termino}` o `/catalogo` cuando está vacío.
  - CTA protagonista `<Link to="/receta">Leer receta médica (OCR)</Link>`.
  - Preservados exactamente los enlaces SPA únicos de estado guest (`"Iniciar sesión"` `/login`, `"Registrarme"` `/registro`, `"Explorar catálogo"` `/catalogo`, `"Ver carrito"` `/carrito`) y el estado autenticado (`"Sesión iniciada como {usuario.email}"` + botón `"Cerrar sesión"` llamando `clearSession()`).
- **Franja de confianza (4 pilares):** `"Entrega por zona"`, `"Reserva de stock 24h"`, `"Retiro en botica"` y `"Pago seguro Stripe"` con íconos `lucide-react` nominales (`aria-hidden="true"`).
- **Vitrina viva `<h2>Ofertas y Precios Bajos</h2>`:**
  - Consulta en vivo `buscarCatalogo('', null, 8)` con `useQuery` (`queryKey: ['home-ofertas']`, `retry: false`), con fallback defensivo de `QueryClientContext` para compatibilidad con montajes aislados en tests sin `QueryClientProvider`.
  - Prioriza productos con `descuento_porcentaje > 0 || precios_bajos` (cayendo a los primeros ítems si ninguno cumple).
  - Muestra imagen local con fallback `PRODUCT_PLACEHOLDER_URL`, nombre enlazado a `/catalogo/productos/${producto.id}`, badges `-{descuento}%` / `"Precios bajos"`, precio formateado en `S/` (`.tabular-nums`) y botón `aria-label="Agregar {nombre} al carrito"` (`"Agregar al carrito"`) que ejecuta `addCartItem(producto.id, 1)` e invalida `['carrito']`.
  - Degradación silenciosa ante error de red/backend sin ocultar el hero ni los enlaces principales.
  - Todos los `<svg>` llevan `aria-hidden="true"`.

### 1.2 Header con buscador global + Mini-carrito (`CartDrawer`) + Footer corporativo
- **`frontend/src/components/CartDrawer.tsx` + `CartDrawer.module.css`:**
  - Diálogo accesible `id="storefront-cart-drawer"`, `role="dialog"`, `aria-modal="true"`, `aria-label="Mini-carrito"`.
  - Cierra mediante botón `aria-label="Cerrar mini-carrito"`, tecla `Escape`, clic en backdrop o clic en enlaces SPA.
  - Muestra primero **Ofertas** (`items_oferta`) y luego **Regulares** (`items_regulares`) con imagen local (fallback `PRODUCT_PLACEHOLDER_URL`), nombre, cantidad y subtotal en `S/` (`.tabular-nums`); en vacío muestra `"Tu carrito está vacío"` y enlace a `/catalogo`.
  - Muestra resumen `Subtotal`, `Ahorro` (si aplica) y `Total` en `S/`, con enlaces SPA `"Ver carrito completo"` (`/carrito`) e `"Ir a pagar"` (`/checkout`, solo si hay ítems), sin invocar `POST /api/v1/checkout` al abrir (`PA-06`).
- **`frontend/src/layouts/StorefrontLayout.tsx` + `StorefrontLayout.module.css`:**
  - Conserva el botón de menú móvil (`aria-label="Abrir menú de navegación"`, `aria-expanded={drawerOpen}`) como el **primer `button[aria-expanded]` dentro de `<header>`** (`Kan19Fase0.test.tsx`).
  - Conserva `<Link to="/carrito" aria-live="polite">Carrito: {cartCount}</Link>`, `VITE_ENABLE_RECLAMOS`, `"Panel operativo"`, sesión y modo `focused` en `/checkout` (sin buscador global ni mini-carrito).
  - Agrega buscador global en `<header>` (`input[aria-label="Buscar en el catálogo"]`) navegando a `/catalogo?q=...` y botón disparador `aria-label="Abrir mini-carrito"` (`aria-controls="storefront-cart-drawer"`, `aria-expanded={cartDrawerOpen}`).
  - Reemplaza el footer de una línea por un footer comercial multi-columna con `<BrandLogo size="sm" />`, `"Atención digital 24/7"`, `"Cobertura por zonas"`, enlaces rápidos (`Catálogo`, `Leer receta`, `Mi carrito` en modo `standard`), `"Política de privacidad (LPDP)"`, `"Solo reposición física"` y `"Pago seguro Stripe"`.

### 1.3 Auth Split-Screen (`AuthSplitCard` + `Login`, `Registro`, `Activar`)
- **`frontend/src/components/ui/AuthSplitCard.tsx` + `AuthSplitCard.module.css` + `ui/index.ts`:**
  - Exportados `AuthSplitCard` y `AuthSplitCardProps` desde `frontend/src/components/ui/index.ts`.
  - En `@media (min-width: 1024px)` renderiza grilla de 2 columnas con panel izquierdo `data-testid="auth-brand-panel"` (`<BrandLogo variant="inverse" size="md" />` + beneficios clínicos, cero `<input>` y todos los `<svg>` con `aria-hidden="true"`) y panel derecho de formulario; en `< 1024px` apila limpiamente en 1 columna.
- **Integración en `Login.tsx`, `Registro.tsx` y `Activar.tsx` (y sus CSS Modules):**
  - Preservados todos los inputs (`Registro.tsx` conserva exactamente 1 `<input>`), validaciones, bloque anti-enumeración (`ADR-0017`), `getDefaultRouteForRole`, protección anti-Open-Redirect de `?next=` y requisitos en tiempo real de contraseña.
  - Intactos `AuthIsolatedLayout.tsx` y `Restablecer.tsx`.

---

## 2. Verificaciones ejecutadas

1. **Build de producción (`tsc && vite build`)**:
   - Comando: `Set-Location frontend; npm run build`
   - Resultado: **EXIT 0** (0 errores TypeScript, 0 dependencias npm nuevas).
2. **Invariantes estáticas**:
   - Cero `style={{` inline en todos los archivos modificados/creados.
   - Cero `import *` desde `lucide-react` y cero `placehold.co`.
   - Confirmado `@media (min-width: 1024px)` en `frontend/src/components/ui/AuthSplitCard.module.css`.
   - Confirmado cero invocaciones a `checkoutCart` o `/api/v1/checkout` en `CartDrawer.tsx` y `StorefrontLayout.tsx`.
3. **Cumplimiento de caja negra y propiedad de rutas**:
   - No se leyó, modificó ni ejecutó `frontend/tests/Kan30HomeHeaderAuth.test.tsx` ni ningún archivo bajo `frontend/tests/**`.
   - No se tocaron `backend/**`, `AuthIsolatedLayout.tsx`, `Restablecer.tsx`, `SECURITY-REPORT.md`, `accesos_user.txt`, `contratos/**`, `docs/**` ni `adrs/**`.

---

## 3. Arbitraje Vuelta 1 (Regresión `StorefrontLayout` modo `focused`)
- **Hallazgo:** En modo enfocado (`/checkout`, `isFocusedCheckout === true`), el footer repetía el texto `"Pago seguro Stripe"` ya presente en el header enfocado, causando colisión de duplicidad en la regresión existente (`Kan19Fase0.test.tsx:907`).
- **Corrección aplicada (`frontend/src/layouts/StorefrontLayout.tsx`):** En modo `focused` (`isFocusedCheckout === true`), el `<footer>` renderiza la línea compacta original sin repetir `"Pago seguro Stripe"` (`Botica la Luz · Atención digital 24/7 · Política de privacidad (LPDP) · Solo reposición física`), preservando intacto el footer corporativo multi-columna completo con `"Pago seguro Stripe"` en modo `standard`.
- **Verificación post-corrección:** `cd frontend && npm run build` ejecutado nuevamente con **EXIT 0**.
