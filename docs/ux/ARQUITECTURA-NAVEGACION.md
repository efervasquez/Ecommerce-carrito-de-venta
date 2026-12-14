# Arquitectura de Información y Navegación — Botica la Luz

**Versión:** 1.0  
**Fecha:** 13/12/2026  
**Rol autor:** Diseñador/UX  
**Insumos verificados:** `PRD.md` (v1.8), `frontend/src/App.tsx`, `frontend/src/store/useAuthStore.ts`, módulos RBAC en `backend/src/modules/*/auth.py` y `HUs/HU-01` a `HU-11`.

---

## 1. Arquitectura de Información (AI)

La plataforma web responsive de **Botica la Luz** se organiza en **dos grandes dominios de experiencia**, más un modo enfocado sin distracciones para flujos transaccionales y de seguridad crítica:

```text
Botica la Luz (Web App Responsive)
│
├── 1. STOREFRONT (StorefrontLayout) — Clientes invitados (guest) y clientes autenticados
│   ├── Inicio (/) ─────────────────────── Punto de entrada, estado de sesión y accesos directos
│   ├── Catálogo (/catalogo) ───────────── Buscador Fuzzy Search + scroll infinito (HU-03)
│   │   └── Detalle (/catalogo/productos/:id) ── Ficha clínica, receta, entrega y compra (HU-04)
│   ├── Leer Receta OCR (/receta) ──────── Carga foto/PDF, cruce de stock y redirección (HU-06)
│   ├── Carrito (/carrito) ─────────────── Ofertas prioritarias, regulares, OCR y reserva 24h (HU-05)
│   ├── Checkout (/checkout) ───────────── Entrega + Stripe Sandbox Elements (HU-07)
│   │   └── Confirmación (/pedidos/:numero) ──── Resumen de pedido confirmado (HU-07)
│   ├── Reclamos cliente (/reclamos) ───── Historial de reclamos post-entrega (HU-09)
│   │   └── Nuevo reclamo (/reclamos/nuevo) ──── Evidencia foto + comprobante, cero reembolsos (HU-09)
│   └── Autenticación (Auth Focus Shell)
│       ├── Iniciar sesión (/login) ──────────── Acceso con correo y contraseña (HU-01)
│       ├── Registro rápido (/registro) ──────── Solo correo electrónico (HU-01)
│       ├── Activar cuenta (/activar?token=...) ── Definición autónoma de contraseña (HU-01)
│       ├── Recuperar (/recuperar) ───────────── Solicitud de enlace único (HU-02)
│       └── Restablecer (/restablecer?token=...) ── Formulario obligatorio aislado (HU-02)
│
├── 2. BACKOFFICE Y OPERACIÓN (BackofficeLayout filtrado por RBAC)
│   ├── Buzón de despacho (/backoffice/despacho) ── Consolidación por zona y asignación lotes [admin] (HU-08)
│   ├── Hoja de ruta motorizado (/despacho) ─────── Pendientes FIFO, mis pedidos e inspección [motorizado, admin] (HU-08, HU-09)
│   ├── Inventario contingencia (/backoffice/inventario) ── Búsqueda y ajuste manual stock [admin] (HU-10)
│   │   ├── Nuevo producto (/backoffice/inventario/nuevo) ── Alta manual completa [admin] (HU-10)
│   │   └── Editar producto (/backoffice/inventario/:id/editar) ── Edición comercial/clínica [admin] (HU-10)
│   ├── Panel de reclamos (/backoffice/reclamos) ── Seguimiento y escalados a supervisión [admin] (HU-09)
│   └── Reportería (/backoffice/reportes) ───────── Ventas, balance de estados e inventario crítico [admin, supervisor] (HU-11)
│
└── 3. UTILIDAD OPERATIVA
    └── Estado del sistema (/salud) ─────────────── Diagnóstico de MySQL y RabbitMQ (HealthStatus)
```

---

## 2. Los 2 App Shells Persistentes

### 2.1 `StorefrontLayout` (Clientes autenticados e invitados `guest`)

Diseñado para maximizar conversión, confianza clínica y rapidez en búsquedas y compras 24/7.

#### Desktop (`1440px`)
```text
+------------------------------------------------------------------------------------------------+
| [+] Botica la Luz  | Catálogo | Leer receta | Mis reclamos*   | [Carrito: N] | Cuenta / Login  |
+------------------------------------------------------------------------------------------------+
| <main id="main-content"> (max-width: 1200px centrado)                                          |
|   ... contenido de la ruta activa ...                                                          |
+------------------------------------------------------------------------------------------------+
| Botica la Luz · Atención digital 24/7 · Política de privacidad (LPDP) · Solo reposición física |
+------------------------------------------------------------------------------------------------+
* "Mis reclamos" visible solo cuando el usuario está autenticado con rol cliente.
```

