# Control de Cambio 01 — HU-12: Gestión de Usuarios y Roles (RBAC)

| Campo | Valor |
|---|---|
| **ID de Control de Cambio** | `CC-01` (`Cambio-01`) |
| **Historia de Usuario asociada** | `HU-12` — Gestión de Usuarios y Roles (RBAC) — **✅ Formalizada:** `HUs/HU-12-gestion-usuarios-y-roles-rbac.md`; Jira `KAN-34` (Completado); PR #26 mergeado a `main` (`859d483`) |
| **Proyecto** | Plataforma E-commerce — Botica la Luz (`Ecommerce_DMC`) |
| **Versión actual del documento** | `v1.2` (Cerrado / Aprobado — Gate Humano completo: `DUDA-01..10`, `PA-08..12` y `DA-01..06`) |
| **Estado del Control de Cambio** | `Cerrado / Aprobado — Validado por PM, BA, UX y ARCH; ADRs enmendados; listo para CONTRATO-HU-12.md` |
| **Fecha de apertura** | `2026-12-14` |
| **Fecha de cierre y aprobación** | `2026-12-14` |
| **Última actualización** | `2026-12-14` |
| **Solicitante** | Usuario / Product Owner |
| **Documentos base consultados** | `AGENTS.md`, `PRD.md`, `TECH-DESIGN.md`, `adrs/0003-modelo-datos.md`, `adrs/0004-contratos-api.md`, `adrs/0015-lpdp.md`, `adrs/0017-tokens-seguridad.md`, `docs/ux/ARQUITECTURA-NAVEGACION.md`, `SECURITY-REPORT.md` |

---

## 1. Propósito y Contexto del Cambio

### 1.1 Situación actual (Línea base verificada en el repositorio)

Actualmente la plataforma cubre el catálogo, carrito, OCR, checkout/pagos, despacho, reclamos, inventario de contingencia y reportería (`HU-01` a `HU-11`), pero **no dispone de un módulo administrativo de gestión de usuarios ni mantenimiento de perfiles/roles**:

- **Autoregistro limitado a clientes (`HU-01`):** El endpoint `POST /api/v1/auth/registro` (`backend/src/modules/auth/repository.py`) crea exclusivamente cuentas con `rol = "cliente"` y `estado = "pendiente_activacion"`.
- **Alta de personal interno solo por seed/entorno:** Las cuentas operativas (`admin` y `motorizado`) se inicializan únicamente mediante variables de entorno en `backend/src/modules/despacho/seed.py` (`SEED_ADMIN_*`, `SEED_MOTORIZADO_*`). No existe mecanismo en UI ni API para crear cuentas `supervisor` u otros `admin`/`motorizado` en operación.
- **Modelo de datos actual (`backend/src/modules/auth/models.py`):** La tabla `usuarios` contiene únicamente las columnas `id`, `email`, `password_hash`, `rol` (`VARCHAR(32)`), `estado` (`pendiente_activacion`, `activo`, `suspendido`) y `creado_en`. No existe una tabla catálogo de perfiles/roles ni de permisos granulares.
- **Roles presentes hoy en código vs. documentación:**
  - En código backend y `frontend/src/layouts/BackofficeLayout.tsx` existen 4 roles efectivos: `cliente`, `motorizado`, `supervisor`, `admin`.
  - En `PRD.md`, `ADR-0003` y `ADR-0004` se mencionan adicionalmente perfiles funcionales (*farmacéutico*, *operador*) que hoy recaen operativamente sobre `admin` (documentado como hallazgo de consistencia en `docs/ux/ARQUITECTURA-NAVEGACION.md`, Nota 1).
- **Riesgos de seguridad relacionados ya identificados (`SECURITY-REPORT.md`):**
  - **S-05:** Los endpoints RBAC validan solo el claim `rol` del JWT sin revalidar estado ni rol vigente en MySQL (un usuario suspendido o degradado conserva privilegios hasta la expiración del JWT, 60 min por defecto).
  - **S-08:** `SeedRbacMiddleware` sobrescribe `rol`, `estado` y `password_hash` en cada arranque cuando `SEED_RBAC_USERS=true`, lo que puede revertir cambios hechos por un administrador.

### 1.2 Solicitud del usuario (Origen de `CC-01`)

El usuario solicita incorporar en el sistema (`HU-12`) una opción administrativa que permita:

1. **Realizar el mantenimiento de los perfiles del sistema** (y de los usuarios asociados a dichos perfiles).
2. **Crear nuevos usuarios exclusivamente para el staff de la botica** desde la plataforma, asignándoles su perfil/rol operativo correspondiente *(confirmado `v0.2`)*, con roles operativos separados: **`farmaceutico`** (despacha las medicinas) y **`operador`** (ingresa los inventarios y valida los stocks) *(confirmado `v0.3`)*.
3. **Mantener la autogestión de clientes con consentimiento informado:** los usuarios con rol `cliente` continúan registrándose y recuperando su contraseña por sí mismos mediante los botones propios de la pantalla de login (`HU-01` / `HU-02`), pero al registrarse el cliente debe ser informado de que el sistema podrá usar su información y **confirmar explícitamente** para poder continuar con el registro *(incorporado `v0.3`)*.
4. **Restringir el acceso exclusivamente al perfil `admin`:** solo un usuario autenticado con rol `admin` podrá ver la opción en el sistema, acceder al mantenimiento (cuyo listado incluye tanto al staff como la información de clientes registrados) y crear/gestionar nuevos usuarios del staff, con protección **anti-lockout** del propio `admin` *(confirmado `v0.3`)*.

Esto materializa el requisito fundacional declarado en `AGENTS.md §1` (*"módulo centralizado de generación de usuarios con control de permisos y roles (RBAC)"*).

---

## 2. Especificación Propuesta — Qué se va a realizar

> **Nota:** Definición **Cerrada y Aprobada (`v1.0`, `2026-12-14`)** con las 10 dudas (`DUDA-01` a `DUDA-10`) resueltas y validadas por el usuario. La especificación siguiente constituye la línea base aprobada para formalizar `HU-12`, actualizar documentación/ADRs/UX y redactar `contratos/CONTRATO-HU-12.md`.

