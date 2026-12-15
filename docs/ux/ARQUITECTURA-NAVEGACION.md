# Arquitectura de Información y Navegación — Botica la Luz

**Versión:** 1.1  
**Fecha:** 14/12/2026  
**Rol autor:** Diseñador/UX  
**Insumos verificados:** `PRD.md` (v1.9), `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (v1.1 — Cerrado/Aprobado), `docs/ba/VALIDACION-CC-01-HU-12.md`, `frontend/src/App.tsx`, `frontend/src/layouts/BackofficeLayout.tsx`, `frontend/src/layouts/AuthIsolatedLayout.tsx`, `frontend/src/layouts/StorefrontLayout.tsx`, módulos RBAC en `backend/src/modules/*/auth.py` y `HUs/HU-01` a `HU-12`.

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
│   └── Autenticación (Auth Focus Shell / AuthIsolatedLayout)
│       ├── Iniciar sesión (/login) ──────────── Acceso con correo y contraseña (HU-01)
│       ├── Registro rápido (/registro) ──────── Correo + consentimiento obligatorio LPDP (HU-01, CC-01)
│       ├── Activar cuenta (/activar?token=...) ── Definición autónoma de contraseña (HU-01)
│       ├── Recuperar (/recuperar) ───────────── Solicitud de enlace único (HU-02)
│       ├── Restablecer (/restablecer?token=...) ── Formulario obligatorio aislado [AuthIsolatedLayout] (HU-02)
│       └── Cambiar contraseña (/cambiar-contrasena) ── Cambio obligatorio 1.er login staff [AuthIsolatedLayout] (HU-12)
│
├── 2. BACKOFFICE Y OPERACIÓN (BackofficeLayout filtrado por RBAC — 6 roles oficiales CC-01 v1.1)
│   ├── Buzón de despacho (/backoffice/despacho) ── Consolidación por zona y lotes [admin, farmaceutico] (HU-08, HU-12)
│   ├── Hoja de ruta motorizado (/despacho) ─────── Pendientes FIFO, mis pedidos e inspección [solo motorizado — H-01] (HU-08, HU-09)
│   ├── Inventario contingencia (/backoffice/inventario) ── Búsqueda, ajuste stock y PA-02 [admin, operador] (HU-10, HU-12)
│   │   ├── Nuevo producto (/backoffice/inventario/nuevo) ── Alta manual completa [admin, operador] (HU-10)
│   │   └── Editar producto (/backoffice/inventario/:id/editar) ── Edición comercial/clínica [admin, operador] (HU-10)
│   ├── Panel de reclamos (/backoffice/reclamos) ── Seguimiento y escalados [admin, farmaceutico, operador] (HU-09, HU-12)
│   ├── Reportería (/backoffice/reportes) ───────── Ventas, balance e inventario crítico [admin, supervisor, farmaceutico, operador] (HU-11, HU-12)
│   └── Usuarios y Perfiles (/backoffice/usuarios) ── Gestión staff/clientes y perfiles predefinidos [solo admin] (HU-12)
│       ├── Nuevo usuario staff (/backoffice/usuarios/nuevo) ── Alta exclusiva de staff DP-2 [solo admin] (HU-12)
│       └── Gestionar usuario (/backoffice/usuarios/:id/editar) ── Rol staff, baja lógica y soporte [solo admin] (HU-12)
│
└── 3. UTILIDAD OPERATIVA
    └── Estado del sistema (/salud) ─────────────── Diagnóstico MySQL/RabbitMQ [exclusivo admin, supervisor — DA-01 B] (HealthStatus)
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
- **Modo aislado (`AuthIsolatedLayout`) para `/restablecer` y `/cambiar-contrasena` (HU-02 CA-3 y HU-12 CA-5):** En `/restablecer?token=...` y en `/cambiar-contrasena` (primer inicio de sesión obligatorio del staff con `debe_cambiar_password = true`), **NO se renderizan enlaces de navegación a la tienda ni al Backoffice** en la cabecera; solo se muestra la marca `Botica la Luz` hasta completar el cambio de contraseña (o cerrar sesión en `/cambiar-contrasena` / solicitar nuevo enlace en `/restablecer`).
- **Modo enfocado para `/checkout`:** Cabecera reducida (logo + enlace `"Volver al carrito"` + indicador visual de pago seguro Stripe) para minimizar abandonos y distracciones durante el pago.
- **Acceso rápido a Backoffice (`Panel operativo`):** Si un usuario autenticado con rol de staff ingresa a una ruta del Storefront, el menú de cuenta muestra un enlace discreto `"Panel operativo"` hacia su ruta principal de Backoffice: `admin` y `supervisor` → `/backoffice/reportes`, `farmaceutico` → `/backoffice/despacho`, `operador` → `/backoffice/inventario`, `motorizado` → `/despacho`.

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
|  * Usuarios y Perfiles*|  (* Visible EXCLUSIVAMENTE para rol === "admin", entre Reportes       |
|------------------------|     y Estado del sistema — HU-12 / CC-01 v1.1)                        |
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

#### Reglas de filtrado RBAC del `BackofficeLayout` (Matriz oficial de 6 roles — `CC-01 v1.1` / `PA-10` resuelto)

Según `HU-12`, `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.1`, `2026-12-14`) y `docs/ba/VALIDACION-CC-01-HU-12.md`:

| Ítem de navegación | Ruta | `guest` | `cliente` | `motorizado` | `operador` | `farmaceutico` | `supervisor` | `admin` |
|---|---|---|---|---|---|---|---|---|
| **Buzón de despacho** | `/backoffice/despacho` | ❌ | ❌ | ❌ | ❌ (`403`) | ✅ *(inicio)* | ❌ (`403`) | ✅ |
| **Hoja de ruta (Motorizado)** | `/despacho` | ❌ | ❌ | ✅ *(inicio)* | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403` — `H-01`) |
| **Inventario (Contingencia + PA-02)** | `/backoffice/inventario` | ❌ | ❌ | ❌ | ✅ *(inicio)* | ❌ (`403`) | ❌ (`403`) | ✅ |
| **Panel de reclamos** | `/backoffice/reclamos` | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ (`403`) | ✅ |
| **Reportes y métricas** | `/backoffice/reportes` | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ *(inicio)* | ✅ *(inicio)* |
| **Usuarios y Perfiles** *(exclusivo `admin`)* | `/backoffice/usuarios` | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ✅ |
| **Estado del sistema** | `/salud` | ❌ (`403` — `DA-01 B`) | ❌ (`403` — `DA-01 B`) | ❌ (`403` — `DA-01 B`) | ❌ (`403` — `PA-10`/`DA-01 B`) | ❌ (`403` — `PA-10`/`DA-01 B`) | ✅ | ✅ |
| **Ver tienda pública** | `/` | — | — | ✅ | ✅ | ✅ | ✅ | ✅ |

> **Nota 1 (Resolución oficial `CC-01 v1.2` / `PA-10` / `H-01`):** El antiguo hallazgo de consistencia UX ↔ Backend queda resuelto con el catálogo oficial de **6 perfiles predefinidos** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`). El `BackofficeLayout` filtra el menú estrictamente según `usuario.rol`, ocultando ítems sin permiso y mostrando **`403 Acceso restringido`** ante navegación directa por URL, con botón de retorno a la ruta principal del rol (`admin`/`supervisor` → `/backoffice/reportes`, `farmaceutico` → `/backoffice/despacho`, `operador` → `/backoffice/inventario`, `motorizado` → `/despacho`, `cliente` → `/catalogo`, `guest` → `/login`). Se ratifica `H-01`: `/despacho` es **exclusivo de `motorizado`** (`admin` recibe `403`, consistente con Gate 13/12/2026 y `Kan19Fase0.test.tsx:981`).  
> **Nota técnica cerrada (`DA-01 B`, Gate Humano 14/12/2026):** Se retira la excepción standalone `DP-4a` de `/salud` en `BackofficeLayout.tsx`. `/salud` queda restringido **exclusivamente** a `admin` y `supervisor`; cualquier otro rol (`guest`, `cliente`, `motorizado`, `farmaceutico`, `operador`) recibe **`403 Acceso restringido`**.  
> **Nota de orden de menú para `admin`:** `Despacho` → `Inventario` → `Reclamos` *(si feature flag activo)* → `Reportes` → **`Usuarios y Perfiles`** → `Estado del sistema` → `Ver tienda pública`.

---

## 3. Mapa Completo de Navegación y Continuidad de Rutas

Preserva **el 100% de las 22 rutas existentes en `frontend/src/App.tsx`** e incorpora las **4 nuevas rutas de `HU-12`** (`#23` a `#26`, con *code-splitting* `React.lazy` en las rutas de Backoffice según `ADR-0021`):

| # | Ruta exacta (`App.tsx`) | Componente actual / propuesto | Shell asignado | HU asociada | Acceso / Rol | Origen principal | Destinos salientes |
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
| 10 | `/registro` | `Registro` | `StorefrontLayout` (Auth Focus) | HU-01, HU-12 (`CC-01`) | Invitado (`guest`) | Header / Home / Login | `/login` (`Inicia sesión`), `/recuperar` (`Recuperar contraseña`) |
| 11 | `/activar` | `Activar` | `StorefrontLayout` (Auth Focus) | HU-01 | Enlace de correo (`?token=...`) | Correo de activación | `/login` (`Ir a iniciar sesión`) |
| 12 | `/login` | `Login` | `StorefrontLayout` (Auth Focus) | HU-01, HU-02, HU-12 | Invitado (`guest`) | Header / Home / Registro / Activar / OCR | `/` (o redirección post-login según rol), `/cambiar-contrasena` (si `debe_cambiar_password=true`), `/recuperar`, `/registro` |
| 13 | `/recuperar` | `Recuperar` | `StorefrontLayout` (Auth Focus) | HU-02 | Invitado (`guest`) | `/login` (`¿Olvidaste tu contraseña?`), `/restablecer` | `/login` |
| 14 | `/restablecer` | `Restablecer` | **`AuthIsolatedLayout` (sin nav)** | HU-02 | Enlace de correo (`?token=...`) | Correo de recuperación | `/login` (en éxito) o `/recuperar` (si enlace inválido/expirado) |
| 15 | `/backoffice/despacho` | `BackofficeDespacho` | `BackofficeLayout` | HU-08, HU-12 | `admin`, `farmaceutico` | Sidebar Backoffice | Historial inline por pedido |
| 16 | `/despacho` | `Despacho` | `BackofficeLayout` (vista móvil-first) | HU-08, HU-09 | **Solo `motorizado`** (`admin` → `403`, `H-01`) | Sidebar / Login motorizado | Historial inline + sección `Validación física en campo` |
| 17 | `/backoffice/inventario` | `BackofficeInventario` | `BackofficeLayout` | HU-10, HU-12 | `admin`, `operador` | Sidebar Backoffice | `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar` |
| 18 | `/backoffice/inventario/nuevo` | `ProductoForm` | `BackofficeLayout` | HU-10, HU-12 | `admin`, `operador` | `/backoffice/inventario` | `/backoffice/inventario` (`Volver al inventario` / al guardar) |
| 19 | `/backoffice/inventario/:id/editar` | `ProductoForm` | `BackofficeLayout` | HU-10, HU-12 | `admin`, `operador` | `/backoffice/inventario` (`Editar`) | `/backoffice/inventario` (`Volver al inventario` / al guardar) |
| 20 | `/backoffice/reclamos` | `BackofficeReclamos` | `BackofficeLayout` | HU-09, HU-12 | `admin`, `farmaceutico`, `operador` | Sidebar Backoffice | Detalle expandible + enlaces de evidencias (foto/comprobante) |
| 21 | `/backoffice/reportes` | `BackofficeReportes` | `BackofficeLayout` | HU-11, HU-12 | `admin`, `supervisor`, `farmaceutico`, `operador` | Sidebar Backoffice | Solo lectura (CQRS) |
| 22 | `/salud` | `HealthStatus` | `BackofficeLayout` (`admin`, `supervisor`; `DP-4a` retirada — `DA-01 B`) | Infra/Sprint 0, HU-12 | **Solo `admin`, `supervisor`** (`403` para el resto) | Sidebar sistema | Refresco manual `Actualizar Estado` |
| 23 | `/backoffice/usuarios` | `BackofficeUsuarios` *(nuevo — `React.lazy`)* | `BackofficeLayout` | HU-12 | **Solo `admin`** (`403` resto) | Sidebar `Usuarios y Perfiles` | `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar` |
| 24 | `/backoffice/usuarios/nuevo` | `UsuarioForm` *(nuevo — `React.lazy`)* | `BackofficeLayout` | HU-12 | **Solo `admin`** (`403` resto) | `/backoffice/usuarios` (`Nuevo usuario de staff`) | `/backoffice/usuarios` (`Volver a Usuarios y Perfiles` / al crear) |
| 25 | `/backoffice/usuarios/:id/editar` | `UsuarioEditar` *(nuevo — `React.lazy`)* | `BackofficeLayout` | HU-12 | **Solo `admin`** (`403` resto) | `/backoffice/usuarios` (`Editar` / `Ver/Estado`) | `/backoffice/usuarios` (`Volver a Usuarios y Perfiles` / al guardar) |
| 26 | `/cambiar-contrasena` | `CambiarContrasena` *(nuevo)* | **`AuthIsolatedLayout` (sin nav tienda ni Backoffice)** | HU-12 | Staff autenticado con `debe_cambiar_password = true` | Redirección obligatoria desde `/login` (o intento de acceso operativo con flag activo) | Módulo principal del rol (tras recibir nuevo JWT `LoginResponse` — `DA-02 A`) y `Cerrar sesión` |

---

## 4. Redirecciones y Flujos Críticos de Navegación

1. **Compra directa desde catálogo (Camino crítico MVP):**
   `/` → `/catalogo` (búsqueda difusa + `Agregar al carrito` sin salir) → `/catalogo/productos/:id` (opcional, revisar contraindicaciones y receta) → `/carrito` (`Productos en Oferta` arriba + reserva 24h) → `/checkout` (entrega + Stripe Sandbox) → `/pedidos/:numero`.
2. **Compra automatizada por receta médica (HU-06):**
   `/receta` (o bloque `Leer receta` en `/carrito`) → adjuntar foto/PDF → si hay stock completo, redirección automática a `/carrito` → `/checkout`. Si falta algún producto (stock mixto o agotado), **no redirige** y muestra alerta de faltantes.
3. **Recuperación segura de contraseña (HU-02):**
   `/login` → clic en `"¿Olvidaste tu contraseña?"` → `/recuperar` → correo con token único → `/restablecer?token=...` (shell aislado sin navegación de tienda) → tras actualizar, enlace a `/login`. Si token consumido/expirado → bloqueo del formulario + botón `"Solicitar nuevo enlace"` → `/recuperar`.
4. **Ciclo operativo logístico + sub-flujo de reclamos (HU-08 + HU-09 + HU-12):**
   Pedido confirmado entra en `/backoffice/despacho` (`Registrado`) → `farmaceutico` o `admin` agrupa por zona y asigna lote (`Preparando producto`) → `motorizado` opera en `/despacho` (`En camino` → `Entregado`). Solo tras `Entregado`, el cliente puede abrir `/reclamos/nuevo` → genera reposición → `motorizado` registra `Validación física en campo` en `/despacho` → si alcanza 3 intentos adicionales con falla, escala a `/backoffice/reclamos` (`Escalado a supervisión`, atendido por `admin`, `farmaceutico` u `operador`).
5. **Alta de staff y primer inicio de sesión obligatorio (HU-12):**
   `admin` en `/backoffice/usuarios` → `/backoffice/usuarios/nuevo` (asigna email, perfil de staff y contraseña inicial DP-2; nace `activo` con `debe_cambiar_password = true`) → el usuario de staff inicia sesión en `/login` → redirección obligatoria a `/cambiar-contrasena` (`AuthIsolatedLayout`, sin enlaces a tienda ni Backoffice; endpoints operativos bloqueados con `403` hasta completar) → define contraseña propia DP-2 distinta → accede a los módulos autorizados de su perfil (`PA-10`).
6. **Compatibilidad con tests de rutas aisladas:**
   Al envolver rutas en `StorefrontLayout` y `BackofficeLayout`, los tests unitarios que renderizan una página individual (`<MemoryRouter><Catalogo /></MemoryRouter>`) seguirán funcionando porque el `<main>` o landmarks propios de la página no deben romperse si la página se monta con o sin el Layout padre (evitar duplicar `<main>` anidados cuando el layout está activo: el layout provee `<header>`, `<nav>`, `<footer>` y contenedor visual, o bien las páginas usan contenedor interno y el layout provee el `<main id="main-content">`).
