# CONTRATO — HU-12 Gestión administrativa de usuarios y roles (RBAC), segregación de staff, delta LPDP en HU-01 y remediación `S-05` / `S-08`

**Tipo:** Feature  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, usuario humano — Gate Humano cerrado)  
**Origen:** [`HUs/HU-12-gestion-usuarios-y-roles-rbac.md`](../HUs/HU-12-gestion-usuarios-y-roles-rbac.md) (`P0 / Must have`) · [`ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md`](../ControlCambios/Cambio-01_Gestión_de%20Usuarios_y_Roles_RBAC.md) (`v1.2 — Cerrado / Aprobado`) · [`docs/aq/EVALUACION-ARCH-CC-01-HU-12.md`](../docs/aq/EVALUACION-ARCH-CC-01-HU-12.md) (`APROBADO EN GATE HUMANO 2026-12-14`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `HUs/HU-12-gestion-usuarios-y-roles-rbac.md` | Historia `P0 / Must have`, `RF-09.1`–`RF-09.9`, 10 criterios de aceptación, 10 escenarios Gherkin y exclusiones. |
| `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.2`) | Línea base aprobada en Gate Humano con cierre definitivo de `DUDA-01`–`DUDA-10`, `PA-08`–`PA-12` y `DA-01`–`DA-06`. |
| `docs/ba/VALIDACION-CC-01-HU-12.md` | Deltas exactos sobre `HU-01`, `HU-08`, `HU-09`, `HU-10` y `HU-11`, y armonización anti-enumeración de `HU-01` CA-5. |
| `docs/ux/ARQUITECTURA-NAVEGACION.md` (`v1.1`) | Mapa de 26 rutas (`App.tsx`), shells (`StorefrontLayout`, `BackofficeLayout`, `AuthIsolatedLayout`), matriz RBAC de 6 roles y resolución `H-01` / `DA-01 B`. |
| `docs/ux/wireframes/HU-12.md` y `docs/ux/wireframes/HU-01.md` | Pantallas `HU-12-S1`–`S5` y delta LPDP en `HU-01-S1`/`S2` (`/registro`), labels, estados vacíos/error y selectores semánticos ARIA. |
| `docs/aq/EVALUACION-ARCH-CC-01-HU-12.md` | Evaluación arquitectónica aprobada en Gate Humano (`PA-11 A`, `PA-12 A`, `DA-01 B`, `DA-02 A`, `DA-03 A1`, `DA-04 A`, `DA-05 A`, `DA-06 A`, hallazgos `H-01`–`H-09`, migración `0008` y mapa de archivos). |
| `TECH-DESIGN.md` (§Arquitectura, §Modelo de datos, §Gestión Administrativa de Usuarios y Roles RBAC, §Puntos Abiertos `PA-08`–`PA-12`) | Componentes backend (`usuarios`, `core/rbac.py`), criterios técnicos `HU-12` y armonización con `PA-02`/`PA-05`. |
| `adrs/0003-modelo-datos.md` (`v2`) | Entidad `Usuario`: 6 perfiles predefinidos y 5 columnas técnicas/LPDP (`consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`), sin tablas dinámicas de permisos ni `auditoria_usuarios`. |
| `adrs/0004-contratos-api.md` (`v2`) | REST `/api/v1`, JWT con claim `tv`, revalidación `S-05` en `core/rbac.py`, postura `S-17` (`DA-05 A`) y validación `Pydantic`/`Zod`. |
| `adrs/0015-lpdp.md` (`v2`) | Minimización PII (`DUDA-05 = A`) y persistencia auditable `consentimiento_datos_en` (UTC) sin bloqueo retroactivo de cuentas históricas. |
| `adrs/0017-tokens-seguridad.md` (`v2`) | Coexistencia de alta staff DP-2 (`debe_cambiar_password = true`), `PA-11 A`, `PA-12 A` (cooldown 15 min / tope 3/24h con `429`), salvaguarda `H-02` y seed *bootstrap* `S-08`. |
| `adrs/0019-seguridad-perimetral-iis.md` | Rate limiting `3 req/min/IP` en endpoints POST de auth (incorporando `POST /api/v1/auth/cambiar-contrasena`). |
| `adrs/0020-reporteria-backoffice.md` (`v2`) | Acceso RBAC de `/api/v1/backoffice/reportes/*` ampliado a `admin`, `supervisor`, `farmaceutico` y `operador`. |
| `adrs/0021-arquitectura-ui-design-system.md` (`v2`) | 26 rutas, `React.lazy` en `/backoffice/usuarios*`, `/cambiar-contrasena` en `AuthIsolatedLayout`, retirada de `DP-4a` en `/salud` y adopción de `zod`. |
| `AGENTS.md` (§5, §6, §7, §8, §Propiedad de rutas) | Reglas transversales, logs JSON con `correlation_id`, cobertura backend `≥ 85%` en seguridad/usuarios y mapa de propiedad de rutas `TESTER`/`DEV`. |
| Contratos previos armonizados (`CONTRATO-HU-01`, `HU-02`, `HU-08`, `HU-09`, `HU-10`, `HU-11`, `KAN-19`, `KAN-20`) | Preservación de nombres y detección explícita de deltas de regresión en suites existentes. |

### Decisiones ya cerradas en Gate Humano (`2026-12-14`, vinculantes — no se reabren)