### 2.1 Control de Acceso y Seguridad (RBAC Estricto)

1. **Acceso exclusivo para `admin`:**
   - **Frontend (`BackofficeLayout.tsx` y `App.tsx`):**
     - El ítem de navegación del módulo (ej. **"Usuarios y Perfiles"** → ruta propuesta `/backoffice/usuarios`) se renderizará **únicamente** cuando `usuario.rol === "admin"`.
     - Cualquier intento de acceso directo por URL desde un usuario `guest`, `cliente`, `motorizado` o `supervisor` mostrará la vista de acceso restringido `403 Acceso restringido` sin exponer datos ni controles del módulo.
   - **Backend (API `/api/v1/backoffice/usuarios` y `/api/v1/backoffice/perfiles` *si aplica*):**
     - Cada endpoint exigirá un middleware/dependencia RBAC estricta (`require_admin`):
       - Sin token o token inválido/expirado → `401 Unauthorized`.
       - Usuario autenticado con cualquier rol distinto de `admin` (`cliente`, `motorizado`, `supervisor`, etc.) → `403 Forbidden`.
2. **Protección de sesión y vigencia de privilegios — Revocación inmediata (`S-05`, Confirmado `v0.5`):**
   - Se corrige el hallazgo **S-05** dentro de `HU-12`: las dependencias de autorización revalidarán contra MySQL (mediante estado/rol vigente y/o `token_version` en `usuarios`) que el usuario siga `activo` y conserve su `rol` actual en cada petición protegida, de modo que suspender una cuenta o cambiar su perfil surta efecto **inmediato**.
3. **Reglas de integridad administrativa — Anti-lockout (Confirmado `v0.3`):**
   - Bloquear que un `admin` pueda suspenderse a sí mismo o quitarse el rol `admin` en su propia sesión activa, y garantizar siempre al menos un (`≥ 1`) `admin` activo en el sistema.
4. **Seed inicial no destructivo (`S-08`, Confirmado `v0.5`):**
   - `backend/src/modules/despacho/seed.py` pasa a modo *bootstrap* no destructivo: únicamente inserta la cuenta inicial si no existe previamente en BD, **sin sobrescribir** rol, estado ni contraseña de usuarios gestionados desde el Backoffice.
5. **Trazabilidad, auditoría y privacidad (`AGENTS.md §6, §7, §8`, `ADR-0015`, Confirmado `v0.5`):**
   - Logging estructurado en JSON con `correlation_id` por cada operación administrativa (creación, edición de perfil, cambio de estado, soporte de credenciales), **prohibiendo** registrar contraseñas, hashes o tokens.
   - Metadatos de auditoría persistidos en `usuarios`: `creado_por` (FK nullable a `usuarios.id`) y `actualizado_en` (`DATETIME` UTC). *(No se incluye tabla/pantalla separada de historial `auditoria_usuarios` en esta versión.)*
   - Cobertura mínima de pruebas automatizadas **≥ 85%** en el backend del módulo (obligatorio por `AGENTS.md §7` para seguridad y usuarios).
   - Validación estricta de payloads con `Pydantic` (backend) y `Zod` (frontend), política de contraseñas seguras **DP-2** (mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 dígito) y hash `bcrypt`.

### 2.2 Funcionalidades propuestas en el Módulo de Gestión de Usuarios y Perfiles

#### A. Gestión de Usuarios (Backoffice — solo `admin`)
1. **Listado y consulta de usuarios (Staff y Clientes — Confirmado `v0.3`, `v0.5`, `v0.6`):**
   - El listado administrativo **no excluye** a los usuarios con rol `cliente`: muestra tanto las cuentas del staff de la botica como las de los clientes registrados.
   - Tabla paginada o filtrable manteniendo los campos actuales del usuario (`DUDA-05 = A`, minimización LPDP): **correo electrónico, perfil/rol asignado, estado (`pendiente_activacion`, `activo`, `suspendido`) y fecha de creación** *(sin campos personales adicionales como nombre, teléfono o documento en esta versión)*.
   - Buscador por **correo electrónico** y filtros por **perfil/rol** (incluyendo `cliente` y perfiles de staff) y **estado**.
2. **Creación de nuevos usuarios (exclusivamente staff de la botica — Confirmado `v0.2`, `v0.3`, `v0.5`, `v0.6`):**
   - Formulario accesible solo para `admin` que permita registrar un nuevo usuario del personal interno indicando únicamente:
     - Correo electrónico único (validación de formato y duplicidad → `409 Conflict` si ya existe).
     - Perfil/rol a asignar **exclusivamente dentro del catálogo oficial de perfiles de staff de la botica**: `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado` *(el rol `cliente` queda excluido del selector en frontend y rechazado en backend con `422`/`400`)*.
     - **Contraseña inicial asignada por el `admin` + cambio obligatorio en el 1.er inicio de sesión (Confirmado `v0.5` / `v0.6` — `DUDA-03` Opción B):**
       - La contraseña inicial debe cumplir la política **DP-2** (mínimo 8 caracteres, 1 mayúscula, 1 minúscula y 1 número), se almacena con hash `bcrypt` (nunca en texto plano ni en logs) y la cuenta nace con `estado = "activo"` y `debe_cambiar_password = true`.
       - En el **primer inicio de sesión** del usuario de staff, el sistema exige obligatoriamente definir una nueva contraseña propia (cumpliendo política **DP-2** y distinta a la inicial) antes de habilitar el acceso a los módulos operativos; al completarlo, `debe_cambiar_password` pasa a `false` e incrementa `token_version`.
   - **Separación de canal para clientes (Confirmado `v0.2` y `v0.3`):** los clientes se autoregistran (confirmando el uso de su información, ver Sección 2.5) y recuperan su contraseña de forma autónoma mediante las opciones/botones de la pantalla de `/login` (`HU-01` y `HU-02`).