#### Móvil (`375px`)
```text
+---------------------------------------+
| [=] [+] Botica la Luz   [Carrito: N]  |
+---------------------------------------+
| <main id="main-content">              |
|   ... contenido 1 columna ...         |
+---------------------------------------+

Drawer lateral (al pulsar [=]):
+-------------------------------+
| Botica la Luz            [X]  |
|-------------------------------|
| > Inicio                      |
| > Catálogo                    |
| > Leer receta                 |
| > Carrito (N)                 |
| > Mis reclamos (si cliente)   |
|-------------------------------|
| [Si guest]                    |
|   Iniciar sesión              |
|   Registrarme                 |
| [Si autenticado]              |
|   usuario@correo.com          |
|   Ir a Backoffice (si rol op.)|
|   Cerrar sesión               |
+-------------------------------+
```

#### Reglas del `StorefrontLayout`
- **Contador global del carrito (`Carrito: N`):** Siempre visible en la barra superior (`aria-live="polite"`), sincronizado con la query `['carrito']` para cumplir HU-03 (actualizar contador sin sacar al cliente del catálogo).
- **Modo enfocado para `/restablecer` (Regla estricta HU-02 CA-3):** En `/restablecer?token=...`, **NO se renderizan enlaces de navegación a la tienda** en la cabecera; solo se muestra la marca `Botica la Luz` sin salida a catálogo/carrito hasta que el usuario defina y confirme su nueva contraseña (o sea dirigido a solicitar nuevo enlace si el token expiró).
- **Modo enfocado para `/checkout`:** Cabecera reducida (logo + enlace `"Volver al carrito"` + indicador visual de pago seguro Stripe) para minimizar abandonos y distracciones durante el pago.
- **Acceso rápido a Backoffice:** Si un usuario autenticado con rol `admin`, `supervisor` o `motorizado` ingresa a una ruta del Storefront, el menú de cuenta muestra un enlace discreto `"Panel operativo"` hacia su ruta principal de Backoffice.

---

### 2.2 `BackofficeLayout` (Operación interna filtrada por RBAC)

Diseñado para productividad operativa, escaneo rápido de alertas y segregación estricta por rol (**AGENTS.md §5 y §8**).

#### Desktop (`1440px`)
```text
+------------------------+-----------------------------------------------------------------------+
| [+] Botica la Luz      | [Título del módulo actual]              | [Rol] usuario@botica  [Salir]|
|     Backoffice         +-----------------------------------------------------------------------+
|------------------------| <main id="main-content"> (max-width: 1360px, padding: 24px)            |
| OPERACIÓN              |                                                                       |
|  * Despacho (Buzón)    |   ... tablas, filtros, tarjetas KPI, formularios de contingencia ...  |
|  * Hoja de ruta        |                                                                       |
|  * Inventario manual   |                                                                       |
|  * Reclamos            |                                                                       |
|  * Reportes            |                                                                       |
|------------------------|                                                                       |
| SISTEMA                |                                                                       |
|  * Estado del sistema  |                                                                       |
|  * Ver tienda pública  |                                                                       |
+------------------------+-----------------------------------------------------------------------+
```

#### Móvil (`375px`) — Crítico para el rol `motorizado` en campo (HU-08 / HU-09)
```text
+---------------------------------------+
| [=] Hoja de ruta       [Motorizado]   |
+---------------------------------------+
| <main id="main-content">              |
|   (Controles táctiles >= 44px para    |
|    operación con una mano en campo)   |
+---------------------------------------+
```

#### Reglas de filtrado RBAC del `BackofficeLayout`

Según la implementación verificada en `backend/src/modules/*/auth.py` y los requisitos de `PRD.md` / `HUs`:

| Ítem de navegación | Ruta | `guest` | `cliente` | `motorizado` | `supervisor` | `admin` |
|---|---|---|---|---|---|---|
| **Buzón de despacho** | `/backoffice/despacho` | ❌ | ❌ | ❌ | ⚠️ *(ver nota 1)* | ✅ |
| **Hoja de ruta (Motorizado)** | `/despacho` | ❌ | ❌ | ✅ *(inicio)* | ❌ | ✅ |
| **Inventario (Contingencia)** | `/backoffice/inventario` | ❌ | ❌ | ❌ | ⚠️ *(ver nota 1)* | ✅ |
| **Panel de reclamos** | `/backoffice/reclamos` | ❌ | ❌ | ❌ | ⚠️ *(ver nota 1)* | ✅ |
| **Reportes y métricas** | `/backoffice/reportes` | ❌ | ❌ | ❌ | ✅ *(inicio)* | ✅ *(inicio)* |
| **Estado del sistema** | `/salud` | ℹ️ *(ruta directa)* | ℹ️ | ❌ | ✅ | ✅ |