| ID | Decisión aprobada |
|---|---|
| `PA-08` | Rol `cliente` estrictamente **inmutable**; la edición de perfil aplica únicamente entre los **5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`). |
| `PA-09` | `HU-12` priorizada como **`P0 / Must have`** para salida a producción real. |
| `PA-10` | `farmaceutico` = Despacho + Reclamos (consulta) + Reportes; `operador` = Inventario (`PA-02`) + Reclamos (consulta) + Reportes; ambos **sin** `/salud` ni `/backoffice/usuarios`. |
| `PA-11 A` | `POST /api/v1/auth/restablecer` sobre cuenta con `debe_cambiar_password = true` limpia `debe_cambiar_password = false`, incrementa `token_version += 1` y actualiza `actualizado_en`. |
| `PA-12 A` | `reenviar-activacion` y `recuperar-contrasena` administrativos aplican cooldown `15 min` y tope `3 envíos/24h` devolviendo **`429`** explícito al `admin`, y **`409 Conflict`** + botón deshabilitado en UI ante estados incompatibles. |
| `DA-01 B` | Se retira la excepción standalone `DP-4a` de `/salud`: `/salud` es exclusivo de `admin` y `supervisor`; el resto (`guest`, `cliente`, `motorizado`, `farmaceutico`, `operador`) recibe `403 Acceso restringido`. |
| `DA-02 A` | `POST /api/v1/auth/cambiar-contrasena` emite un nuevo JWT vigente (`LoginResponse` con `token_version` incrementado) y redirige directo al módulo del rol sin re-login. |
| `DA-03 A1` | Centralización `S-05` en `backend/src/core/rbac.py` reutilizando `Depends(get_db_session)` (`H-07`) en los 7 puntos protegidos (incl. `auth/me` y `carrito`): **`401`** si usuario inexistente, no `activo` (`suspendido`/`pendiente_activacion`) o `tv` revocado; **`403`** si rol no autorizado o `debe_cambiar_password == true` (excepto `GET /api/v1/auth/me` y `POST /api/v1/auth/cambiar-contrasena`). |
| `DA-04 A` | En `reclamos/auth.py`, `farmaceutico` y `operador` acceden solo a consulta/seguimiento/evidencias (`require_consulta`) y política cero reembolsos (`POST /reembolso`); `require_inspector` (`POST /inspeccion-campo`) sigue exclusivo de `motorizado` y `admin`. |
| `DA-05 A` | RBAC por rol predefinido revalidado en BD (claim `scopes: [rol]` conservado por compatibilidad retroactiva; cierra `S-17`). |
| `DA-06 A` | Instalar `zod` en `frontend/package.json` para validar los formularios de `HU-12` y el delta LPDP de `/registro`. |
| `H-01` | `/despacho` (Hoja de ruta) es exclusivo de `motorizado` (`admin` y demás roles reciben `403`). |
| `H-02` | `activar_cuenta` exige `estado == "pendiente_activacion"` y `restablecer_contrasena` exige `estado == "activo"` (bloqueando cuentas `suspendido` con `400`). |
| `H-03` | Anti-lockout en `PATCH /api/v1/backoffice/usuarios/{id}` con bloqueo pesimista `SELECT id FROM usuarios WHERE rol = 'admin' AND estado = 'activo' FOR UPDATE`. |
| `H-04` | `POST /api/v1/despacho/asignaciones` rechaza asignar pedidos a un `motorizado` que no esté en `estado == "activo"`. |
| `H-05` | `BackofficeReportes` habilita `"Ver en inventario"` para `admin` y `operador`; `StorefrontLayout` mapea `"Panel operativo"` para `farmaceutico` y `operador`. |
| `H-07` | `core/rbac.py` **debe** reutilizar la misma `AsyncSession` (`Depends(get_db_session)`) consultando por PK (`Usuario.id`), sin abrir una segunda conexión del pool MySQL (`10 + 5`). |
| `H-09` | `backend/src/modules/despacho/seed.py` pasa a modo *bootstrap* no destructivo (`S-08`): nunca sobrescribe cuentas existentes, emite log JSON al sembrar y en `APP_ENV=production` solo siembra si no existe ningún `admin` activo. |

---

## Interfaz observable

1. **API HTTP REST (`/api/v1/...`):**
   - Nuevos endpoints administrativos (exclusivo `admin`):
     - `GET /api/v1/backoffice/perfiles`
     - `GET /api/v1/backoffice/usuarios?q=&rol=&estado=&limit=&offset=`
     - `GET /api/v1/backoffice/usuarios/{id}`
     - `POST /api/v1/backoffice/usuarios`
     - `PATCH /api/v1/backoffice/usuarios/{id}`
     - `POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion`
     - `POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena`
   - Nuevo endpoint de autenticación:
     - `POST /api/v1/auth/cambiar-contrasena`
   - Endpoints existentes con delta observable:
     - `POST /api/v1/auth/registro` (consentimiento LPDP `acepta_tratamiento_datos: true`)
     - `POST /api/v1/auth/login` (emite JWT con claim `tv` y `usuario.debe_cambiar_password`)
     - `GET /api/v1/auth/me` (revalidación `S-05`, devuelve `debe_cambiar_password`, permite `debe_cambiar_password = true`)
     - `POST /api/v1/auth/activar` y `POST /api/v1/auth/restablecer` (`H-02`, `PA-11 A`, `token_version += 1`)
     - Endpoints protegidos bajo `S-05` y matriz `PA-10`: `/api/v1/despacho/*`, `/api/v1/backoffice/productos*`, `/api/v1/reclamos/*`, `/api/v1/backoffice/reportes/*`, `/api/v1/pagos/*`, `/api/v1/ocr/*`, `/api/v1/carrito*` (cuando incluye `Authorization: Bearer`).
2. **Interfaz Web SPA React (26 rutas en `frontend/src/App.tsx`):**
   - Nuevas rutas: `/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar` (`BackofficeLayout` + `React.lazy`), y `/cambiar-contrasena` (`AuthIsolatedLayout`).
   - Pantallas/layouts actualizados: `BackofficeLayout`, `StorefrontLayout`, `Login`, `Registro`, `BackofficeReportes`, `App` (guardia global `debe_cambiar_password`) y `useAuthStore`.
3. **Persistencia MySQL (Migración Alembic `0008`):**
   - `backend/alembic/versions/0008_extend_usuarios_rbac_lpdp.py` (`down_revision = "0007"`, `revision = "0008"`).
4. **Bus de Eventos RabbitMQ (`email.auth`):**
   - Publicación de eventos `auth.activacion_solicitada` y `auth.recuperacion_solicitada` desde las acciones administrativas de soporte de credenciales (y **no** desde el alta de staff).
5. **Logs estructurados JSON (`AGENTS.md §6`, `RF-09.8`):**
   - Registro estructurado con `correlation_id` por cada operación administrativa, cambio obligatorio de contraseña y seed *bootstrap*, sin contraseñas, hashes ni tokens.
6. **Inicialización *bootstrap* (`backend/src/modules/despacho/seed.py` — `S-08`):**
   - Modo *bootstrap* no destructivo al arrancar o en ejecución manual `python -m src.modules.despacho.seed`.

---

## Comportamiento

### 1. Migración de Base de Datos (Alembic `0008`)

**Entrada:** `alembic upgrade head` (desde `0007`) y `alembic downgrade 0007`.

**Casos**

| Caso | Entrada / Condición | Salida esperada | Origen |
|---|---|---|---|
| **Upgrade `0007` → `0008`** | Base MySQL en revisión `0007` con usuarios históricos existentes | Agrega a `usuarios` exactamente 5 columnas: `consentimiento_datos_en` (`DATETIME NULL`), `debe_cambiar_password` (`BOOLEAN NOT NULL DEFAULT FALSE`), `token_version` (`INT NOT NULL DEFAULT 1`), `creado_por` (`BIGINT NULL`, FK `fk_usuarios_creado_por` → `usuarios.id` `ON DELETE SET NULL`), `actualizado_en` (`DATETIME NULL`), y el índice `ix_usuarios_rol_estado` sobre `(rol, estado)`. Las filas históricas conservan `consentimiento_datos_en = NULL`, `debe_cambiar_password = 0`, `token_version = 1`, `creado_por = NULL`, `actualizado_en = NULL`. **No** se crean tablas `roles_permisos` ni `auditoria_usuarios`. | `ADR-0003 v2`; `HU-12` CA-9; `EVALUACION-ARCH` §3.3 |
| **Downgrade `0008` → `0007`** | Base MySQL en revisión `0008` | Elimina `ix_usuarios_rol_estado`, `fk_usuarios_creado_por` y las 5 columnas en orden inverso, sin pérdida de las 6 columnas originales. | `EVALUACION-ARCH` §3.3 |

---

### 2. Revalidación Inmediata contra MySQL (`S-05` / `DA-03 A1`) y Token JWT (`tv`)

**Entrada:** Cualquier petición HTTP con `Authorization: Bearer <jwt>` a cualquiera de los **7 puntos protegidos** del backend:
1. `GET /api/v1/auth/me` y `POST /api/v1/auth/cambiar-contrasena` (`allow_password_change_pending=True`)
2. `/api/v1/backoffice/usuarios*` y `/api/v1/backoffice/perfiles` (`usuarios/auth.py`)
3. `/api/v1/despacho/*` (`despacho/auth.py`)
4. `/api/v1/backoffice/productos*` (`inventario/auth.py`)
5. `/api/v1/reclamos/*` (`reclamos/auth.py`)
6. `/api/v1/backoffice/reportes/*` (`reportes/auth.py`)
7. `/api/v1/pagos/*` y `/api/v1/ocr/*` (`pagos/auth.py`) + `/api/v1/carrito*` y `/api/v1/checkout` (`carrito/router.py` cuando trae `Authorization: Bearer`; si no trae `Bearer`, opera como `guest` sin cambio).

**Casos**

| Caso | Entrada / Condición | Salida esperada | Origen |
|---|---|---|---|
| **JWT emitido en login / cambio clave** | `POST /api/v1/auth/login` o `POST /api/v1/auth/cambiar-contrasena` | JWT HS256 contiene claims `sub` (str del `id`), `rol`, `scopes: [rol]`, **`tv` (int igual a `usuarios.token_version`)**, `iat`, `exp`. | `ADR-0004 v2`; `DA-03 A1`; `DA-05 A` |
| **Token ausente, malformado o expirado** | Sin `Authorization: Bearer` o JWT inválido / expirado | HTTP **`401 Unauthorized`**: `{"detail": "No autenticado o token inválido."}` (o `{"detail": "Token expirado. Inicie sesión nuevamente."}` si expirado). | `ADR-0004 v2`; `CONTRATO-HU-01` |
| **Usuario inexistente en MySQL** | JWT bien firmado cuyo `sub` no existe en `usuarios` | HTTP **`401 Unauthorized`**: `{"detail": "No autenticado o token inválido."}`. | `DA-03 A1`; `RF-09.7` |
| **Cuenta suspendida o no activa (revocación inmediata `S-05`)** | JWT vigente de un usuario que fue pasado a `estado = "suspendido"` (o `pendiente_activacion`) en MySQL | HTTP **`401 Unauthorized`**: `{"detail": "No autenticado o token inválido."}` en el **siguiente request** (0 min de ventana residual), en todos los 7 puntos protegidos (incluidos `GET /api/v1/auth/me`, `carrito`, `pagos`, `ocr` y todo el Backoffice). | `HU-12` CA-8, Esc. 3; `DA-03 A1`; `ADR-0004 v2` |
| **Token revocado por cambio de `token_version`** | JWT cuyo claim `tv` es ausente o distinto de `usuarios.token_version` en MySQL (tras cambio de rol, suspensión o cambio/restablecimiento de contraseña) | HTTP **`401 Unauthorized`**: `{"detail": "No autenticado o token inválido."}`. | `HU-12` CA-8, Esc. 3 y 4; `DA-03 A1` |
| **Cambio obligatorio de contraseña pendiente (`debe_cambiar_password = true`) en endpoint operativo** | JWT válido (`activo`, `tv` vigente) de staff con `debe_cambiar_password = true` invocando cualquier endpoint operativo (Backoffice, Despacho, Inventario, Reclamos, Reportes, Pagos, OCR, Carrito autenticado) | HTTP **`403 Forbidden`**: `{"detail": "Debes cambiar tu contraseña inicial antes de operar en el sistema."}`. | `HU-12` CA-5, Esc. 9; `DA-03 A1`; Gate Humano `MD-03` |
| **Cambio obligatorio pendiente en `GET /api/v1/auth/me` y `POST /api/v1/auth/cambiar-contrasena`** | JWT válido (`activo`, `tv` vigente) con `debe_cambiar_password = true` | **Permitido (`200 OK`)**: `GET /api/v1/auth/me` devuelve `{"id", "email", "rol", "estado": "activo", "debe_cambiar_password": true}` para hidratación tras F5; `POST /api/v1/auth/cambiar-contrasena` procesa el cambio. | `DA-03 A1`; `ADR-0004 v2`; `ADR-0021 v2` |
| **Rol vigente en BD distinto al autorizado** | Usuario `activo`, `tv` vigente, `debe_cambiar_password = false`, pero `usuarios.rol` en BD no pertenece a los roles permitidos del endpoint (aun si el JWT tuviera un claim `rol` antiguo) | HTTP **`403 Forbidden`** con el mensaje contractual del módulo. Se valida siempre `usuarios.rol` de MySQL, nunca solo el claim del JWT. | `HU-12` CA-8; `DA-03 A1` |
| **Uso de conexión MySQL (`H-07`)** | Cualquier petición protegida | `core/rbac.py` reutiliza la `AsyncSession` inyectada por `Depends(get_db_session)` consultando por PK (`Usuario.id`), sin abrir una segunda conexión simultánea del pool. | `EVALUACION-ARCH` `H-07` |

---

### 3. Catálogo de Perfiles Predefinidos (`GET /api/v1/backoffice/perfiles`) y Matriz RBAC Operativa (`PA-10`)

**Entrada**

```http
GET /api/v1/backoffice/perfiles
Authorization: Bearer <token_admin>
```

**Casos — Catálogo de perfiles**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz (`admin`)** | JWT válido de `admin` activo | HTTP **`200 OK`**: `{"items": [ ...6 perfiles en orden fijo: admin, supervisor, farmaceutico, operador, motorizado, cliente... ]}`. Cada ítem tiene exactamente: `codigo`, `nombre`, `categoria` (`"staff"` \| `"externo"`), `alta_desde_backoffice` (`bool`), `rol_editable` (`bool`), `modulos_habilitados` (`list[str]`), `descripcion` (`str`). Solo `cliente` tiene `categoria = "externo"`, `alta_desde_backoffice = false`, `rol_editable = false`; los 5 de staff tienen `categoria = "staff"`, `alta_desde_backoffice = true`, `rol_editable = true`. | `HU-12` CA-2, Esc. 2; `CC-01 v1.2`; `PA-08`; `PA-10`; Gate Humano `MD-04` |
| **No autenticado / revocado** | Sin token o token revocado/suspendido | HTTP **`401 Unauthorized`**. | `HU-12` CA-1; `DA-03 A1` |
| **Rol distinto de `admin`** | `supervisor`, `farmaceutico`, `operador`, `motorizado` o `cliente` | HTTP **`403 Forbidden`**: `{"detail": "Acceso restringido a administradores."}`. | `HU-12` CA-1, Esc. 6; Gate Humano `MD-03` |
| **CRUD dinámico inexistente (`DUDA-01 = A`)** | `POST/PUT/PATCH/DELETE /api/v1/backoffice/perfiles*` | HTTP **`405 Method Not Allowed`** o **`404 Not Found`** (no existen endpoints de mutación de perfiles). | `HU-12` CA-2, Exclusiones |

**Matriz RBAC Backend Obligatoria por Módulo (`PA-10`, `DA-04 A`, `H-01`, `H-04`)**

| Módulo / Endpoints | Roles permitidos (`200`/`201`) | Roles rechazados (`403 Forbidden`) | Detalle observable adicional | Origen |
|---|---|---|---|---|
| **Usuarios y Perfiles** (`/api/v1/backoffice/usuarios*`, `/api/v1/backoffice/perfiles`) | `admin` | `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente` | `{"detail": "Acceso restringido a administradores."}` | `HU-12` CA-1 |
| **Despacho Backoffice** (`GET /api/v1/despacho/motorizados`, `GET /api/v1/despacho/zonas`, `POST /api/v1/despacho/asignaciones`) | `admin`, `farmaceutico` | `supervisor`, `operador`, `motorizado`, `cliente` | `{"detail": "No tienes permisos para realizar esta operación."}`. En `POST /api/v1/despacho/asignaciones`, si el `motorizado_id` existe con `rol="motorizado"` pero `estado != "activo"` (p. ej. `suspendido`), rechaza con HTTP **`404 Not Found`**: `{"detail": "Motorizado no encontrado."}` (`H-04`). | `PA-10`; `HU-08` delta; `EVALUACION-ARCH` §3.2 y `H-04` |
| **Despacho Consulta** (`GET /api/v1/despacho/pedidos`, `GET /api/v1/despacho/pedidos/{numero}/historial`) | `admin`, `farmaceutico`, `motorizado` | `supervisor`, `operador`, `cliente` | `farmaceutico` visualiza todos los pedidos igual que `admin`; `motorizado` solo los asignados a su `usuario_id`. | `PA-10`; `despacho/router.py:37,127` |
| **Despacho Campo (`H-01`)** (`GET /api/v1/despacho/pedidos/pendientes`, `GET /api/v1/despacho/pedidos/mios`, `POST /api/v1/despacho/pedidos/{numero}/auto-asignar`, `PATCH /api/v1/despacho/pedidos/{numero}/estado`) | **`motorizado` (exclusivo)** | `admin`, `farmaceutico`, `operador`, `supervisor`, `cliente` | Preserva decisión `H-01` (Gate 13/12/2026 y 14/12/2026). | `H-01`; `despacho/router.py:78-119` |
| **Inventario Contingencia + `PA-02`** (`/api/v1/backoffice/productos*`) | `admin`, `operador` | `farmaceutico`, `supervisor`, `motorizado`, `cliente` | `{"detail": "Acceso restringido a operadores de inventario y administradores."}` (conserva `FORBIDDEN_INVENTARIO` de `inventario/auth.py:15`). | `PA-10`; `HU-10` delta; `inventario/auth.py:15` |
| **Reclamos — Consulta y Cero Reembolsos (`DA-04 A`)** (`GET /api/v1/reclamos`, `GET /api/v1/reclamos/{id}`, `GET /api/v1/reclamos/{id}/evidencias/{tipo}`, `POST /api/v1/reclamos/{id}/reembolso`) | `cliente`, `motorizado`, `admin`, `farmaceutico`, `operador` | `supervisor` | `farmaceutico` y `operador` listan y consultan todos los reclamos y descargan evidencias igual que `admin`; `POST /reembolso` mantiene bloqueo `400`/`405` de política cero reembolsos. | `PA-10`; `DA-04 A`; `HU-09` delta |
| **Reclamos — Inspección en campo (`DA-04 A`)** (`POST /api/v1/reclamos/{id}/inspeccion-campo`) | **`motorizado`, `admin`** | `farmaceutico`, `operador`, `supervisor`, `cliente` | `{"detail": "Solo el personal de reparto o administración puede registrar inspecciones en campo."}` (conserva `MSG_INSPECCION_FORBIDDEN`). | `DA-04 A`; `reclamos/auth.py:16-19` |
| **Reclamos — Registro cliente** (`POST /api/v1/reclamos`) | `cliente` | `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado` | Sin cambio funcional + protegido por `S-05`. | `reclamos/auth.py:62` |
| **Reportería Backoffice** (`/api/v1/backoffice/reportes/{ventas,pedidos-balance,inventario-critico}`) | `admin`, `supervisor`, `farmaceutico`, `operador` | `motorizado`, `cliente` | `{"detail": "Acceso restringido al personal autorizado de reportería."}` (`FORBIDDEN_REPORTES` actualizado — `MD-02 A` aprobado). | `PA-10`; `ADR-0020 v2`; `HU-11` delta; Gate Humano `MD-02 A` |

---

### 4. Listado, Detalle y Alta Administrativa Exclusiva de Staff (`RF-09.1`, `RF-09.3`)

#### 4.1 Listado integral de usuarios (staff + clientes)

**Entrada**

```http
GET /api/v1/backoffice/usuarios?q=&rol=&estado=&limit=20&offset=0
Authorization: Bearer <token_admin>
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz: listado sin filtros** | `limit=20&offset=0` (defaults si se omiten; `1 <= limit <= 100`, `offset >= 0`) | HTTP **`200 OK`**: `{"items": [UsuarioAdminItem, ...], "total": N, "limit": 20, "offset": 0}`. Incluye **tanto cuentas de staff como cuentas `cliente`**, ordenadas por `creado_en DESC, id DESC`. Cada `UsuarioAdminItem` contiene **exclusivamente**: `id` (`int`), `email` (`str`), `rol` (`str`), `estado` (`str`), `debe_cambiar_password` (`bool`), `creado_en` (`ISO-8601 UTC`), `actualizado_en` (`ISO-8601 UTC | null`), `creado_por` (`int | null`). **Nunca** expone `password_hash`, `token_version` ni campos PII extra (`nombre_completo`, `telefono`, `documento`). | `HU-12` CA-3, Esc. 2; `DUDA-05 = A`; `ADR-0003 v2`; Gate Humano `MD-04` |
| **Búsqueda por correo (`q`)** | `?q=operador.stock` (case-insensitive / subcadena) | HTTP **`200 OK`** filtrando usuarios cuyo `email` contenga `q` (insensible a mayúsculas/minúsculas). | `HU-12` CA-3, Esc. 2 |
| **Filtro por `rol` y/o `estado`** | `?rol=cliente&estado=pendiente_activacion` | HTTP **`200 OK`** con solo los usuarios coincidentes y `total` reflejando el total filtrado. | `HU-12` CA-3, Esc. 2 |
| **Filtro `rol` o `estado` inválido** | `?rol=inventado` o `?estado=borrado` | HTTP **`422 Unprocessable Entity`** indicando valor no válido. | `ADR-0004` |
| **Sin coincidencias** | Filtros sin resultados | HTTP **`200 OK`**: `{"items": [], "total": 0, "limit": ..., "offset": ...}`. | `HU-12` CA-3; `HU-12-S1` |

#### 4.2 Detalle de usuario

**Entrada**

```http
GET /api/v1/backoffice/usuarios/{id}
Authorization: Bearer <token_admin>
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz** | `id` existente (staff o cliente) | HTTP **`200 OK`** con el objeto `UsuarioAdminItem` exacto de §4.1. | `CC-01 v1.2` §2.4 |
| **Usuario inexistente** | `id` no encontrado | HTTP **`404 Not Found`**: `{"detail": "Usuario no encontrado."}`. | `ADR-0004` |

#### 4.3 Alta administrativa exclusiva de personal interno (Staff)

**Entrada**

```http
POST /api/v1/backoffice/usuarios
Authorization: Bearer <token_admin>
Content-Type: application/json

{
  "email": "qf.despacho@boticalaluz.pe",
  "rol": "farmaceutico",
  "password_inicial": "Temporal2026!"
}
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz: alta de staff** | Email válido único, `rol` en `{"admin", "supervisor", "farmaceutico", "operador", "motorizado"}`, `password_inicial` conforme DP-2 (`>= 8` chars, `>= 1` mayúscula, `>= 1` minúscula, `>= 1` dígito) | HTTP **`201 Created`** con `UsuarioAdminItem`: `estado = "activo"`, `debe_cambiar_password = true`, `creado_por = admin.usuario_id`, `actualizado_en = null`. En BD: `password_hash` en formato `bcrypt` (`$2b$...`), `token_version = 1`, `consentimiento_datos_en = NULL`. **No** publica ningún evento en RabbitMQ `email.auth` (`ADR-0018`). Emite log JSON estructurado con `correlation_id`, `accion = "usuario_creado"`, `actor_id`, `usuario_objetivo_id`, `rol`, **sin** registrar `password_inicial` ni `password_hash`. | `HU-12` CA-4, CA-9, Esc. 1; `DUDA-03 = B`; `ADR-0017 v2` |
| **Error: intento de crear con `rol = "cliente"` o rol inválido** | `rol: "cliente"` o `rol: "superadmin"` | HTTP **`422 Unprocessable Entity`**; `{"detail": ...}` (sin crear ninguna cuenta). | `HU-12` CA-4, Esc. 7; Gate Humano `MD-03` |
| **Error: correo duplicado (case-insensitive / trim)** | Email ya existente en `usuarios` (en cualquier rol o estado) | HTTP **`409 Conflict`**: `{"detail": "El correo electrónico ya se encuentra registrado."}`. No crea ni altera la cuenta existente. | `HU-12` CA-4, Esc. 7; `HU-12-S2` |
| **Error: email vacío o formato inválido** | `email: ""` o `"sin-arroba"` | HTTP **`422 Unprocessable Entity`**: `{"detail": "Formato de correo electrónico inválido"}` (o `"El campo email es requerido."` si vacío). | `CONTRATO-HU-01`; `HU-12` CA-4 |
| **Error: contraseña inicial débil (viola DP-2)** | `password_inicial: "abc123"` o sin mayúscula/minúscula/dígito | HTTP **`422 Unprocessable Entity`**: `{"detail": "La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números."}`. | `HU-12` CA-4; `auth/service.py:52-55` |
| **Error: sin rol `admin` o sin sesión** | Sin token → **`401`**; rol != `admin` → **`403`**. | Según §2 y §3. | `HU-12` CA-1, Esc. 6 |

---

### 5. Mantenimiento de Usuarios: Edición de Rol (`PA-08`), Baja Lógica y Protección Anti-Lockout (`RF-09.5`, `RF-09.6`, `H-03`)

**Entrada**

```http
PATCH /api/v1/backoffice/usuarios/{id}
Authorization: Bearer <token_admin>
Content-Type: application/json

{
  "rol": "farmaceutico",
  "estado": "suspendido"
}
```
*(Al menos uno de los campos `rol` o `estado` debe enviarse; ambos son opcionales individualmente.)*

**Casos**

| Caso | Entrada / Condición | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz: reasignación de rol entre staff** | Usuario objetivo tiene rol de staff (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`), `rol` nuevo es otro de los 5 perfiles de staff, y no viola anti-lockout | HTTP **`200 OK`** con `UsuarioAdminItem` actualizado. En BD: `rol` actualizado, `actualizado_en = utcnow()`, **`token_version += 1`** (revocando de inmediato el JWT previo vía `S-05`). Emite log JSON con `correlation_id`, `accion = "usuario_actualizado"`, `actor_id`, `usuario_objetivo_id`, `rol_anterior`, `rol_nuevo`. | `HU-12` CA-6, Esc. 4; `PA-08`; `RF-09.7`; `RF-09.8` |
| **Camino feliz: suspensión por baja lógica (staff o cliente)** | `estado: "suspendido"` sobre cuenta que no viola anti-lockout | HTTP **`200 OK`** con `UsuarioAdminItem` (`estado = "suspendido"`). En BD: `estado = "suspendido"`, `actualizado_en = utcnow()`, **`token_version += 1`** (revocación inmediata `S-05`). Conserva intacto el registro y todo el historial referencial (pedidos, despachos, recetas, reclamos). Emite log JSON con `correlation_id`. | `HU-12` CA-6, Esc. 3; `DUDA-04`; `RF-09.7` |
| **Camino feliz: reactivación desde `suspendido`** | `estado: "activo"` sobre cuenta actualmente `suspendido` | HTTP **`200 OK`** con `UsuarioAdminItem` (`estado = "activo"`). Actualiza `actualizado_en = utcnow()`. Permite iniciar sesión normalmente. Emite log JSON con `correlation_id`. | `HU-12` CA-6, Esc. 3 |
| **Error (`PA-08`): intento de cambiar rol de cuenta `cliente` a staff** | Usuario objetivo tiene `rol == "cliente"` y payload incluye `rol` (distinto de `None`, aunque sea de staff) | HTTP **`409 Conflict`**: `{"detail": "El rol de las cuentas cliente es inmutable y no puede modificarse."}`. Preserva `rol = "cliente"`. | `HU-12` CA-6, Esc. 7; `PA-08`; Gate Humano `MD-03` |
| **Error (`PA-08`): intento de degradar staff a `rol = "cliente"` o rol inválido** | Payload con `rol: "cliente"` o rol fuera de los 5 de staff | HTTP **`422 Unprocessable Entity`** sin modificar el usuario. | `HU-12` CA-6, Esc. 7; `PA-08`; Gate Humano `MD-03` |
| **Error (`RF-09.6`): auto-suspensión o auto-degradación del `admin` en sesión** | `usuario_objetivo.id == admin_actual.usuario_id` y payload solicita `estado = "suspendido"` o `rol != "admin"` | HTTP **`409 Conflict`**: `{"detail": "Protección anti-lockout: no puedes suspender ni cambiar el rol de tu propia cuenta de administrador."}`. No modifica estado ni rol. | `HU-12` CA-7, Esc. 8; Gate Humano `MD-03` |
| **Error (`RF-09.6` + `H-03`): suspender o degradar al último `admin` activo** | Usuario objetivo es `rol == "admin"` y `estado == "activo"`, y bajo bloqueo transaccional `SELECT id FROM usuarios WHERE rol = 'admin' AND estado = 'activo' FOR UPDATE` el conteo de admins activos es `<= 1` | HTTP **`409 Conflict`**: `{"detail": "Protección anti-lockout: debe existir al menos un administrador activo en el sistema."}`. No modifica estado ni rol (protegido contra concurrencia de dos `admin` simultáneos). | `HU-12` CA-7, Esc. 8; `EVALUACION-ARCH` `H-03`; Gate Humano `MD-03` |
| **Error: transición a `pendiente_activacion` o estado inválido** | `estado: "pendiente_activacion"` o valor desconocido | HTTP **`422 Unprocessable Entity`** (la baja lógica opera únicamente con `estado` en `{"activo", "suspendido"}`). | `HU-12` CA-6 |
| **Error: reactivar cuenta `pendiente_activacion` directamente sin activar** | Usuario objetivo en `estado == "pendiente_activacion"` y payload solicita `estado = "activo"` | HTTP **`409 Conflict`**: `{"detail": "Una cuenta pendiente de activación debe activarse mediante su enlace de activación."}`. *(Sí se permite suspender una cuenta `pendiente_activacion` → `suspendido`.)* | `ADR-0017 v2`; Gate Humano `MD-03` |
| **Error: payload vacío (sin `rol` ni `estado`)** | `{}` | HTTP **`422 Unprocessable Entity`**: `{"detail": "Debe indicar al menos el perfil o el estado a actualizar."}`. | `ADR-0004` |
| **Error: usuario inexistente** | `id` no existe | HTTP **`404 Not Found`**: `{"detail": "Usuario no encontrado."}`. | `ADR-0004` |
| **Eliminación física prohibida (`DUDA-04`)** | `DELETE /api/v1/backoffice/usuarios/{id}` | HTTP **`405 Method Not Allowed`** (no existe endpoint `DELETE`). | `HU-12` CA-6, Exclusiones |

---

### 6. Soporte Administrativo de Credenciales (`RF-09.5`, `PA-12 A`)

#### 6.1 Reenviar enlace de activación

**Entrada**

```http
POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion
Authorization: Bearer <token_admin>
```

**Casos**

| Caso | Condición | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz** | Usuario existe con `estado == "pendiente_activacion"`, sin cooldown activo (`< 15 min` desde último token `activacion`) y `< 3` tokens `activacion` emitidos en las últimas `24h` | HTTP **`200 OK`**: `{"message": "Enlace de activación reenviado correctamente."}`. Invalida tokens previos de `activacion` no usados (`usado_en = utcnow()`), crea nuevo token opaco UUID v4 (`SHA-256`, TTL 24h), publica evento `auth.activacion_solicitada` en cola RabbitMQ `email.auth` y emite log JSON con `correlation_id`, `accion = "reenviar_activacion"`, `actor_id`, `usuario_objetivo_id` (sin el token). | `HU-12` CA-6, Esc. 4; `PA-12 A`; `ADR-0017 v2` |
| **Error: estado incompatible (`activo` o `suspendido`)** | `usuario.estado != "pendiente_activacion"` | HTTP **`409 Conflict`**: `{"detail": "Solo se puede reenviar la activación a cuentas en estado pendiente de activación."}`. No genera token ni encola correo. | `PA-12 A`; `ADR-0017 v2` |
| **Error: cooldown `15 min` o tope `3 envíos / 24h` excedido (`PA-12 A`)** | Último token de activación creado hace `< 15 min` **o** `>= 3` tokens de activación creados en las últimas `24h` | HTTP **`429 Too Many Requests`**: `{"detail": "Límite de envíos alcanzado: espera 15 minutos entre reenvíos (máximo 3 por cada 24 horas)."}`. No genera token ni encola correo. | `PA-12 A`; `ADR-0017 v2` |
| **Error: usuario inexistente** | `id` no existe | HTTP **`404 Not Found`**: `{"detail": "Usuario no encontrado."}`. | `ADR-0004` |

#### 6.2 Disparar recuperación de contraseña

**Entrada**

```http
POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena
Authorization: Bearer <token_admin>
```

**Casos**

| Caso | Condición | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz** | Usuario existe con `estado == "activo"`, sin cooldown activo (`< 15 min` desde último token `recuperacion`) y `< 3` tokens `recuperacion` emitidos en las últimas `24h` | HTTP **`200 OK`**: `{"message": "Enlace de recuperación de contraseña enviado correctamente."}`. Invalida tokens previos de `recuperacion` no usados, crea nuevo token opaco UUID v4 (`SHA-256`, TTL 1h), publica evento `auth.recuperacion_solicitada` en cola RabbitMQ `email.auth` y emite log JSON con `correlation_id`, `accion = "disparar_recuperacion"`, `actor_id`, `usuario_objetivo_id` (sin el token). | `HU-12` CA-6, Esc. 4; `PA-12 A`; `ADR-0017 v2` |
| **Error: estado incompatible (`pendiente_activacion` o `suspendido`)** | `usuario.estado != "activo"` | HTTP **`409 Conflict`**: `{"detail": "Solo se puede enviar recuperación de contraseña a cuentas en estado activo."}`. No genera token ni encola correo. | `PA-12 A`; `ADR-0017 v2` |
| **Error: cooldown `15 min` o tope `3 envíos / 24h` excedido (`PA-12 A`)** | Último token de recuperación creado hace `< 15 min` **o** `>= 3` tokens de recuperación creados en las últimas `24h` | HTTP **`429 Too Many Requests`**: `{"detail": "Límite de envíos alcanzado: espera 15 minutos entre envíos (máximo 3 por cada 24 horas)."}`. No genera token ni encola correo. | `PA-12 A`; `ADR-0017 v2` |
| **Error: usuario inexistente** | `id` no existe | HTTP **`404 Not Found`**: `{"detail": "Usuario no encontrado."}`. | `ADR-0004` |

---

### 7. Cambio Obligatorio de Contraseña en 1.er Login (`DA-02 A`), `/login`, `/me`, `/activar` y `/restablecer` (`PA-11 A`, `H-02`)

#### 7.1 Delta en `POST /api/v1/auth/login` y `GET /api/v1/auth/me`

| Endpoint | Caso | Salida esperada | Origen |
|---|---|---|---|
| `POST /api/v1/auth/login` | Credenciales válidas de usuario `activo` | HTTP **`200 OK`** con `LoginResponse`: `{"access_token": "<jwt con claim tv>", "token_type": "bearer", "expires_in": 3600, "usuario": {"id": ..., "email": ..., "rol": ..., "debe_cambiar_password": true \| false}}`. Cuenta `suspendido` mantiene HTTP **`403 Forbidden`**: `{"detail": "Cuenta suspendida. Por favor, contacte a soporte."}`. | `HU-12` CA-5; `DA-03 A1`; `CONTRATO-HU-01` |
| `GET /api/v1/auth/me` | JWT válido (`estado == "activo"` y `tv == token_version`), con `debe_cambiar_password` en `true` o `false` | HTTP **`200 OK`**: `{"id": ..., "email": ..., "rol": ..., "estado": "activo", "debe_cambiar_password": true \| false}`. Si la cuenta fue suspendida o el `tv` fue revocado → HTTP **`401 Unauthorized`**. | `DA-03 A1`; `ADR-0004 v2` |

#### 7.2 Cambio obligatorio de contraseña (`POST /api/v1/auth/cambiar-contrasena`)

**Entrada**

```http
POST /api/v1/auth/cambiar-contrasena
Authorization: Bearer <token_temporal_primer_login>
Content-Type: application/json

{
  "nueva_password": "FarmaciaSegura2026!"
}
```
*(Protegido por `AuthRateLimitMiddleware`: máximo `3 req/min/IP` → `429 Too Many Requests` con `"Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos."`, `ADR-0019`.)*

**Casos**

| Caso | Entrada / Condición | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz (`DA-02 A`)** | JWT válido de usuario `activo` con `debe_cambiar_password == true`; `nueva_password` cumple DP-2 y es **distinta** de la contraseña actual (`not verify_password`) | HTTP **`200 OK`** con nuevo **`LoginResponse`**: `{"access_token": "<nuevo_jwt_con_tv_incrementado>", "token_type": "bearer", "expires_in": 3600, "usuario": {"id": ..., "email": ..., "rol": ..., "debe_cambiar_password": false}}`. En BD: actualiza `password_hash` (`bcrypt`), fija `debe_cambiar_password = false`, incrementa **`token_version += 1`** (invalidando de inmediato el JWT anterior), actualiza `actualizado_en = utcnow()`. Emite log JSON con `correlation_id`, `accion = "cambio_password_obligatorio"`, `actor_id = usuario.id` (sin contraseñas). | `HU-12` CA-5, Esc. 1; `DA-02 A`; `ADR-0017 v2` |
| **Error: contraseña débil (viola DP-2)** | `nueva_password: "abc123"` | HTTP **`422 Unprocessable Entity`**: `{"detail": "La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números."}`. Mantiene `debe_cambiar_password = true`. | `HU-12` CA-5, Esc. 9 |
| **Error: contraseña igual a la inicial** | `verify_password(nueva_password, usuario.password_hash) == True` | HTTP **`422 Unprocessable Entity`**: `{"detail": "La nueva contraseña debe ser distinta a la contraseña inicial."}`. Mantiene `debe_cambiar_password = true`. | `HU-12` CA-5, Esc. 9; Gate Humano `MD-03` |
| **Error: cuenta sin cambio pendiente** | Usuario autenticado con `debe_cambiar_password == false` | HTTP **`409 Conflict`**: `{"detail": "No tienes un cambio obligatorio de contraseña pendiente."}`. | Gate Humano `MD-03` |
| **Error: sin sesión / revocado / suspendido** | Sin token, token expirado/inválido, `tv` desfasado o `estado != "activo"` | HTTP **`401 Unauthorized`**. | `DA-03 A1` |
| **Error: rate limit por IP** | `> 3` peticiones en 60 segundos desde la misma IP | HTTP **`429 Too Many Requests`**: `{"detail": "Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos."}`. | `ADR-0019`; `core/rate_limit.py:11-19` |

#### 7.3 Salvaguardas en `/activar` y `/restablecer` (`H-02`, `PA-11 A`)

| Endpoint | Caso | Salida esperada | Origen |
|---|---|---|---|
| `POST /api/v1/auth/activar` | Token válido pero usuario fue suspendido (`usuario.estado != "pendiente_activacion"`) | HTTP **`400 Bad Request`**: `{"detail": "El enlace de activación es inválido o ha expirado."}`. No reactiva ni modifica la cuenta. | `H-02`; `ADR-0017 v2` |
| `POST /api/v1/auth/restablecer` | Token válido pero usuario no está activo (`usuario.estado != "activo"`, p. ej. `suspendido`) | HTTP **`400 Bad Request`**: `{"detail": "El enlace de recuperación es inválido o ha expirado."}`. No modifica contraseña ni estado. | `H-02`; `ADR-0017 v2` |
| `POST /api/v1/auth/restablecer` | Token válido y usuario `activo` (incluyendo staff con `debe_cambiar_password == true`) | HTTP **`200 OK`**: `{"message": "Contraseña restablecida exitosamente. Ya puedes iniciar sesión."}`. Actualiza `password_hash`, **limpia `debe_cambiar_password = false`**, **incrementa `token_version += 1`** (revocando JWTs anteriores) y actualiza `actualizado_en = utcnow()`. | `PA-11 A`; `H-02`; `ADR-0017 v2` |

---

### 8. Delta LPDP en Autoregistro de Clientes (`HU-01` — `RF-01.1`, `RF-01.3`, `DUDA-10`)

**Entrada**

```http
POST /api/v1/auth/registro
Content-Type: application/json

{
  "email": "consentido@ejemplo.com",
  "acepta_tratamiento_datos": true
}
```

**Casos** *(orden obligatorio de validación: 1.° `email` requerido/formato → 2.° `acepta_tratamiento_datos === true` → 3.° BD + respuesta anti-enumeración)*

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| **Camino feliz: cliente nuevo con consentimiento LPDP** | Email válido nuevo + `"acepta_tratamiento_datos": true` | HTTP **`200 OK`**: `{"message": "Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."}`. Crea cuenta `rol = "cliente"`, `estado = "pendiente_activacion"`, persiste **`consentimiento_datos_en = utcnow()` (UTC)**, `debe_cambiar_password = false`, `token_version = 1` y publica evento en `email.auth`. | `HU-12` CA-10, Esc. 10; `ADR-0015 v2`; `HU-01` delta |
| **Correo duplicado con consentimiento válido** | Email ya existente + `"acepta_tratamiento_datos": true` | HTTP **`200 OK`** con exactamente el mismo mensaje genérico anti-enumeración y mismo timing constante (`>= 0.2s`), sin duplicar cuenta ni alterar `consentimiento_datos_en` de cuenta existente. | `ADR-0017`; `HU-01` CA-5 armonizado |
| **Error: consentimiento LPDP `false` o ausente** | Email válido con `"acepta_tratamiento_datos": false` o campo omitido | HTTP **`422 Unprocessable Entity`**: `{"detail": "Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro."}`. No crea usuario ni publica en `email.auth`. | `HU-12` CA-10, Esc. 10; `ADR-0015 v2`; Gate Humano `MD-05 A` |
| **Error: email inválido o vacío** | `"email": "correo_sin_dominio.com"` o `""` (con o sin `acepta_tratamiento_datos`) | HTTP **`422 Unprocessable Entity`** con `"Formato de correo electrónico inválido"` (o `"El campo email es requerido."`). Preserva compatibilidad con tests de formato de `HU-01`. | `CONTRATO-HU-01`; `test_hu01_auth.py:162-177` |
| **Regresión cuentas históricas (`consentimiento_datos_en = NULL`)** | Cliente existente con `estado = "activo"` y `consentimiento_datos_en = NULL` inicia sesión en `POST /api/v1/auth/login` y opera endpoints | HTTP **`200 OK`** normal, sin bloqueo retroactivo. | `HU-12` CA-10, Esc. 10; `ADR-0015 v2` |

---

### 9. Auditoría Ligera JSON (`RF-09.8`) y Seed *Bootstrap* No Destructivo (`S-08`, `H-09`)

#### 9.1 Logs estructurados JSON

| Operación | Campos obligatorios del registro JSON | Prohibición estricta (`AGENTS.md §6`, `RF-09.8`) | Origen |
|---|---|---|---|
| Alta staff, edición de rol, suspensión, reactivación, reenvío de activación, disparo de recuperación, cambio obligatorio de contraseña, seed *bootstrap* | `correlation_id`, `accion`, `actor_id` (o `"system"` en seed), `usuario_objetivo_id` (y `rol`/`estado` antes/después cuando aplique) | **Prohibido** registrar `password_inicial`, `nueva_password`, `password_hash`, tokens opacos o JWTs en cualquier nivel de log. | `HU-12` CA-9, Esc. 1 y 3; `DUDA-08 = A`; `AGENTS.md §6` |

#### 9.2 Seed *Bootstrap* No Destructivo (`backend/src/modules/despacho/seed.py`)

| Caso | Condición | Salida esperada | Origen |
|---|---|---|---|
| **Cuenta semilla inexistente** | `SEED_ADMIN_EMAIL`/`PASSWORD` (o `MOTORIZADO`) configurados y correo no existe en `usuarios` | Inserta la cuenta con `estado = "activo"`, `debe_cambiar_password = false`, `token_version = 1`, hash `bcrypt`, y emite log JSON de auditoría (sin contraseña). | `HU-12` CA-9, Esc. 5; `S-08` |
| **Cuenta semilla ya existente (`S-08`)** | El correo ya existe en `usuarios` (con contraseña modificada, rol cambiado o estado `suspendido`) y el servidor reinicia / ejecuta `seed_rbac_users` | **No sobrescribe** `rol`, `estado` ni `password_hash`; conserva intactos los cambios realizados desde el Backoffice. Solo inserta cuentas semilla cuyo correo aún no exista. | `HU-12` CA-9, Esc. 5; `DUDA-09 = A` |
| **Entorno producción (`H-09`)** | `APP_ENV=production` | Ignora `ENVIRONMENT`; si `SEED_RBAC_USERS=true`, únicamente ejecuta el *bootstrap* si **no existe ningún usuario con `rol = 'admin'` y `estado = 'activo'`** en MySQL. | `EVALUACION-ARCH` `H-09` |

---

### 10. Comportamiento Observable Frontend SPA (React + `Zod`, 26 Rutas)

| Pantalla / Componente | Ruta | Comportamiento observable requerido | Origen |
|---|---|---|---|
| **Validación `Zod` (`DA-06 A`)** | `frontend/package.json` + formularios `HU-12` y `Registro` | `zod` instalado en `dependencies` de `frontend/package.json`. Los formularios de `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar`, `/cambiar-contrasena` y `/registro` validan sus entradas con esquemas `Zod` antes de invocar la API. | `DA-06 A`; `ADR-0004 v2`; `ADR-0021 v2` |
| **Panel Usuarios y Perfiles (`HU-12-S1`)** | `/backoffice/usuarios` (`React.lazy`, `BackofficeLayout`) | Exclusivo `admin`. Renderiza `<h1>Usuarios y Perfiles</h1>`, botón/enlace `Nuevo usuario de staff` → `/backoffice/usuarios/nuevo`, panel informativo de solo lectura con los **6 perfiles predefinidos** y sus módulos habilitados (sin botones de crear/editar/eliminar perfiles), buscador por correo, filtros por `Perfil` (todos + 6 perfiles) y `Estado` (todos + 3 estados), tabla paginada con staff y clientes y columnas estrictas `Correo electrónico`, `Perfil`, `Estado`, `Fecha de creación`, `Acciones` (sin columnas de nombre/teléfono/DNI ni historial UI). | `HU-12` CA-1, CA-2, CA-3, Esc. 2; `HU-12-S1` |
| **Crear usuario de staff (`HU-12-S2`)** | `/backoffice/usuarios/nuevo` (`React.lazy`, `BackofficeLayout`) | Exclusivo `admin`. `<h1>Nuevo usuario de staff</h1>`, inputs `#email` (`Correo electrónico`), `#rol` (`Perfil`, **exactamente 5 opciones de staff: `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado` — SIN `cliente`**), `#password` (`Contraseña inicial`, `type="password"`, `autoComplete="new-password"`), botón `Crear usuario de staff`. Valida email y DP-2 con `Zod` antes de enviar; muestra `role="alert"` ante `409 Conflict` o error de validación. Al crear (`201`), vuelve a `/backoffice/usuarios` o muestra confirmación `role="status"`. | `HU-12` CA-4, Esc. 1 y 7; `HU-12-S2` |
| **Gestionar usuario (`HU-12-S3`)** | `/backoffice/usuarios/:id/editar` (`React.lazy`, `BackofficeLayout`) | Exclusivo `admin`. `<h1>Gestionar usuario</h1>`: (a) **Staff editable:** selector `Perfil` con los 5 roles de staff (sin `cliente`) + botón `Guardar perfil`, botón `Suspender cuenta` (acción directa sin modal bloqueante — `MD-05 A`, visible si `activo`/`pendiente_activacion`) o `Reactivar cuenta` (si `suspendido`); (b) **Cuenta `cliente` (`PA-08`):** selector de perfil deshabilitado/solo lectura con aviso textual de inmutabilidad; habilita baja lógica y soporte de credenciales; (c) **Protección anti-lockout:** si el usuario es el propio `admin` autenticado, deshabilita cambio de rol y suspensión con aviso visible; si backend responde `409`, muestra `role="alert"`; (d) **Soporte de credenciales (`PA-12 A`):** `Reenviar enlace de activación` habilitado **solo** si `estado === "pendiente_activacion"` (deshabilitado en otros estados) y `Enviar recuperación de contraseña` habilitado **solo** si `estado === "activo"` (deshabilitado en otros estados); muestra `role="status"` en `200` y `role="alert"` en `429`/`409`. | `HU-12` CA-6, CA-7, Esc. 3, 4, 7, 8; `HU-12-S3`; `PA-08`; `PA-12 A`; Gate Humano `MD-05 A` |
| **Cambio obligatorio 1.er login (`HU-12-S4`)** | `/cambiar-contrasena` (`AuthIsolatedLayout`) | Montada **obligatoriamente** en `AuthIsolatedLayout` (sin `<nav>` ni enlaces a `/` ni `/backoffice/*`). `<h1>Cambiar contraseña inicial</h1>`, inputs `#password` (`Nueva contraseña`) y `#confirm_password` (`Confirmar contraseña`), botón `Guardar nueva contraseña` y botón `Cerrar sesión`. Valida con `Zod` política DP-2 y coincidencia de confirmación; ante `422` del backend (clave igual a la inicial o débil) muestra `role="alert"`. En `200` (`DA-02 A`): llama `useAuthStore.setSession(resp.access_token, resp.usuario)` y redirige automáticamente a la ruta principal del rol (`getDefaultRouteForRole(resp.usuario.rol)`). | `HU-12` CA-5, Esc. 1 y 9; `DA-02 A`; `HU-12-S4` |
| **Guardia global `debe_cambiar_password`** | `App.tsx`, `Login.tsx`, `useAuthStore.ts` | (1) En `Login.tsx`: si `response.usuario.debe_cambiar_password === true`, redirige obligatoriamente a `/cambiar-contrasena` **ignorando `?next=`**. (2) En `useAuthStore.ts`: `hydrateSession` propaga `debe_cambiar_password` desde `/auth/me` y ejecuta `clearSession()` ante cualquier `401` (`S-05`). (3) Si el usuario autenticado tiene `debe_cambiar_password === true` e intenta navegar a cualquier ruta distinta de `/cambiar-contrasena`, la app lo redirige a `/cambiar-contrasena`. | `HU-12` CA-5; `ADR-0021 v2`; `DA-03 A1` |
| **Menús y `403` en `BackofficeLayout` (`PA-10`, `DA-01 B`, `H-01`)** | `/backoffice/*`, `/despacho`, `/salud` | (1) Menús laterales exactos por rol:<br>• `admin`: `Despacho` → `Inventario` → `Reclamos` *(si flag activo)* → `Reportes` → **`Usuarios y Perfiles`** (`/backoffice/usuarios`) → `Estado del sistema` (`/salud`) → `Ver tienda pública` (`/`).<br>• `supervisor`: `Reportes` → `Estado del sistema` → `Ver tienda pública`.<br>• `farmaceutico`: `Despacho` → `Reclamos` *(si flag activo)* → `Reportes` → `Ver tienda pública`.<br>• `operador`: `Inventario` → `Reclamos` *(si flag activo)* → `Reportes` → `Ver tienda pública`.<br>• `motorizado`: `Hoja de ruta` (`/despacho`) → `Ver tienda pública`.<br>(2) Navegación directa no autorizada muestra `403 Acceso restringido` sin renderizar el módulo, incluyendo **`/salud` para `guest`, `cliente`, `motorizado`, `farmaceutico`, `operador`** (`DA-01 B`, retirando `DP-4a`) y **`/despacho` para `admin` y todo rol != `motorizado`** (`H-01`).<br>(3) Botón de retorno en `403`: `admin`/`supervisor` → `/backoffice/reportes`, `farmaceutico` → `/backoffice/despacho` (`Ir a Despacho`), `operador` → `/backoffice/inventario` (`Ir a Inventario`), `motorizado` → `/despacho`, `cliente` → `/catalogo`, `guest` → `/login`. | `HU-12` CA-1, CA-2, Esc. 6; `PA-10`; `DA-01 B`; `H-01`; `ARQUITECTURA-NAVEGACION v1.1` |
| **Consistencia UI (`H-05`)** | `StorefrontLayout.tsx`, `BackofficeReportes.tsx`, `Login.tsx` | (1) `StorefrontLayout.tsx` (`getPanelOperativoPath`): `farmaceutico` → `'/backoffice/despacho'`, `operador` → `'/backoffice/inventario'` (conservando `admin`/`supervisor` → `'/backoffice/reportes'`, `motorizado` → `'/despacho'`).<br>(2) `BackofficeReportes.tsx`: muestra el enlace `"Ver en inventario"` cuando `usuario?.rol === 'admin' || usuario?.rol === 'operador'`.<br>(3) `Login.tsx` (`getDefaultRouteForRole`): preserva **`admin` → `'/backoffice/despacho'`** (`MD-01 A` aprobado) y agrega `farmaceutico` → `'/backoffice/despacho'` y `operador` → `'/backoffice/inventario'`. | `EVALUACION-ARCH` `H-05`, `H-06`; Gate Humano `MD-01 A` |
| **Delta LPDP en `/registro` (`HU-01-S1`/`S2`)** | `/registro` (`Registro.tsx`, `services/auth.ts`) | Agrega checkbox obligatorio `#acepta_tratamiento_datos` (`name="acepta_tratamiento_datos"`) **desmarcado por defecto** con el texto estándar: `"Autorizo a Botica la Luz a usar y gestionar mi información personal (incluyendo su consulta por personal autorizado) conforme a la LPDP."`. Si se pulsa `Registrarme` con email válido sin marcar la casilla, bloquea el envío (no llama `fetch`), marca `aria-invalid="true"` y muestra `role="alert"` `"Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro."`. Si se marca y el email es válido, envía `POST /api/v1/auth/registro` con `{ email, acepta_tratamiento_datos: true }` y muestra el mensaje genérico anti-enumeración preservando los enlaces permanentes a `/login` y `/recuperar`. | `HU-12` CA-10, Esc. 10; `docs/ux/wireframes/HU-01.md`; `DA-06 A` |

---

### 11. Regresión en Suites Existentes y Gate de Cobertura (`≥ 85%`)

#### 11.1 Suites existentes impactadas por los deltas contractuales (`TESTER`)

| Suite existente | Causa del impacto verificada | Actualización requerida |
|---|---|---|
| `backend/tests/test_hu01_auth.py` | (1) Llama `POST /api/v1/auth/registro` sin `acepta_tratamiento_datos`; (2) línea `318` afirma `set(body.keys()) == {"id", "email", "rol", "estado"}` en `GET /api/v1/auth/me`. | Enviar `"acepta_tratamiento_datos": True` en helper `register`, actualizar línea `318` incluyendo `"debe_cambiar_password"`, y agregar casos LPDP `422` y cuentas históricas. |
| `backend/tests/test_hu02_password_recovery.py`, `test_hu05_cart_reservations.py`, `test_hu06_ocr_recetas.py`, `test_hu07_pagos_pedidos.py`, `test_hu08_despacho.py`, `test_hu09_reclamos.py`, `test_hu10_contingencia_stock.py`, `test_hu11_reportes_backoffice.py` | Sus helpers de creación de cliente invocan `POST /api/v1/auth/registro` enviando únicamente `{"email": ...}`. | Actualizar el helper de registro en los 8 archivos para incluir `"acepta_tratamiento_datos": True`. |
| `backend/tests/test_hu11_reportes_backoffice.py` | Línea `56` fija `MSG_RBAC = "Acceso restringido a administradores y supervisores."`; además `PA-10` habilita `farmaceutico` y `operador`. | Actualizar `MSG_RBAC` a `"Acceso restringido al personal autorizado de reportería."` (`MD-02 A` aprobado) y cubrir `200` para `farmaceutico` y `operador`. |
| `backend/tests/test_hu08_despacho.py`, `test_hu09_reclamos.py`, `test_hu10_contingencia_stock.py`, `test_hu11_reportes_backoffice.py`, `test_kan25_despacho.py` | Fijan `SEED_RBAC_USERS=true` con correos semilla; con `S-08` no destructivo un correo ya existente no se sobrescribe. | Verificar que las pruebas sigan usando `setdefault` coherente en la misma sesión de MySQL y que las suites completen en verde. |
| `frontend/tests/Registro.test.tsx`, `Kan19Caracterizacion.test.tsx`, `Kan20Auth.test.tsx` | Pruebas de `/registro` no marcan el nuevo checkbox LPDP; `Kan20Auth.test.tsx:426-448` prueba `getDefaultRouteForRole` (4 roles; línea `431` verifica `admin → /backoffice/despacho`). | Marcar `#acepta_tratamiento_datos` en los tests felices de `/registro`, añadir caso negativo LPDP, y ampliar `getDefaultRouteForRole` con `farmaceutico` y `operador` (preservando `admin → /backoffice/despacho` según `MD-01 A`). |
| `frontend/tests/Kan19Fase0.test.tsx` | Líneas `1103-1142` prueban `DP-4a` (`/salud` standalone sin `403`), retirada por **`DA-01 B`**, y menús de `BackofficeLayout` (sin `Usuarios y Perfiles` ni `farmaceutico`/`operador`). | Actualizar `Kan19Fase0.test.tsx:1103-1142` a **`DA-01 B`** (`403 Acceso restringido` en `/salud` para `guest`, `cliente`, `motorizado`, `farmaceutico`, `operador`), verificar `Usuarios y Perfiles` para `admin` y menús de `farmaceutico`/`operador`. |

#### 11.2 Nuevas suites y requisito obligatorio de cobertura (`AGENTS.md §7`, `SECURITY-REPORT.md S-10`)

- **Nuevas suites (`TESTER`):**
  - `backend/tests/test_hu12_usuarios_rbac.py` (cubre todos los casos de §1–§9: listado, filtros, perfiles, alta staff, rechazo `cliente`, `409` duplicado, DP-2, `bcrypt`, `PA-08`, baja lógica, anti-lockout incluyendo concurrencia `H-03`, `PA-12 A` `429`/`409` + RabbitMQ `email.auth`, cambio obligatorio `DA-02 A` + rate limit `3/min/IP`, `PA-11 A`, `H-02`, `S-05` en los 7 puntos protegidos incluyendo `auth/me` y `carrito`, matriz `PA-10` + `DA-04 A` + `H-01` + `H-04`, delta LPDP `HU-01`, auditoría JSON sin secretos y seed no destructivo `S-08`/`H-09`).
  - `frontend/tests/BackofficeUsuarios.test.tsx` (cubre `HU-12-S1`–`S5`, `Zod`, `PA-08`, anti-lockout UI, `PA-12 A` deshabilitación/`429`, `/cambiar-contrasena` aislado en `AuthIsolatedLayout` + `DA-02 A`, guardia global `debe_cambiar_password`, `BackofficeLayout` 6 roles + `DA-01 B` + `H-01`, `StorefrontLayout` y `BackofficeReportes` `H-05`).
- **Cobertura mínima obligatoria en veredicto (`AGENTS.md §7`):** **`≥ 85%`** en los módulos de seguridad, usuarios y autenticación:
  ```powershell
  pytest --cov=src.core.rbac --cov=src.modules.usuarios --cov=src.modules.auth --cov-report=term-missing --cov-fail-under=85
  ```
- **Regresión total obligatoria:** `pytest` (toda la suite backend) y `pnpm test` + `pnpm build` (toda la suite frontend) en verde.

---

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| **Rutas API nuevas** | `/api/v1/backoffice/usuarios`, `/api/v1/backoffice/usuarios/{id}`, `/api/v1/backoffice/usuarios/{id}/reenviar-activacion`, `/api/v1/backoffice/usuarios/{id}/recuperar-contrasena`, `/api/v1/backoffice/perfiles`, `/api/v1/auth/cambiar-contrasena` |
| **Rutas Frontend nuevas** | `/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar`, `/cambiar-contrasena` |
| **Perfiles / Roles (6)** | `"admin"`, `"supervisor"`, `"farmaceutico"`, `"operador"`, `"motorizado"`, `"cliente"` |
| **Perfiles Staff creables/editables (5)** | `"admin"`, `"supervisor"`, `"farmaceutico"`, `"operador"`, `"motorizado"` |
| **Estados de usuario (3)** | `"pendiente_activacion"`, `"activo"`, `"suspendido"` |
| **Migración Alembic** | `backend/alembic/versions/0008_extend_usuarios_rbac_lpdp.py` (`revision = "0008"`, `down_revision = "0007"`) |
| **Columnas nuevas en `usuarios` (5)** | `consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en` |
| **FK e índice nuevos** | `fk_usuarios_creado_por`, `ix_usuarios_rol_estado` |
| **Claim JWT** | `"tv"` (int = `usuarios.token_version`), `"sub"`, `"rol"`, `"scopes"` |
| **Campos payload / DTO** | `acepta_tratamiento_datos`, `debe_cambiar_password`, `password_inicial`, `nueva_password`, `creado_por`, `actualizado_en`, `creado_en`, `items`, `total`, `limit`, `offset`, `codigo`, `nombre`, `categoria`, `alta_desde_backoffice`, `rol_editable`, `modulos_habilitados`, `descripcion` |
| **Mensajes API exactos** | `"No autenticado o token inválido."`, `"Token expirado. Inicie sesión nuevamente."`, `"Acceso restringido a administradores."`, `"Acceso restringido al personal autorizado de reportería."`, `"Debes cambiar tu contraseña inicial antes de operar en el sistema."`, `"El correo electrónico ya se encuentra registrado."`, `"Usuario no encontrado."`, `"El rol de las cuentas cliente es inmutable y no puede modificarse."`, `"Protección anti-lockout: no puedes suspender ni cambiar el rol de tu propia cuenta de administrador."`, `"Protección anti-lockout: debe existir al menos un administrador activo en el sistema."`, `"Una cuenta pendiente de activación debe activarse mediante su enlace de activación."`, `"Debe indicar al menos el perfil o el estado a actualizar."`, `"La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y números."`, `"La nueva contraseña debe ser distinta a la contraseña inicial."`, `"No tienes un cambio obligatorio de contraseña pendiente."`, `"Enlace de activación reenviado correctamente."`, `"Enlace de recuperación de contraseña enviado correctamente."`, `"Solo se puede reenviar la activación a cuentas en estado pendiente de activación."`, `"Solo se puede enviar recuperación de contraseña a cuentas en estado activo."`, `"Límite de envíos alcanzado: espera 15 minutos entre reenvíos (máximo 3 por cada 24 horas)."`, `"Límite de envíos alcanzado: espera 15 minutos entre envíos (máximo 3 por cada 24 horas)."`, `"Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro."`, `"Motorizado no encontrado."` |
| **Textos / Labels / Controles UI** | Ítem menú: `"Usuarios y Perfiles"`; Headings: `"Usuarios y Perfiles"`, `"Nuevo usuario de staff"`, `"Gestionar usuario"`, `"Cambiar contraseña inicial"`; Botones: `"Nuevo usuario de staff"`, `"Crear usuario de staff"`, `"Guardar perfil"`, `"Suspender cuenta"`, `"Reactivar cuenta"`, `"Reenviar enlace de activación"`, `"Enviar recuperación de contraseña"`, `"Guardar nueva contraseña"`, `"Cerrar sesión"`; Columnas tabla: `"Correo electrónico"`, `"Perfil"`, `"Estado"`, `"Fecha de creación"`, `"Acciones"`; Error `403`: `"403 Acceso restringido"`; Checkbox LPDP: `#acepta_tratamiento_datos` (`name="acepta_tratamiento_datos"`) con texto `"Autorizo a Botica la Luz a usar y gestionar mi información personal (incluyendo su consulta por personal autorizado) conforme a la LPDP."`; Enlace Reportes→Inventario: `"Ver en inventario"`; Enlace Storefront→Backoffice: `"Panel operativo"` |
| **Módulo compartido backend** | `backend/src/core/rbac.py` (`DA-03 A1`) |
| **Cola y eventos RabbitMQ** | Cola `"email.auth"`; eventos `"auth.activacion_solicitada"`, `"auth.recuperacion_solicitada"` |

---

## Rutas de cada rol

> **Origen:** [`AGENTS.md`](../AGENTS.md) (§Propiedad de rutas). Cada rol toca **únicamente** sus rutas y realiza commits con prefijo `[TESTER]` o `[DEV]`.

| Rol | Rutas permitidas | Origen |
|---|---|---|
| **TESTER** | `backend/tests/test_hu12_usuarios_rbac.py` (nuevo), `backend/tests/test_hu01_auth.py`, `backend/tests/test_hu02_password_recovery.py`, `backend/tests/test_hu05_cart_reservations.py`, `backend/tests/test_hu06_ocr_recetas.py`, `backend/tests/test_hu07_pagos_pedidos.py`, `backend/tests/test_hu08_despacho.py`, `backend/tests/test_hu09_reclamos.py`, `backend/tests/test_hu10_contingencia_stock.py`, `backend/tests/test_hu11_reportes_backoffice.py`, `backend/tests/test_kan25_despacho.py`, `frontend/tests/BackofficeUsuarios.test.tsx` (nuevo), `frontend/tests/Registro.test.tsx`, `frontend/tests/Kan19Caracterizacion.test.tsx`, `frontend/tests/Kan19Fase0.test.tsx`, `frontend/tests/Kan20Auth.test.tsx` | `AGENTS.md` §Propiedad de rutas (`backend/tests/**`, `frontend/tests/**`) |
| **DEV** | `backend/src/core/rbac.py` (nuevo), `backend/src/core/rate_limit.py`, `backend/src/main.py`, `backend/src/modules/usuarios/**` (nuevo), `backend/src/modules/auth/**`, `backend/src/modules/despacho/{auth,router,service,seed}.py`, `backend/src/modules/inventario/{auth,router}.py`, `backend/src/modules/reclamos/{auth,router}.py`, `backend/src/modules/reportes/auth.py`, `backend/src/modules/pagos/auth.py`, `backend/src/modules/carrito/router.py`, `backend/alembic/versions/0008_extend_usuarios_rbac_lpdp.py` (nuevo), `frontend/package.json`, `frontend/pnpm-lock.yaml` (o `package-lock.json` según lockfile vigente), `frontend/src/App.tsx`, `frontend/src/layouts/{BackofficeLayout,StorefrontLayout}.tsx`, `frontend/src/store/useAuthStore.ts`, `frontend/src/services/{auth,usuarios}.ts`, `frontend/src/pages/{BackofficeUsuarios,UsuarioForm,UsuarioEditar,CambiarContrasena}.{tsx,module.css}` (nuevos), `frontend/src/pages/{Login,Registro,BackofficeReportes}.tsx` | `AGENTS.md` §Propiedad de rutas (`backend/src/**`, `backend/alembic/**`, `frontend/src/**` excl. tests, `frontend/package.json`) |
| **Solo LEAD / humano** | `contratos/**`, `docs/**`, `HUs/**`, `adrs/**`, `TECH-DESIGN.md`, `AGENTS.md` | `AGENTS.md` §Propiedad de rutas |

---

## Avisos de contexto

- **Deuda en la zona del cambio (`SECURITY-REPORT.md` — `H-08`):** No existen `DEUDA.md` ni `PATRONES.md` dedicados; la deuda de seguridad vive en `SECURITY-REPORT.md`. `HU-12` remedia **`S-05`** y **`S-08`** y cierra **`S-17`** documentalmente (`DA-05 A`), pero permanecen abiertos en el repo **`S-01`** (default público de `JWT_SECRET` en `backend/src/config.py:33-35`), **`S-02`** (cookie `guest_session_id` sin firma HMAC en `carrito/router.py:57-74`) y **`S-10`** (`pytest-cov >= 85%` no automatizado en `.github/workflows/ci.yml:80`). Se recomienda tratar `S-01` como bloqueante de *go-live* junto con `HU-12` (`PA-09`), fuera de este contrato salvo indicación contraria del humano.
- **Patrones aplicables (`AGENTS.md §6`, `ADR-0021`):** En backend, capas `router -> service -> repository` + `schemas.py` + `auth.py`, `async/await` nativo y logger JSON con `correlation_id`. En frontend, CSS Modules (`*.module.css`) + `tokens.css`, componentes de `frontend/src/components/ui`, importación nominal de `lucide-react` y `React.lazy` para vistas de Backoffice.

---

## Decisiones propuestas (cerradas en Gate Humano 2026-12-14)

| # | Micro-decisión | Decisión aprobada | Por qué hacía falta | Estado |
|---|---|---|---|---|
| **MD-01 (`H-06`)** | Ruta por defecto de `admin` en `Login.tsx` (`getDefaultRouteForRole`) y al completar `/cambiar-contrasena` | **Opción A aprobada:** Preservar `admin → '/backoffice/despacho'` en `getDefaultRouteForRole` (0 cambios en `Kan20Auth.test.tsx:431,443`), manteniendo `BackofficeLayout`/`StorefrontLayout` en `'/backoffice/reportes'`. | Evita discrepancia directa entre `TESTER` y `DEV` en `Login.tsx:13` y `Kan20Auth.test.tsx:431,443`. | **Aprobada — Opción A** (`2026-12-14`, usuario humano) |
| **MD-02** | Texto exacto de `FORBIDDEN_REPORTES` en `backend/src/modules/reportes/auth.py:15` vs `test_hu11_reportes_backoffice.py:56` | **Opción A aprobada:** Actualizar a `"Acceso restringido al personal autorizado de reportería."` (refleja los 4 roles de `PA-10`) y actualizar `MSG_RBAC` en `test_hu11_reportes_backoffice.py:56`. | `test_hu11_reportes_backoffice.py:56` compara el string exacto; sin fijarlo, `TESTER` y `DEV` divergirán. | **Aprobada — Opción A** (`2026-12-14`, usuario humano) |
| **MD-03** | Códigos HTTP exactos y mensajes de error en reglas de borde de `usuarios` y `cambiar-contrasena` | **Aprobado:** `422` para validaciones de payload/rol inválido/`cliente` en `rol`/DP-2/clave igual a la inicial; `409 Conflict` para duplicado de email, mutación de rol de cuenta `cliente` (`PA-08`), anti-lockout (`RF-09.6`), reactivación directa de `pendiente_activacion`, y `cambiar-contrasena` cuando `debe_cambiar_password == false`, con los mensajes exactos de §2, §3, §4.3, §5 y §7.2. | `HU-12` dejaba "`422`/`400` o `409`" abierto para el contrato; `TESTER` verificará el código y `detail` exactos. | **Aprobada** (`2026-12-14`, usuario humano) |
| **MD-04** | Esquema JSON de paginación en `GET /api/v1/backoffice/usuarios` y forma de `GET /api/v1/backoffice/perfiles` | **Aprobado:** `GET /backoffice/usuarios?q=&rol=&estado=&limit=20&offset=0` → `{ items, total, limit, offset }` (orden `creado_en DESC, id DESC`, máx. `limit=100`) y `GET /backoffice/perfiles` → `{ items: [{ codigo, nombre, categoria, alta_desde_backoffice, rol_editable, modulos_habilitados, descripcion }] }` (6 perfiles en orden fijo). | Fija nombres de campos exactos para que `TESTER` y `DEV` construyan el mismo contrato JSON. | **Aprobada** (`2026-12-14`, usuario humano) |
| **MD-05** | Acción `Suspender cuenta` en UI (directa vs diálogo de confirmación) y elementos opcionales UX (`HU-12.md:354-359`) | **Opción A aprobada:** Acción directa al pulsar `"Suspender cuenta"` (sin modal bloqueante en v1), extras de `HU-12.md:354-359` opcionales fuera de contrato, y mensaje `422` LPDP exacto `"Debes aceptar el uso de tu información personal (LPDP) para continuar con el registro."`. | Evita desacuerdos entre `TESTER` y `DEV` sobre un modal de confirmación no solicitado por la HU. | **Aprobada — Opción A** (`2026-12-14`, usuario humano) |

---

## Fuera del contrato (decide el DEV)

- Organización interna de funciones, clases auxiliares, helpers de validación `Zod` y nombres internos de estilos CSS Modules (respetando `AGENTS.md §6`, `ADR-0021` y el principio `H-07` de reutilizar `Depends(get_db_session)`).
- Diseño visual detallado (espaciados, íconos decorativos `lucide-react`, animaciones suaves) siempre que cumpla `DESIGN-SYSTEM.md` WCAG 2.1 AA y los selectores semánticos/ARIA fijados en §10 y "Nombres que no se negocian".
- Si `UsuarioForm` y `UsuarioEditar` comparten componentes auxiliares internos o helpers de validación DP-2.
- Elementos UX opcionales según `MD-05 A` (p. ej. indicador visual de requisitos DP-2, botón mostrar/ocultar contraseña, badge `"Tu cuenta"`, acordeón móvil), siempre que no alteren los labels ni intercepten el submit estándar ni agreguen modales bloqueantes en `"Suspender cuenta"`.

---

## Preguntas abiertas para el humano

*Ninguna — `contratos/CONTRATO-HU-12.md` (`v1.0`) aprobado en Gate Humano el `2026-12-14` con las 5 micro-decisiones (`MD-01`–`MD-05`) cerradas.*

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 2026-12-14 | Versión inicial completa de `CONTRATO-HU-12.md` cubriendo `CC-01 v1.2` (`PA-08`–`PA-12`, `DA-01`–`DA-06`, `H-01`–`H-05`, `H-07`, `H-09`), delta LPDP `HU-01`, migración `0008`, regresión en suites existentes y cobertura `≥ 85%`. | Encargo `LEAD` tras aprobación de Gate Humano ARCH (`2026-12-14`). | Pendiente |
| v1.0 | 2026-12-14 | Cierre de Gate Humano: `MD-01 A`, `MD-02 A`, `MD-03`, `MD-04` y `MD-05 A` aprobadas; estado actualizado a `Aprobado` y listo para construcción paralela `TESTER` ║ `DEV` en rama `feat/hu-12-usuarios-rbac`. | Aprobación explícita en Gate Humano. | Usuario humano (`2026-12-14`) |