3. **Mantenimiento de usuarios existentes (Confirmado `v0.5` / `v1.1` — `DUDA-04`, `PA-08`):**
   - **Edición de perfil/rol (solo entre perfiles de staff — `PA-08` resuelto `v1.1`):** reasignar el rol únicamente entre los 5 perfiles de staff (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`) respetando la regla **anti-lockout**. El rol **`cliente` es inmutable**: no se puede promover un `cliente` a staff ni degradar un staff a `cliente` (sobre cuentas `cliente` se permite consulta, suspensión/reactivación y soporte de credenciales).
   - **Gestión de estado (activación / suspensión):** suspender cuentas (bloqueo inmediato de acceso vía `S-05`) y reactivar cuentas suspendidas (**baja lógica**, sin borrado físico, preservando integridad histórica de pedidos, despachos y reclamos).
   - **Acciones de soporte de credenciales:** reenviar enlace de activación (para cuentas `pendiente_activacion`, p. ej. clientes) y disparar restablecimiento de contraseña por correo (para cuentas `activo`).

#### B. Catálogo Oficial de Perfiles / Roles del Sistema (Confirmado `v0.3`, `v0.5` y `v1.1` — Perfiles Predefinidos)

Con `DUDA-01` resuelta en **Opción A** (`v0.5`) y **`PA-10` cerrado (`v1.1`)**, esta versión opera sobre **perfiles predefinidos del sistema** (sin CRUD dinámico de roles/permisos en BD, el cual queda diferido a una versión futura). La matriz oficial de perfiles y accesos queda así:

| Perfil / Rol | Categoría | Alta desde Backoffice | Responsabilidad principal y módulos habilitados |
|---|---|---|---|
| **`admin`** | Staff | ✅ Sí (solo por `admin`) | Acceso integral al Backoffice y **acceso exclusivo** a Gestión de Usuarios y Perfiles (`/backoffice/usuarios`), además de Despacho, Inventario, Reclamos, Reportes y Estado del sistema (`/salud`). |
| **`supervisor`** | Staff | ✅ Sí (solo por `admin`) | Supervisión y reportería del Backoffice (`/backoffice/reportes`) y Estado del sistema (`/salud`). |
| **`farmaceutico`** | Staff *(nuevo rol separado)* | ✅ Sí (solo por `admin`) | **Despacho de medicinas, Reclamos y Reportes (`v1.1` — `PA-10`):** Buzón de despacho (`/backoffice/despacho`, auditoría farmacéutica de recetas y control de despachos), Panel de reclamos (`/backoffice/reclamos`) y Reportería (`/backoffice/reportes`). *(Sin acceso a Inventario, Usuarios ni `/salud`. Impacta `despacho/auth.py`, `reclamos/auth.py`, `reportes/auth.py` y `BackofficeLayout.tsx`)* |
| **`operador`** | Staff *(nuevo rol separado)* | ✅ Sí (solo por `admin`) | **Inventario/stocks, Reclamos y Reportes (`v1.1` — `PA-10`):** Módulo de contingencia de inventario (`/backoffice/inventario`, alta/edición de productos, etiqueta `"Precios bajos"` de `PA-02` y validación/ajuste manual de stock), Panel de reclamos (`/backoffice/reclamos`) y Reportería (`/backoffice/reportes`). *(Sin acceso a Despacho, Usuarios ni `/salud`. Impacta `inventario/auth.py`, `reclamos/auth.py`, `reportes/auth.py` y `BackofficeLayout.tsx`)* |
| **`motorizado`** | Staff | ✅ Sí (solo por `admin`) | Hoja de ruta de entregas (`/despacho`) e inspección en campo de reclamos (`HU-08`, `HU-09`). |
| **`cliente`** | Externo (Tienda) | ❌ No (autoregistro `/registro`) | Storefront público, carrito, recetas OCR, pagos y mis reclamos. Visible en el listado de usuarios para el `admin` (`v0.3`) con **rol inmutable** (`PA-08`, `v1.1`), creado únicamente por autoregistro con consentimiento de uso de datos. |

- En la interfaz del módulo se incluirá una vista/panel informativo de los **perfiles predefinidos del sistema** y sus permisos/módulos asociados, junto con el mantenimiento de usuarios y asignación de su perfil.

### 2.3 Integración en el Frontend (UX / Navegación)

- **Layout:** Integrado dentro de `BackofficeLayout` (`frontend/src/layouts/BackofficeLayout.tsx`) con *code-splitting* (`React.lazy` en `frontend/src/App.tsx`, cumpliendo `ADR-0021`).
- **Rutas propuestas:**
  - `/backoffice/usuarios` — Listado, búsqueda, filtros, acciones rápidas de usuarios y panel/resumen de perfiles predefinidos del sistema.
  - `/backoffice/usuarios/nuevo` *(o modal de creación)* — Formulario de alta de nuevo usuario del staff (email, perfil de staff y contraseña inicial).
  - `/backoffice/usuarios/:id/editar` *(o modal/drawer de edición)* — Edición de perfil y estado del usuario.
  - `/cambiar-contrasena` *(bajo `AuthIsolatedLayout`, sin enlaces de navegación mientras `debe_cambiar_password === true`)* — Pantalla obligatoria de cambio de contraseña en el primer inicio de sesión del personal creado por `admin` (`DUDA-03`, `v0.6`).
- **Design System:** Componentes existentes de `frontend/src/components/ui`, `tokens.css` (WCAG AA), íconos `lucide-react` (ej. `Users` / `ShieldCheck`), diseño responsive compatible con escritorio y móvil.

### 2.4 Arquitectura Backend y Persistencia (Propuesta inicial)

- **Módulo backend:** Nuevo módulo dedicado `backend/src/modules/usuarios/` (respetando la estructura por capas `router.py -> service.py -> repository.py -> schemas.py -> auth.py`, reutilizando `Usuario`, `Token`, `security.py` y el bus de eventos RabbitMQ `email.auth` de `modules/auth` si hay activación por correo).
- **Endpoints REST propuestos (`/api/v1/backoffice/...`):**
  - `GET /api/v1/backoffice/usuarios` — Listar/filtrar usuarios (staff y clientes, solo `admin`).
  - `POST /api/v1/backoffice/usuarios` — Crear nuevo usuario del staff con rol asignado y contraseña inicial (solo `admin`).
  - `GET /api/v1/backoffice/usuarios/{id}` — Detalle de un usuario (solo `admin`).
  - `PATCH /api/v1/backoffice/usuarios/{id}` — Editar perfil/rol, estado (suspender/reactivar) o datos permitidos (solo `admin`).
  - `POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion` — Reenviar enlace de activación para cuentas en `pendiente_activacion` (solo `admin`).
  - `POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena` — Disparar envío de enlace de restablecimiento de contraseña para cuentas `activo` (solo `admin`).
  - `GET /api/v1/backoffice/perfiles` — Consultar el catálogo oficial de perfiles predefinidos y sus módulos habilitados (solo `admin`).
  - `POST /api/v1/auth/cambiar-contrasena` — Completar el cambio obligatorio de contraseña en el primer inicio de sesión (usuario autenticado con `debe_cambiar_password = true`; mientras este flag siga activo, el backend bloqueará con `403` el acceso a endpoints operativos del Backoffice).
- **Migraciones de base de datos (Alembic — definición consolidada `v0.6`):**
  - Nuevas columnas técnicas/regulatorias en `usuarios` *(manteniendo sin cambios los campos de negocio del usuario por `DUDA-05 = A`, sin agregar `nombre_completo`, `telefono` ni `documento`)*:
    - `consentimiento_datos_en` (`DATETIME NULL`) — fecha/hora UTC de aceptación de uso de datos en registro de clientes (`DUDA-10`).
    - `debe_cambiar_password` (`BOOLEAN NOT NULL DEFAULT FALSE`) — obliga cambio de contraseña en el 1.er login del staff (`DUDA-03`).
    - `token_version` (`INT NOT NULL DEFAULT 1`) — revocación inmediata de JWT al suspender, cambiar rol o cambiar contraseña (`DUDA-06` / `S-05`).
    - `creado_por` (`BIGINT NULL`, FK a `usuarios.id`) — identificador del `admin` creador (`DUDA-08`).
    - `actualizado_en` (`DATETIME NULL`) — última modificación administrativa (`DUDA-08`).
  - No se crean tablas de roles/permisos dinámicos ni `auditoria_usuarios` en esta versión (`DUDA-01 = A`, `DUDA-08 = A`).

### 2.5 Consentimiento Informado de Uso de Información en Registro de Clientes (`HU-01` / `ADR-0015` — Confirmado `v0.3` / `v0.4`)

- **Requisito confirmado por el usuario:** Al registrarse como cliente (`/registro`, `frontend/src/pages/Registro.tsx`), la persona debe ser informada explícitamente de que Botica la Luz podrá usar su información (incluyendo su visualización/gestión administrativa por personal autorizado conforme a LPDP) y **debe confirmar su aceptación antes de poder continuar con el registro**.
- **Comportamiento técnico confirmado (`v0.4`):**
  - **Frontend (`Registro.tsx`):** Añadir una casilla de verificación obligatoria (sin pre-marcar) con **texto estándar** de autorización de uso de información personal de Botica la Luz; mientras no esté marcada, bloquear el envío con mensaje de validación claro.
  - **Backend (`POST /api/v1/auth/registro`):** Exigir `acepta_tratamiento_datos: true` en el payload (devolviendo `422` si es `false` o ausente, preservando la regla anti-enumeración una vez validado el formulario).
  - **Persistencia LPDP en BD:** Guardar la fecha/hora UTC de aceptación en `usuarios.consentimiento_datos_en` (`DATETIME NULL`) como evidencia auditable.
  - **Cuentas históricas:** Los clientes ya registrados previamente **no serán bloqueados** de forma retroactiva (`consentimiento_datos_en = NULL` permitido).

---

## 3. Análisis de Impacto en el Proyecto

| Área / Artefacto | Impacto estimado | Detalle |
|---|---|---|
| **Producto (`PRD.md`)** | Medio | Incorporar requerimiento funcional nuevo (ej. `RF-09: Gestión de Usuarios y Perfiles RBAC`) y actualizar control de versiones. |
| **Historias de Usuario (`HUs/`) y Jira (`KAN`)** | Medio | Crear `HUs/HU-12-gestion-usuarios-y-roles-rbac.md`, registrar en `docs/hus/MAPA-JIRA.md` y crear issue correspondiente en Jira. **✅ Cumplido:** HU creada y registrada en `docs/hus/MAPA-JIRA.md` (`KAN-34`); issue de Jira creado y en `Completado`; cerrada con PR #26 (`859d483`). |
| **Arquitectura (`TECH-DESIGN.md`, `adrs/`)** | Medio | Actualizar `ADR-0003` (nuevas columnas técnicas/LPDP en `usuarios`: `consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`) y `ADR-0004` (roles `farmaceutico` y `operador` + revalidación inmediata `S-05`). No requiere ADR de permisos dinámicos en esta versión (`DUDA-01 = A`). |
| **UX (`docs/ux/`)** | Medio | Actualizar `docs/ux/ARQUITECTURA-NAVEGACION.md` (matriz RBAC con `farmaceutico`, `operador` y nuevo ítem para `admin`) y generar `docs/ux/wireframes/HU-12.md`. |
| **Contrato (`contratos/`)** | Alto | Redactar `contratos/CONTRATO-HU-12.md` y pasar gate de aprobación humana antes de iniciar pruebas/desarrollo (`AGENTS.md — Regla de estados`). |
| **Backend (`backend/`)** | Alto | Nuevo módulo `usuarios`, actualización de RBAC en `despacho/auth.py` (`farmaceutico`), `inventario/auth.py` (`operador`), `reportes/auth.py` (`farmaceutico` y `operador`, `PA-10`) y `reclamos/auth.py` (panel backoffice para `farmaceutico` y `operador`, `PA-10`), revalidación inmediata de estado/rol (`S-05`), conversión de `seed.py` a *bootstrap* no destructivo (`S-08`), ajuste en `auth/` (`POST /api/v1/auth/registro`) para consentimiento LPDP obligatorio, migración Alembic y pruebas Pytest (cobertura ≥ 85%). |
| **Frontend (`frontend/`)** | Medio / Alto | Nueva vista de administración en `BackofficeLayout`, actualización de permisos/menú para `farmaceutico` y `operador` en `BackofficeLayout.tsx`, actualización de `Registro.tsx` (`HU-01`) con confirmación obligatoria de uso de información, rutas en `App.tsx`, servicio API, validaciones Zod y pruebas unitarias/E2E. |
| **Seguridad (`SECURITY-REPORT.md`)** | Positivo | Remedia directamente **`S-05`** (revocación inmediata de sesiones al suspender/cambiar rol) y **`S-08`** (seed no destructivo). |

---

## 4. Restricciones y Fuera de Alcance Inicial (Salvo indicación contraria)

- **Alta de clientes fuera de alcance administrativo (Confirmado `v0.2` / `v0.3`):** El módulo de mantenimiento crea **únicamente usuarios del staff de la botica** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`). Los clientes se registran y recuperan su contraseña de forma autónoma mediante los botones disponibles en la pantalla de `/login` (`HU-01` y `HU-02`). Como ajuste directo solicitado en `v0.3`, el registro de clientes (`HU-01`) **sí** incorporará la confirmación obligatoria de uso de información (LPDP), preservando la creación exclusiva de cuentas `cliente` y la protección anti-enumeración; `HU-02` permanece sin cambios.
- **CRUD dinámico de perfiles/permisos y bitácora UI fuera de esta versión (Confirmado `v0.5`):** Quedan diferidos para iteraciones futuras la creación/edición dinámica de roles y permisos en BD (`DUDA-01 = A`) y la tabla/pantalla de historial `auditoria_usuarios` (`DUDA-08 = A`).
- No se contempla integración con directorios corporativos externos (LDAP / Active Directory / SSO SAML-OIDC) en esta iteración, salvo que el usuario lo solicite explícitamente.
- No se habilitan reembolsos ni cambios a reglas de negocio de pedidos/reclamos/pagos.
- No se inicia escritura de código ni migraciones hasta que todas las dudas de la **Sección 6** estén resueltas, el presente Control de Cambio pase a estado **`Cerrado / Aprobado`**, y se formalicen `HU-12` y `contratos/CONTRATO-HU-12.md`.