> **Nota 1 (Hallazgo de consistencia UX ↔ Backend RBAC):** En `PRD.md` §4 y `HU-08` / `HU-10` / `HU-11` se mencionan perfiles como *Administrador de Pedidos / Farmacéutico / Operador de Stock / Supervisor*, mientras que en el backend actual `reportes/auth.py` habilita `{"admin", "supervisor"}`, `despacho/auth.py` habilita `{"admin", "motorizado"}` e `inventario/auth.py` exige `"admin"`.  
> **Decisión de diseño:** El `BackofficeLayout` debe filtrar el menú estrictamente según los permisos efectivos del `usuario.rol` devuelto por `/auth/login`, ocultando ítems sin permiso y mostrando un estado claro de **403 Acceso restringido** (con botón de retorno al módulo permitido o a `/login`) si se intenta acceder por URL directa. Se documenta como punto para alineación PM/ARCH si se incorporan roles granulares (`farmaceutico`, `operador_stock`) en futuras iteraciones.

---

## 3. Mapa Completo de Navegación y Continuidad de Rutas

Preserva **el 100% de las 22 rutas existentes en `frontend/src/App.tsx`** sin renombrar parámetros ni romper enlaces o pruebas existentes:

| # | Ruta exacta (`App.tsx`) | Componente actual | Shell asignado | HU asociada | Acceso / Rol | Origen principal | Destinos salientes |
|---|---|---|---|---|---|---|---|
| 1 | `/` | `Home` | `StorefrontLayout` | HU-01 | Público (`guest`, todos) | Entrada raíz / Logo | `/catalogo`, `/carrito`, `/receta`, `/login`, `/registro`, Backoffice según rol |
| 2 | `/catalogo` | `Catalogo` | `StorefrontLayout` | HU-03 | Público | Header / Home | `/catalogo/productos/:id`, `/carrito`, `/receta` |
| 3 | `/catalogo/productos/:id` | `DetalleProducto` | `StorefrontLayout` | HU-04 | Público | Tarjeta en `/catalogo` o ítem en `/carrito` | `/catalogo`, `/carrito` |
| 4 | `/carrito` | `Carrito` | `StorefrontLayout` | HU-05, HU-06 | Público (`guest` y `cliente`) | Header / Catálogo / Detalle / Redirección OCR | `/catalogo`, `/catalogo/productos/:id`, `/checkout`, `/login` (desde OCR si guest) |
| 5 | `/receta` | `OcrReceta` | `StorefrontLayout` | HU-06 | Público (requiere login para procesar) | Header `"Leer receta"` / Home | `/carrito` (automático en éxito), `/login` (si no autenticado) |
| 6 | `/checkout` | `Checkout` | `StorefrontLayout` (modo enfocado) | HU-07, HU-05 | Público (`guest` y `cliente`) | `/carrito` (`Continuar al pago`) | `/pedidos/:numero`, `/carrito` (`Volver al carrito`) |
| 7 | `/pedidos/:numero` | `Confirmacion` | `StorefrontLayout` | HU-07 | Cliente / sesión que compró | `/checkout` (`Ver detalle del pedido`) | `/catalogo` (`Seguir comprando`) |
| 8 | `/reclamos` | `Reclamos` | `StorefrontLayout` | HU-09 | Autenticado (`cliente`) | Menú cuenta `"Mis reclamos"` / `/reclamos/nuevo` | `/reclamos/nuevo` (`Registrar un reclamo`) |
| 9 | `/reclamos/nuevo` | `ReclamoNuevo` | `StorefrontLayout` | HU-09 | Autenticado (`cliente`) | `/reclamos` (opcional `?pedido_numero=...`) | `/reclamos` (`Ver mis reclamos`) |
| 10 | `/registro` | `Registro` | `StorefrontLayout` (Auth Focus) | HU-01 | Invitado (`guest`) | Header / Home / Login | `/login` (`Inicia sesión`) |
| 11 | `/activar` | `Activar` | `StorefrontLayout` (Auth Focus) | HU-01 | Enlace de correo (`?token=...`) | Correo de activación | `/login` (`Ir a iniciar sesión`) |
| 12 | `/login` | `Login` | `StorefrontLayout` (Auth Focus) | HU-01, HU-02 | Invitado (`guest`) | Header / Home / Registro / Activar / OCR | `/` (o redirección post-login según rol), `/recuperar`, `/registro` |
| 13 | `/recuperar` | `Recuperar` | `StorefrontLayout` (Auth Focus) | HU-02 | Invitado (`guest`) | `/login` (`¿Olvidaste tu contraseña?`), `/restablecer` | `/login` |
| 14 | `/restablecer` | `Restablecer` | **Auth Aislado (sin nav tienda)** | HU-02 | Enlace de correo (`?token=...`) | Correo de recuperación | `/login` (en éxito) o `/recuperar` (si enlace inválido/expirado) |
| 15 | `/backoffice/despacho` | `BackofficeDespacho` | `BackofficeLayout` | HU-08 | `admin` | Sidebar Backoffice | Historial inline por pedido |
| 16 | `/despacho` | `Despacho` | `BackofficeLayout` (vista móvil-first) | HU-08, HU-09 | `motorizado`, `admin` | Sidebar / Login motorizado | Historial inline + sección `Validación física en campo` |
| 17 | `/backoffice/inventario` | `BackofficeInventario` | `BackofficeLayout` | HU-10 | `admin` | Sidebar Backoffice | `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar` |
| 18 | `/backoffice/inventario/nuevo` | `ProductoForm` | `BackofficeLayout` | HU-10 | `admin` | `/backoffice/inventario` | `/backoffice/inventario` (`Volver al inventario` / al guardar) |
| 19 | `/backoffice/inventario/:id/editar` | `ProductoForm` | `BackofficeLayout` | HU-10 | `admin` | `/backoffice/inventario` (`Editar`) | `/backoffice/inventario` (`Volver al inventario` / al guardar) |
| 20 | `/backoffice/reclamos` | `BackofficeReclamos` | `BackofficeLayout` | HU-09 | `admin` | Sidebar Backoffice | Detalle expandible + enlaces de evidencias (foto/comprobante) |
| 21 | `/backoffice/reportes` | `BackofficeReportes` | `BackofficeLayout` | HU-11 | `admin`, `supervisor` | Sidebar Backoffice | Solo lectura (CQRS) |
| 22 | `/salud` | `HealthStatus` | `BackofficeLayout` *(si staff)* o standalone | Infra/Sprint 0 | Operativo / diagnóstico | Sidebar sistema / acceso directo | Refresco manual `Actualizar Estado` |