---

## 5. Criterios de Cierre de Definición (Checklist para aprobar `CC-01`)

Para considerar **clara y cerrada** la definición de este control de cambio y habilitar la creación formal de `HU-12`:

- [x] **DUDA-01** resuelta *(confirmado `v0.5`: en esta versión solo Opción A — perfiles predefinidos + mantenimiento de usuarios y asignación de perfil)*.
- [x] **DUDA-02** resuelta *(confirmado `v0.3`: roles de staff separados — `admin`, `supervisor`, `farmaceutico` [despacha medicinas], `operador` [ingresa inventarios y valida stocks], `motorizado`)*.
- [x] **DUDA-03** resuelta *(confirmado `v0.5` / `v0.6`: Opción B — contraseña inicial asignada por el `admin`, nace `activo` con `debe_cambiar_password = true` y **cambio obligatorio de contraseña en el 1.er inicio de sesión**)*.
- [x] **DUDA-04** resuelta *(confirmado `v0.5`: listar/buscar/filtrar + crear staff + editar rol + suspender/reactivar baja lógica + reenviar activación / disparar recuperación)*.
- [x] **DUDA-05** resuelta *(confirmado `v0.6`: Opción A — por ahora mantener los mismos campos de negocio del usuario, sin agregar `nombre_completo`, `telefono` ni `documento`)*.
- [x] **DUDA-06** resuelta *(confirmado `v0.5`: Opción A — incluir revocación/revalidación inmediata en `HU-12`, remediando `S-05`)*.
- [x] **DUDA-07** resuelta *(confirmado `v0.3`: anti-lockout del `admin`, listado no excluye información del `cliente`, alta solo staff, y consentimiento obligatorio del cliente al registrarse)*.
- [x] **DUDA-08** resuelta *(confirmado `v0.5`: Opción A — logs JSON con `correlation_id` + metadatos `creado_por` y `actualizado_en` en BD)*.
- [x] **DUDA-09** resuelta *(confirmado `v0.5`: Opción A — `seed.py` en modo bootstrap no destructivo, remediando `S-08`)*.
- [x] **DUDA-10** resuelta *(confirmado `v0.4`: texto estándar de Botica la Luz, persistencia obligatoria en BD en `usuarios.consentimiento_datos_en` y sin bloqueo retroactivo para cuentas históricas)*.
- [x] Confirmación explícita del usuario aprobando el alcance final para pasar a **`v1.0 — Cerrado / Aprobado`** y redactar `HU-12` y `CONTRATO-HU-12.md` *(Aprobado el `2026-12-14 17:42`)*.

---

## 6. Dudas y Observaciones para Consultar con el Usuario

> **Instrucción de uso:** Cada duda listada abajo debe responderse con el usuario. Con cada respuesta recibida, se actualizará la columna **Estado**, se registrará la **Decisión acordada**, se ajustará la **Sección 2** del documento y se añadirá una entrada al **Log de Control de Cambios (Sección 7)**.

| ID | Tema | Pregunta / Observación detallada | Opciones sugeridas | Estado | Decisión acordada |
|---|---|---|---|---|---|
| **DUDA-01** | **Alcance de "mantenimiento de perfiles"** | Cuando se pide *"mantenimiento de los perfiles del sistema"*, ¿se refiere únicamente a gestionar **usuarios y asignarles uno de los roles existentes** del sistema, o también a un **mantenedor de roles/perfiles** donde el `admin` pueda crear nuevos roles, editarlos y marcar permisos módulo por módulo? | **A)** Gestión de usuarios + asignación de perfiles/roles predefinidos del sistema *(más rápido y alineado al RBAC actual)*.<br>**B)** Gestión de usuarios **+** CRUD de perfiles/roles con matriz configurable de permisos en BD *(requiere nuevo modelo de permisos y refactor de guards RBAC en todos los módulos)*. | `Resuelta` | **Resuelta (`v0.5`):** **En esta versión solo Opción A** (perfiles predefinidos del sistema + mantenimiento de usuarios y asignación de perfil). CRUD dinámico diferido a versión futura. |
| **DUDA-02** | **Catálogo oficial de perfiles de staff y permisos** | Descartado el rol `cliente` para el alta administrativa (`v0.2`), hoy el código maneja 3 roles de staff (`admin`, `supervisor`, `motorizado`), mientras que el PRD y los ADRs mencionan también `farmacéutico` y `operador`. ¿Cuál es la lista exacta y definitiva de perfiles del **staff de la botica** y qué módulos puede usar cada uno (`Despacho`, `Hoja de ruta`, `Inventario`, `Reclamos`, `Reportes`, `Usuarios/Perfiles`, `Salud`)? | **A)** Mantener los 3 roles de staff actuales (`admin`, `supervisor`, `motorizado`).<br>**B)** Incorporar roles separados de staff (ej. `farmaceutico` y/o `operador_inventario`) y definir su matriz exacta de acceso. | `Resuelta` | **Resuelta (`v0.3`):** **Sí se separan.** Staff de la botica: `admin` (acceso total + exclusivo Usuarios/Perfiles), `supervisor` (Reportes), **`farmaceutico`** (despacha las medicinas — Buzón de despacho/auditoría), **`operador`** (ingresa los inventarios y valida los stocks — Inventario) y `motorizado` (Hoja de ruta/inspección en campo). `cliente` queda fuera del alta administrativa. |
| **DUDA-03** | **Alta de usuario y gestión de contraseña inicial** | Al crear un nuevo usuario desde el panel `admin`, ¿cómo debe obtener su contraseña el usuario creado? | **A) Enlace de activación por correo (recomendado por seguridad y `ADR-0017`):** nace `pendiente_activacion` y el usuario define su propia contraseña.<br>**B) Contraseña inicial definida por el `admin`:** nace `activo` inmediatamente *(indicar si debe forzar cambio en el primer login)*.<br>**C) Híbrido:** el `admin` elige entre enviar enlace o asignar contraseña temporal. | `Resuelta` | **Resuelta (`v0.5` / `v0.6`):** **Opción B con cambio obligatorio en el 1.er inicio de sesión.** El `admin` asigna contraseña inicial (política DP-2), la cuenta nace `activo` con `debe_cambiar_password = true` y obliga al usuario a cambiar su contraseña al iniciar sesión por primera vez. |
| **DUDA-04** | **Operaciones exactas de mantenimiento sobre usuarios** | Además de crear usuarios, ¿qué acciones exactas debe permitir el mantenimiento? En especial: edición de rol, suspensión/reactivación, reenvío de activación/reseteo de contraseña y si existe eliminación. | **Propuesta recomendada:** Listar/buscar/filtrar + Crear + Editar perfil/datos + Suspender/Reactivar (**baja lógica**, sin borrado físico por trazabilidad de pedidos/reclamos) + Reenviar activación / disparar recuperación de contraseña. | `Resuelta` | **Resuelta (`v0.5`):** **Sí**, aprobada la propuesta completa: listar/buscar/filtrar + crear (staff) + editar rol + suspender/reactivar (**baja lógica**, sin borrado físico) + reenviar activación / disparar recuperación de contraseña. |
| **DUDA-05** | **Datos mínimos del usuario (LPDP / `ADR-0015`)** | Actualmente la tabla `usuarios` solo almacena `email`, `rol`, `estado` y `creado_en` por principio de minimización de datos (`ADR-0015`). ¿Para usuarios gestionados por el `admin` basta con esos campos o se requieren datos adicionales (ej. `nombre_completo`, `telefono`, `documento`, `observación`)? | **A)** Mantener solo `email`, `rol`, `estado` *(mínimo impacto en BD y LPDP)*.<br>**B)** Agregar `nombre_completo` (y opcionalmente `telefono`) para identificar mejor al personal interno (ej. motorizados y supervisores). | `Resuelta` | **Resuelta (`v0.6`):** **Opción A — Por ahora mantener los mismos campos de negocio** (`email`, `rol`, `estado`, `creado_en`), añadiendo solo las columnas técnicas/LPDP acordadas (`consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`). |
| **DUDA-06** | **Efecto inmediato al suspender o cambiar rol (`S-05`)** | Hoy un usuario con sesión abierta conserva su JWT válido hasta 60 min aunque se le suspenda o cambie de rol (`SECURITY-REPORT.md` S-05). ¿Incluimos en `HU-12` la revocación/revalidación inmediata para que al suspender o quitar permisos a un usuario pierda acceso de inmediato? | **A) Sí, incluir en `HU-12` (recomendado):** revalidación contra BD / `token_version` en cada request protegido.<br>**B) No, diferir:** aceptar ventana hasta expiración del JWT y tratar `S-05` aparte. | `Resuelta` | **Resuelta (`v0.5`):** **Opción A** — incluir revocación/revalidación inmediata en BD (`token_version` + estado/rol vigente) dentro de `HU-12`, remediando `S-05`. |
| **DUDA-07** | **Autoprotección de `admin` y visibilidad de `cliente` en el listado** | 1) ¿Debemos bloquear que un `admin` pueda suspenderse o quitarse el rol `admin` a sí mismo (y garantizar siempre ≥ 1 `admin` activo)?<br>2) Ya confirmado que **no** se crean clientes desde el Backoffice (`v0.2`), ¿el listado de mantenimiento debe mostrar **exclusivamente cuentas del staff** (ocultando cuentas `cliente`), o necesita poder consultar/suspender cuentas `cliente` en alguna vista/filtro? | **1)** Sí, bloquear auto-suspensión/auto-degradación y proteger al último `admin` activo.<br>**2)** Mostrar **solo usuarios del staff de la botica** (alineado a `v0.2`). | `Resuelta` | **Resuelta (`v0.3`):** 1) **Confirmada regla anti-lockout del `admin`.** 2) **El listado NO excluye la información del `cliente`** (solo la creación queda restringida al staff). 3) **Requisito adicional LPDP:** al registrarse, el cliente debe saber que se podrá usar su información y **confirmar para continuar** (ver Sección 2.5 y `DUDA-10`). |
| **DUDA-08** | **Auditoría y bitácora de cambios** | ¿El usuario necesita ver dentro del Backoffice un **historial de auditoría** de cambios sobre usuarios/perfiles (quién creó, modificó rol o suspendió, fecha y valores antes/después), o basta con auditoría en logs JSON estructurados del servidor y metadatos (`creado_por`, `actualizado_en`)? | **A)** Logs JSON con `correlation_id` + campos `creado_por`/`actualizado_en` en BD.<br>**B)** Tabla dedicada `auditoria_usuarios` + vista de consulta de historial en el Backoffice para `admin`. | `Resuelta` | **Resuelta (`v0.5`):** **Opción A** — logs estructurados JSON con `correlation_id` + columnas `creado_por` y `actualizado_en` en `usuarios`. |
| **DUDA-09** | **Relación con el usuario `admin` semilla (`S-08`)** | Actualmente el seed automático (`backend/src/modules/despacho/seed.py`) puede restablecer rol, estado y contraseña del `admin` semilla en cada reinicio. ¿Al activar `HU-12` se restringe el seed a un *bootstrap* inicial (solo crea el primer `admin` si no existe, sin sobrescribir cambios hechos desde el Backoffice)? | **A) Sí (recomendado):** convertir seed en *bootstrap* no destructivo (solo inserta si no existe ningún usuario con ese email / ningún `admin`).<br>**B)** Mantener comportamiento actual solo en entornos de test. | `Resuelta` | **Resuelta (`v0.5`):** **Opción A** — `seed.py` pasa a *bootstrap* no destructivo (solo inserta si no existe, sin sobrescribir cambios administrativos), remediando `S-08`. |
| **DUDA-10** | **Detalle del consentimiento de uso de información del cliente en `/registro` (`v0.3`)** | Derivado de `DUDA-07` (`v0.3`): para implementar la confirmación obligatoria del cliente al registrarse (`HU-01` / `ADR-0015`), confirmar:<br>1) ¿Se guarda en BD la fecha/hora de aceptación (`consentimiento_datos_en`) como evidencia LPDP?<br>2) ¿Se usa un texto estándar de autorización de tratamiento/uso de datos de Botica la Luz o el usuario proveerá un texto legal específico?<br>3) Para clientes ya registrados antes de este cambio, ¿se dejan intactos sin bloqueo retroactivo? | **Propuesta recomendada:** Casilla obligatoria en `/registro` (sin pre-marcar) + validación en `POST /api/v1/auth/registro` (`acepta_tratamiento_datos: true`) + guardar `consentimiento_datos_en` (UTC) en `usuarios` con texto estándar de Botica la Luz (sin bloquear cuentas históricas). | `Resuelta` | **Resuelta (`v0.4`):** 1) **Sí** persiste en BD (`usuarios.consentimiento_datos_en` UTC). 2) **Texto estándar** de Botica la Luz. 3) **No bloquear cuentas históricas** registradas previamente. |