---

## 4. Redirecciones y Flujos Críticos de Navegación

1. **Compra directa desde catálogo (Camino crítico MVP):**
   `/` → `/catalogo` (búsqueda difusa + `Agregar al carrito` sin salir) → `/catalogo/productos/:id` (opcional, revisar contraindicaciones y receta) → `/carrito` (`Productos en Oferta` arriba + reserva 24h) → `/checkout` (entrega + Stripe Sandbox) → `/pedidos/:numero`.
2. **Compra automatizada por receta médica (HU-06):**
   `/receta` (o bloque `Leer receta` en `/carrito`) → adjuntar foto/PDF → si hay stock completo, redirección automática a `/carrito` → `/checkout`. Si falta algún producto (stock mixto o agotado), **no redirige** y muestra alerta de faltantes.
3. **Recuperación segura de contraseña (HU-02):**
   `/login` → clic en `"¿Olvidaste tu contraseña?"` → `/recuperar` → correo con token único → `/restablecer?token=...` (shell aislado sin navegación de tienda) → tras actualizar, enlace a `/login`. Si token consumido/expirado → bloqueo del formulario + botón `"Solicitar nuevo enlace"` → `/recuperar`.
4. **Ciclo operativo logístico + sub-flujo de reclamos (HU-08 + HU-09):**
   Pedido confirmado entra en `/backoffice/despacho` (`Registrado`) → supervisor agrupa por zona y asigna lote (`Preparando producto`) → motorizado opera en `/despacho` (`En camino` → `Entregado`). Solo tras `Entregado`, el cliente puede abrir `/reclamos/nuevo` → genera reposición → motorizado registra `Validación física en campo` en `/despacho` → si alcanza 3 intentos adicionales con falla, escala a `/backoffice/reclamos` (`Escalado a supervisión`).
5. **Compatibilidad con tests de rutas aisladas:**
   Al envolver rutas en `StorefrontLayout` y `BackofficeLayout`, los tests unitarios que renderizan una página individual (`<MemoryRouter><Catalogo /></MemoryRouter>`) seguirán funcionando porque el `<main>` o landmarks propios de la página no deben romperse si la página se monta con o sin el Layout padre (evitar duplicar `<main>` anidados cuando el layout está activo: el layout provee `<header>`, `<nav>`, `<footer>` y contenedor visual, o bien las páginas usan contenedor interno y el layout provee el `<main id="main-content">`).