### Observaciones adicionales detectadas en el análisis técnico

1. **Consistencia con la Política de Estados (`AGENTS.md`):** Hasta que este control de cambio esté aprobado y cerrado, `HU-12` no pasa a `En curso` ni se abre rama de implementación; primero debe formalizarse `HUs/HU-12-*.md` y luego `contratos/CONTRATO-HU-12.md` con gate humano.
2. **Cuota de correo transaccional (`ADR-0018`):** Al crearse los usuarios de staff con contraseña inicial definida por el `admin` (`DUDA-03 = B`), el alta administrativa no consume cuota diaria de correo Brevo/SendGrid (300 correos/día); la cola `email.auth` se utilizará solo en acciones de reenvío de activación o recuperación de contraseña (`DUDA-04`).
3. **Ubicación en menú del Backoffice (`BackofficeLayout.tsx`):** Para el rol `admin`, la barra lateral actual muestra: `Despacho`, `Inventario`, `Reclamos` *(si está habilitado)*, `Reportes`, `Estado del sistema`, `Ver tienda pública`. Se propone ubicar **"Usuarios y Perfiles"** entre `Reportes` y `Estado del sistema`.

---

## 7. Log de Control de Cambios (Seguimiento hasta Cierre de Definición)

| Versión | Fecha y Hora | Evento / Tipo | Solicitado / Registrado por | Resumen del cambio o aclaración | Dudas impactadas | Estado resultante |
|---|---|---|---|---|---|---|
| `v0.1` | `2026-12-14 16:48` | `Apertura` | Usuario / Agente | Creación inicial del documento `CC-01` para `HU-12` (Gestión de Usuarios y Roles RBAC). Se documenta la línea base actual del repo, el alcance funcional/técnico propuesto (acceso exclusivo para rol `admin`, alta y mantenimiento de usuarios/perfiles), análisis de impacto y 9 dudas/observaciones (`DUDA-01` a `DUDA-09`) para consulta con el usuario. | `DUDA-01` a `DUDA-09` (abiertas) | `En definición — Pendiente de aclaraciones` |
| `v0.2` | `2026-12-14 17:08` | `Aclaración / Ajuste de alcance` | Usuario | Se precisa que los usuarios a crear en el mantenimiento administrativo son **exclusivamente para el staff de la botica**. Los usuarios `cliente` mantienen su autogestión (registro y recuperación de contraseña) de forma autónoma mediante los botones del `/login` (`HU-01` y `HU-02`). Se excluye el rol `cliente` del alta administrativa (frontend y backend). | `DUDA-07` (`Parcialmente resuelta`), `DUDA-02` (acotada a roles de staff) | `En definición — Pendiente de aclaraciones` |
| `v0.3` | `2026-12-14 17:14` | `Resolución de dudas / Nuevo requisito LPDP` | Usuario | **DUDA-02 resuelta:** se separan los roles de staff: `farmaceutico` (despacha las medicinas) y `operador` (ingresa inventarios y valida stocks), sumándose a `admin`, `supervisor` y `motorizado`. **DUDA-07 resuelta:** se confirma regla anti-lockout del `admin`, el listado **no** excluye la información de cuentas `cliente` (solo el alta es exclusiva de staff), y se agrega requisito obligatorio de consentimiento informado de uso de información en el autoregistro de clientes (`/registro`, `HU-01`). Se abre `DUDA-10` para precisar texto, persistencia en BD y manejo retroactivo del consentimiento. | `DUDA-02` (`Resuelta`), `DUDA-07` (`Resuelta`), `DUDA-10` (abierta) | `En definición — Pendiente de aclaraciones (2/10 resueltas)` |
| `v0.4` | `2026-12-14 17:20` | `Resolución de duda` | Usuario | **DUDA-10 resuelta:** el consentimiento informado de uso de información en `/registro` usará **texto estándar** de Botica la Luz, **persistirá en BD** (`usuarios.consentimiento_datos_en` UTC) como evidencia LPDP y **no bloqueará cuentas históricas** registradas previamente. | `DUDA-10` (`Resuelta`) | `En definición — Pendiente de aclaraciones (3/10 resueltas)` |
| `v0.5` | `2026-12-14 17:29` | `Resolución masiva de dudas` | Usuario | **Resueltas 5 dudas:** `DUDA-01` = Opción A (solo perfiles predefinidos en esta versión), `DUDA-04` = Sí (operaciones completas con baja lógica y soporte de credenciales), `DUDA-06` = Opción A (revocación inmediata en BD remediando `S-05`), `DUDA-08` = Opción A (logs JSON + `creado_por`/`actualizado_en`), `DUDA-09` = Opción A (`seed.py` bootstrap no destructivo remediando `S-08`). **Parciales (2 micro-precisiones):** `DUDA-03` = Opción B (contraseña inicial asignada por `admin`; falta confirmar si fuerza cambio en primer login) y `DUDA-05` = Sí (agregar campos adicionales; falta confirmar lista exacta de campos obligatorios/opcionales). | `DUDA-01`, `DUDA-04`, `DUDA-06`, `DUDA-08`, `DUDA-09` (`Resueltas`); `DUDA-03`, `DUDA-05` (`Parcialmente resueltas`) | `En definición — 8/10 resueltas, 2 micro-precisiones para cierre` |
| `v0.6` | `2026-12-14 17:39` | `Resolución final de dudas` | Usuario | **DUDA-03 cerrada:** el usuario de staff creado con contraseña inicial **debe cambiar obligatoriamente su contraseña en el 1.er inicio de sesión** (`debe_cambiar_password = true`, pantalla aislada `/cambiar-contrasena` y bloqueo `403` de endpoints operativos hasta completar el cambio). **DUDA-05 cerrada:** por ahora se **mantienen los mismos campos de negocio** del usuario (`email`, `rol`, `estado`, `creado_en`), agregando solo las columnas técnicas/LPDP acordadas. **10/10 dudas resueltas**, pendiente únicamente el OK final de cierre para emitir `v1.0 — Cerrado / Aprobado`. | `DUDA-03` (`Resuelta`), `DUDA-05` (`Resuelta`) | `Definición completa — Pendiente OK final de cierre (v1.0)` |
| `v1.0` | `2026-12-14 17:42` | `Aprobación y Cierre` | Usuario / Product Owner | Confirmación explícita (`OK` final) del usuario aprobando el alcance consolidado de `CC-01` con las 10 dudas (`DUDA-01` a `DUDA-10`) resueltas. Control de Cambio cerrado y habilitado como insumo oficial para formalizar `HUs/HU-12-gestion-usuarios-y-roles-rbac.md`, actualizar `PRD.md` / ADRs / UX y redactar `contratos/CONTRATO-HU-12.md`. | Todas (`DUDA-01` a `DUDA-10` cerradas) | **`Cerrado / Aprobado`** |
| `v1.1` | `2026-12-14 22:15` | `Resolución de Puntos Abiertos PM (PA-08..PA-10)` | Usuario / Product Owner | Tras la validación del PM (`docs/pm/EVALUACION-CC-01-HU-12.md`), el usuario cierra los 3 Puntos Abiertos: **PA-08** (rol `cliente` inmutable al editar; cambio de rol restringido solo entre perfiles de staff), **PA-09** (`HU-12` priorizada como **`P0 / Must have`** para go-live real) y **PA-10** (**`farmaceutico`** y **`operador`** tienen acceso además a **Reportes** `/backoffice/reportes` y **Reclamos** `/backoffice/reclamos`; sin `/salud`). | `PA-08`, `PA-09`, `PA-10` (`Resueltos`) | **`Cerrado / Aprobado (0 puntos abiertos)`** |
| `v1.2` | `2026-12-14 22:37` | `Aprobación Gate Humano ARCH (PA-11..12, DA-01..06, Enmiendas)` | Usuario / Product Owner | Completada la validación de los 4 roles (`PM`, `BA`, `UX`, `ARCH` en `docs/aq/EVALUACION-ARCH-CC-01-HU-12.md`), el usuario aprueba todas las recomendaciones del ARCH: **`PA-11` Opción A** (`/restablecer` limpia `debe_cambiar_password=false` + `token_version += 1`), **`PA-12` Opción A** (cooldown 15 min / tope 3/24h con `429` + `409` en estado incompatible), **`DA-01` Opción B** (retira `DP-4a`: `/salud` exclusivo `admin`/`supervisor`), **`DA-02` Opción A** (`cambiar-contrasena` emite nuevo JWT `LoginResponse`), **`DA-03` Opción A1** (`core/rbac.py` compartido + `401` revocación / `403` rol o cambio clave pendiente), **`DA-04` Opción A** (`farmaceutico`/`operador` solo consulta en `reclamos/auth.py`; `require_inspector` exclusivo `motorizado`/`admin`), **`DA-05` Opción A** (RBAC por rol predefinido en `ADR-0004`, cierra `S-17`), **`DA-06` Opción A** (instalar `zod` en frontend) y autorización de corrección `H-01` (`/despacho` exclusivo `motorizado`) + enmiendas de `TECH-DESIGN.md` y ADRs `0003`, `0004`, `0015`, `0017`, `0020`, `0021`. | `PA-11`, `PA-12`, `DA-01`–`DA-06`, `H-01` (`Cerrados`) | **`Cerrado / Aprobado — Listo para CONTRATO-HU-12.md`** |
