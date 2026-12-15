# Validación de Negocio BA y Análisis de Deltas — Control de Cambio `CC-01` (`HU-12`)

| Campo | Detalle |
|---|---|
| **Proyecto** | Plataforma E-commerce — Botica la Luz (`Ecommerce_DMC` / Jira `KAN`) |
| **Control de Cambio validado** | `CC-01` (`ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md`, **`v1.1 — Cerrado / Aprobado`**, `2026-12-14`, incluye cierre de `PA-08`, `PA-09` y `PA-10`) |
| **Insumos verificados** | `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.1`), `docs/pm/EVALUACION-CC-01-HU-12.md`, `PRD.md` (`v1.9`), `docs/pm/PRIORIZACION-HUs.md`, `docs/hus/MAPA-JIRA.md`, `HUs/HU-01`, `HU-02`, `HU-08`, `HU-09`, `HU-10`, `HU-11`, `docs/ux/ARQUITECTURA-NAVEGACION.md`, `adrs/0015-lpdp.md`, `adrs/0017-tokens-seguridad.md` y código verificado (`backend/src/modules/auth/models.py`, `schemas.py`, `service.py`, `backend/src/modules/*/auth.py`, `backend/src/modules/despacho/seed.py`, `frontend/src/pages/Registro.tsx`, `frontend/src/layouts/BackofficeLayout.tsx`) |
| **Fecha de validación** | `2026-12-14` *(sincronizado con `CC-01 v1.1` el `2026-12-14 22:17`)* |
| **Rol autor** | Business Analyst (`BA`) |
| **Entregables BA generados** | `HUs/HU-12-gestion-usuarios-y-roles-rbac.md`, `docs/ba/VALIDACION-CC-01-HU-12.md`, actualización de `docs/hus/MAPA-JIRA.md` |
| **Estado de validación BA** | **Consistente en reglas cerradas (`DUDA-01`–`DUDA-10` y `PA-08`–`PA-10` RESUELTOS)** · **2 Puntos Abiertos vigentes** (`PA-11` y `PA-12` detectados por BA) · **Deltas exactos documentados** para `HU-01`, `HU-08`, `HU-09`, `HU-10` y `HU-11` |

---

## 1. Veredicto de Consistencia de Negocio (`CC-01 v1.0` ↔ `PRD.md v1.9` ↔ Backlog existente)

### 1.1 Reglas de negocio cerradas y verificadas (sin contradicciones internas)

| # | Regla cerrada (`CC-01 v1.0` / `PRD.md v1.9`) | Evidencia verificada de línea base actual en el repositorio | Consistencia BA |
|---|---|---|---|
| 1 | **Acceso exclusivo `admin` + anti-lockout** (`DUDA-07`, `RF-09.1`, `RF-09.6`) | `frontend/src/layouts/BackofficeLayout.tsx` (líneas 38–88) actualmente solo lista 5 rutas operativas para `admin` sin ruta `/backoffice/usuarios`; no existe módulo `backend/src/modules/usuarios/`. | ✅ Consistente con `AGENTS.md §5/§8` y `PRD.md v1.9`. |
| 2 | **Perfiles predefinidos sin CRUD dinámico** (`DUDA-01 = A`, `RF-09.2`) | `backend/src/modules/auth/models.py` (línea 23) usa `rol: VARCHAR(32)` sin tabla de roles/permisos dinámicos. | ✅ Consistente; CRUD dinámico explícitamente excluido en `PRD.md §3.2` y `HU-12`. |
| 3 | **6 perfiles oficiales y matriz de accesos (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`)** (`DUDA-02`, `PA-10` resuelto `v1.1`, `RF-09.2`) | Hoy el código maneja solo 4 roles (`cliente`, `motorizado`, `supervisor`, `admin`): `despacho/auth.py` (líneas 17, 50–52) solo permite `admin`/`motorizado`; `inventario/auth.py` (línea 35) exige `rol == "admin"`; `reportes/auth.py` (línea 16) exige `{"admin", "supervisor"}`; `reclamos/auth.py` (líneas 58–66) usa `cliente`, `motorizado`, `admin`. | ⚠️ **Consistente en `CC-01 v1.1`, y genera deltas obligatorios de alineación** sobre `HU-08`, `HU-09`, `HU-10` y `HU-11` (además de ampliar `reclamos/auth.py` y `reportes/auth.py` para `farmaceutico` y `operador`, ver Sección 3). |
| 4 | **Alta exclusiva de staff + contraseña inicial DP-2 + cambio obligatorio en 1.er login** (`DUDA-03 = B`, `RF-09.3`, `RF-09.4`) | `backend/src/modules/auth/service.py` (línea 52) ya implementa política **DP-2** (`is_strong_password`) y `bcrypt`; no existe `debe_cambiar_password` ni ruta `/cambiar-contrasena`. | ✅ Consistente y preserva la cuota SMTP diaria (`ADR-0018`). Requiere cerrar el caso borde `PA-11`. |
| 5 | **Listado integral (staff + clientes) + edición de rol solo entre staff (rol `cliente` inmutable) + baja lógica + soporte de credenciales** (`DUDA-04`, `DUDA-07`, `PA-08` resuelto `v1.1`, `RF-09.1`, `RF-09.5`) | `Usuario.estado` ya soporta `pendiente_activacion`, `activo`, `suspendido` (`models.py` línea 25), y `auth/service.py` ya cuenta con eventos `auth.activacion_solicitada` y `auth.recuperacion_solicitada` sobre `email.auth`. | ✅ Consistente (`PA-08` resuelto: `cliente` inmutable); requiere cerrar `PA-12` (cooldown/tope diario y estados incompatibles en envíos del `admin`). |
| 6 | **Campos mínimos de negocio + columnas técnicas/LPDP** (`DUDA-05 = A`, `RNF-02`) | `backend/src/modules/auth/models.py` (líneas 20–27) hoy contiene exactamente `id`, `email`, `password_hash`, `rol`, `estado`, `creado_en`. | ✅ Cumple `ADR-0015` (minimización LPDP); solo se agregan las 5 columnas técnicas/LPDP acordadas. |
| 7 | **Revocación inmediata en BD — remediación `S-05`** (`DUDA-06 = A`, `RF-09.7`) | **Brecha verificada en código:** `despacho/auth.py`, `inventario/auth.py`, `reclamos/auth.py`, `reportes/auth.py` y `pagos/auth.py` solo decodifican el JWT sin consultar MySQL; además, `auth/service.py` (`get_me`, líneas 232–241) no bloquea al usuario cuando `usuario.estado == "suspendido"` (solo retorna el campo `estado`). | ✅ Consistente; debe aplicarse transversalmente a todos los guards protegidos (Backoffice y endpoints autenticados de clientes + `auth/me`). |
| 8 | **Auditoría ligera: logs JSON + `creado_por` / `actualizado_en`** (`DUDA-08 = A`, `RF-09.8`) | `auth/service.py` ya usa `get_correlation_id()` (`src/core/logging.py`). No existe tabla `auditoria_usuarios`. | ✅ Consistente con `AGENTS.md §6`; sin pantalla de historial en esta versión. |
| 9 | **Seed *bootstrap* no destructivo — remediación `S-08`** (`DUDA-09 = A`, `RF-09.9`) | **Brecha verificada en código:** `backend/src/modules/despacho/seed.py` (líneas 83–86) ejecuta `else: usuario.rol = rol; usuario.estado = "activo"; usuario.password_hash = hash_password(password)` sobrescribiendo cambios previos. | ✅ Consistente; se corrige omitiendo sobrescritura cuando el email ya existe. |
| 10 | **Consentimiento LPDP obligatorio en `/registro`** (`DUDA-10`, `RF-01.1`, `RF-01.3`) | **Brecha verificada en código:** `frontend/src/pages/Registro.tsx` (líneas 65–83) y `backend/src/modules/auth/schemas.py` (`RegistroRequest`, líneas 4–9) hoy solo solicitan `email`, sin casilla ni campo `acepta_tratamiento_datos`. | ✅ Consistente en `CC-01`/`PRD v1.9`; genera delta directo sobre `HU-01` (ver Sección 3.1). `HU-02` queda sin cambios funcionales. |

---

## 2. Estado de Puntos Abiertos y Conflictos Detectados (Sin Resolver en Silencio)

### 2.1 Puntos Abiertos del PM — **RESUELTOS por el Product Owner (`2026-12-14`, `CC-01 v1.1`)**

| ID | Tema | Estado | Decisión cerrada por el Product Owner (`CC-01 v1.1`) | Impacto aplicado en BA |
|---|---|---|---|---|
| **PA-08** | **Edición de rol sobre cuentas `cliente` existentes** | **RESUELTO (`2026-12-14`)** | El cambio de rol al editar aplica **únicamente entre los 5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`). El rol **`cliente` es inmutable** (no se promueve `cliente` a staff ni se degrada staff a `cliente`; sobre `cliente` solo aplican consulta, suspensión/reactivación y soporte de credenciales). | Incorporado en `HU-12` (CA-6, Escenario 7 Gherkin y Exclusiones). |
| **PA-09** | **Tier y clasificación MoSCoW formal de `HU-12`** | **RESUELTO (`2026-12-14`)** | **`HU-12`** queda priorizada oficialmente como **`P0 / Must have`** para salida a producción real (*go-live*). | Registrado en cabecera y Puntos Abiertos Resueltos de `HU-12`. |
| **PA-10** | **Matriz operativa de `farmaceutico` y `operador` (Reclamos, Reportes, `/salud` y `PA-02`)** | **RESUELTO (`2026-12-14`)** | **`farmaceutico`** y **`operador`** tienen acceso **AMBOS** a **Reportes (`/backoffice/reportes`)** y **Reclamos (`/backoffice/reclamos`)**, además de su módulo principal (`farmaceutico` en `/backoffice/despacho`; `operador` en `/backoffice/inventario` incluida la etiqueta manual `"Precios bajos"` de `PA-02`). Ambos quedan **sin acceso** a `/salud` ni `/backoffice/usuarios` (ni al módulo principal del otro rol). | Incorporado en `HU-12` (CA-2, Escenario 1) y reflejado en los deltas exactos de **`HU-09` (Reclamos)**, **`HU-10` (Inventario)** y **`HU-11` (Reportes)** en Sección 3. |

### 2.2 Únicos Puntos Abiertos Vigentes — Detectados en la validación BA (pendientes antes de `CONTRATO-HU-12.md`)

| ID | Tema | Evidencia del hueco | Pregunta exacta para el negocio / PO | Impacto si no se confirma |
|---|---|---|---|---|
| **PA-11** | **Interacción entre recuperación de contraseña (`HU-02`) y `debe_cambiar_password = true`** | En `CC-01` §2.2.A.2 (`DUDA-03 = B`), una cuenta de staff nueva nace con `estado = "activo"` y `debe_cambiar_password = true`. En `backend/src/modules/auth/service.py` (línea 150), `solicitar_recuperacion` acepta cualquier usuario con `estado == "activo"`, y `CC-01` §2.2.A.3 permite al `admin` disparar recuperación para cuentas `activo`. No está especificado qué ocurre con `debe_cambiar_password` si el usuario define nueva contraseña vía `/restablecer` (`HU-02`) antes de hacer su primer login. | *Si un usuario de staff con `debe_cambiar_password = true` restablece su contraseña mediante el enlace de recuperación (`/restablecer`), ¿el sistema debe cambiar automáticamente `debe_cambiar_password` a `false` e incrementar `token_version` (dando por cumplido el cambio obligatorio), o debe impedir la recuperación mientras no complete el primer ingreso con la contraseña inicial?* | Doble cambio forzado de contraseña o inconsistencia entre `auth/restablecer` y `auth/cambiar-contrasena` en `CONTRATO-HU-12.md`. |
| **PA-12** | **Aplicación del cooldown de 15 min / tope diario (`ADR-0017`) y validación de estado en acciones administrativas de credenciales** | `ADR-0017` (C-04) y `auth/service.py` (líneas 37–38, 93, 151–164) aplican cooldown de 15 min y tope de 3 recuperaciones/24h de forma silenciosa (HTTP 200 anti-enumeración) para proteger la cuota SMTP (`ADR-0018`). En los nuevos endpoints administrativos `POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion` y `.../recuperar-contrasena` (solo `admin`, donde no aplica anti-enumeración), no se definió si el cooldown/tope aplica con error explícito (`429`) ni qué código/UX corresponde si la cuenta está en estado incompatible (`activo`/`suspendido` al reenviar activación; `pendiente_activacion`/`suspendido` al recuperar contraseña). | *En las acciones administrativas `reenviar-activacion` y `recuperar-contrasena`, ¿se mantiene el cooldown de 15 minutos y el tope diario de 3 envíos devolviendo un error explícito (`429`) al `admin`, o el `admin` puede forzar el envío? Además, ante un estado incompatible, ¿confirma deshabilitar el botón en UI y responder `409 Conflict` / `400` desde backend?* | Riesgo de discrepancia entre TESTER y DEV en códigos HTTP y manejo de cuota SMTP (`ADR-0018`). |

### 2.3 Conflictos documentales y brechas técnicas verificadas (con evidencia archivo:línea)

1. **`HU-01` CA-5 vs `ADR-0017` / `CC-01` §2.5 / Código actual (anti-enumeración):**
   - `HUs/HU-01-autoregistro-y-autenticacion-cliente.md` (línea 21) redacta: *"Si el correo ya se encuentra registrado previamente en el sistema, se rechaza la creación de una cuenta duplicada y se orienta al usuario hacia el inicio de sesión o al flujo de recuperación de contraseña."*
   - Sin embargo, `ADR-0017` (C-04), `CC-01` §2.5 (línea 144), `PRD.md v1.9` (`RF-01.3`), `backend/src/modules/auth/service.py` (líneas 41–43, 86–101) y `frontend/src/pages/Registro.tsx` (líneas 10–11, 85–98) aplican **respuesta genérica HTTP 200 anti-enumeración** con enlaces neutros permanentes a `/login` y `/recuperar`, sin confirmar si el correo ya estaba registrado.
   - **Acción requerida al aplicar el delta de `HU-01`:** armonizar CA-5 con la regla anti-enumeración vigente para eliminar la contradicción con `CC-01` y `ADR-0017`.
2. **Impacto ampliado de `PA-10` (`CC-01 v1.1`) sobre `HU-09` (Reclamos) y `HU-11` (Reportes) + código backend:**
   - En código actual, `backend/src/modules/reclamos/auth.py` (líneas 58–66) restringe consultas Backoffice a `admin` (y `cliente`/`motorizado` según endpoint) y `BackofficeLayout.tsx` (línea 45) limita `/backoffice/reclamos` a `admin`; asimismo `backend/src/modules/reportes/auth.py` (línea 16) fija `ROLES_REPORTES = {"admin", "supervisor"}`, y `HUs/HU-11` (línea 19) omitía al rol `operador`.
   - Con `PA-10` resuelto en `CC-01 v1.1`, tanto **`HU-09`** (panel `/backoffice/reclamos`) como **`HU-11`** (`/backoffice/reportes`) deben habilitar explícitamente a **`farmaceutico`** y **`operador`** (ver deltas exactos en Secciones 3.4 y 3.5).
3. **Comportamiento actual de `GET /api/v1/auth/me` frente a cuentas suspendidas (`S-05`):**
   - Evidencia: `backend/src/modules/auth/service.py` (líneas 232–241) devuelve `200 OK` con `"estado": "suspendido"` en lugar de rechazar la sesión revocada, mientras que `login` (líneas 213–214) sí devuelve `403`. ARCH y LEAD deben asegurar que la remediación `S-05` abarque también `GET /api/v1/auth/me` y todos los endpoints autenticados de clientes (`pagos`, `reclamos`, carrito/OCR).

---

## 3. Deltas Exactos sobre Historias de Usuario Existentes

> **Nota operativa:** En cumplimiento del encargo BA actual, las HUs existentes (`HU-01`, `HU-08`, `HU-09`, `HU-10`, `HU-11`) **no fueron sobrescritas todavía**; a continuación se entregan los **deltas exactos archivo:línea** actualizados a `CC-01 v1.1` listos para aprobación humana y aplicación controlada junto con el gate de `HU-12`.

### 3.1 Delta exacto sobre `HU-01` — Consentimiento informado LPDP obligatorio (`RF-01.1`, `RF-01.3`, `DUDA-10`)

- **Archivo impactado:** `HUs/HU-01-autoregistro-y-autenticacion-cliente.md`
- **Origen de negocio:** `CC-01 v1.0` §1.2.3, §2.5, `DUDA-07`, `DUDA-10`; `PRD.md v1.9` §3.1, `RF-01.1`, `RF-01.3`, `RNF-02`.

| Ubicación actual (`HU-01`) | Estado actual (verificado) | Delta exacto requerido |
|---|---|---|
| **Historia de usuario** (línea 5) | *"ingresando únicamente mi correo electrónico"* | Actualizar a: *"ingresando mi correo electrónico y confirmando mi consentimiento informado de uso de información personal (LPDP)"*. |
| **Alcance — Sección y RFs** (líneas 9–10) | Solo cita `RF-01.1`. | Agregar **`RF-01.3`** (`CC-01` / `DUDA-10`: casilla obligatoria sin pre-marcar con texto estándar de Botica la Luz, `acepta_tratamiento_datos: true`, persistencia UTC en `usuarios.consentimiento_datos_en` y no bloqueo retroactivo de cuentas históricas). |
| **Alcance — Cobertura** (línea 12) | *"Formulario web de autoregistro con campo único de correo electrónico..."* | Incluir *"casilla obligatoria de consentimiento informado LPDP (sin pre-marcar), persistencia auditable de la aceptación (`consentimiento_datos_en` UTC), respeto de cuentas históricas..."*. |
| **CA-1** (línea 15) | *"solicita únicamente el correo electrónico del cliente."* | Actualizar a: solicita el **correo electrónico** y la **confirmación explícita mediante casilla de verificación obligatoria (desmarcada por defecto)** con el texto estándar de autorización de uso de información personal de Botica la Luz (incluyendo visualización/gestión administrativa por personal autorizado conforme a LPDP). Sigue sin exigir nombres, documentos, teléfonos ni contraseñas manuales en el registro inicial. |
| **CA-5** (línea 21 — conflicto anti-enumeración) | *"Si el correo ya se encuentra registrado previamente en el sistema, se rechaza la creación de una cuenta duplicada..."* | Armonizar con `ADR-0017` y `CC-01` §2.5: una vez validados el formato de correo y `acepta_tratamiento_datos: true`, si el correo ya existe se **preserva la respuesta genérica anti-enumeración** (HTTP 200 sin revelar existencia) sin duplicar la cuenta, ofreciendo enlaces neutros permanentes a `/login` y `/recuperar`. |
| **Nuevo CA-6** (agregar tras línea 21) | *(No existe)* | **Consentimiento informado LPDP auditable y cuentas históricas (`RF-01.3`):** (a) si la casilla no está marcada, el frontend bloquea el envío con mensaje claro de validación y el backend (`POST /api/v1/auth/registro`) devuelve `422` si `acepta_tratamiento_datos` es `false` o ausente; (b) al aceptar, se persiste la fecha/hora UTC en `usuarios.consentimiento_datos_en`; (c) las cuentas históricas registradas previamente (`consentimiento_datos_en = NULL`) **no son bloqueadas** retroactivamente. |
| **Escenario 1 Gherkin** (líneas 28–36) | Solo ingresa correo y pulsa `"Registrarme"`. | Añadir paso `And marca la casilla obligatoria de consentimiento informado de uso de información personal de Botica la Luz` y aserción `And persiste la fecha y hora UTC de aceptación en "usuarios.consentimiento_datos_en"`. |
| **Nuevos Escenarios Gherkin 3 y 4** (agregar tras línea 49) | *(No existen)* | **Escenario 3 (Caso borde):** intento de registro sin marcar la casilla LPDP → bloqueo en frontend y rechazo HTTP `422` en backend sin crear cuenta ni enviar correo.<br>**Escenario 4 (Caso borde — Regresión cuentas históricas):** cliente existente con `consentimiento_datos_en = NULL` inicia sesión y opera normalmente sin bloqueo retroactivo. |

---

### 3.2 Delta exacto sobre `HU-08` — Separación del rol `farmaceutico` en Despacho (`DUDA-02`, `RF-07.1`, `RF-09.2`)

- **Archivo impactado:** `HUs/HU-08-buzon-despacho-logistico-y-ciclo-vida-pedidos.md`
- **Origen de negocio:** `CC-01 v1.0` §2.2.B (`DUDA-02`: `farmaceutico` = despacho de medicinas en `/backoffice/despacho`; `admin` = acceso integral; `motorizado` = hoja de ruta `/despacho`; `supervisor` queda acotado a `/backoffice/reportes` y `/salud`; `operador` queda acotado a `/backoffice/inventario`). `PRD.md v1.9` §3.1, §4 y `RF-07.1`.

| Ubicación actual (`HU-08`) | Estado actual (verificado) | Delta exacto requerido |
|---|---|---|
| **Historia de usuario** (línea 4) | *"Como Administrador de Pedidos / Supervisor logístico"* | Reemplazar por: **"Como Farmacéutico (`farmaceutico`) / Administrador (`admin`)"** *(y mantener a `motorizado` como actor de ejecución en campo en `/despacho`)*. Retirar `Supervisor` porque en `CC-01` `supervisor` no tiene acceso a `/backoffice/despacho`. |
| **Alcance — Actores** (línea 9) | *"4. Personas y Actores (Administrador de Pedidos, Motorizado)"* | Actualizar a: *"4. Personas y Actores (`farmaceutico`, `admin`, `motorizado`)"* y referenciar `RF-09.2` (`CC-01` / `DUDA-02`). |
| **CA-2** (línea 21) | *"Permite al supervisor visualizar paquetes de pedidos cercanos..."* | Reemplazar *"al supervisor"* por **"al farmacéutico (`farmaceutico`) o administrador (`admin`)"**. |
| **CA-3** (línea 23) | *"Asignación por supervisor: El administrador de pedidos puede seleccionar un lote..."* | Renombrar a **"Asignación desde buzón de despacho (`farmaceutico` / `admin`): El farmacéutico o administrador puede seleccionar un lote..."**. Mantener intacta la auto-asignación del `motorizado` en `/despacho` (línea 24). |
| **Nuevo subpunto RBAC en CA-5** (línea 34) | No explicita la segregación de roles en backend. | Explicitar que el acceso a `/backoffice/despacho` y sus endpoints administrativos corresponde exclusivamente a `farmaceutico` y `admin` (`despacho/auth.py`), bloqueando con `403` a `supervisor`, `operador` y `cliente`, y que `/despacho` (hoja de ruta) es **exclusivo de `motorizado`** (`admin` recibe `403`, ratificado en `H-01` / Gate 13/12/2026 y `Kan19Fase0.test.tsx:981`), con revalidación inmediata `S-05`. |
| **Escenario 1 Gherkin** (líneas 41–43) | *"Scenario: Supervisor agrupa pedidos..."* / *"When el supervisor ingresa al buzón de despacho..."* | Reemplazar `supervisor` por **`farmaceutico` (`el farmacéutico`)** para reflejar el rol oficial que opera el buzón de despacho. |
| **Escenario 2 Gherkin** (líneas 56–58) | *"Scenario: Operador intenta marcar directamente como 'Entregado'..."* / *"When un operador intenta forzar..."* | Reemplazar `operador` por **`farmaceutico` (`el farmacéutico`)** (ya que `operador` en `CC-01` es exclusivo de Inventario `/backoffice/inventario` y no tiene acceso al buzón de despacho). |

---

### 3.3 Delta exacto sobre `HU-10` — Separación del rol `operador` en Inventario (`DUDA-02`, `PA-10` resuelto `v1.1`, `RF-05.1`, `RF-09.2`)

- **Archivo impactado:** `HUs/HU-10-modulo-contingencia-inventario-y-edicion-manual.md`
- **Origen de negocio:** `CC-01 v1.1` §2.2.B (`DUDA-02` + `PA-10` resuelto: `operador` opera `/backoffice/inventario`, incluida la etiqueta manual `"Precios bajos"` de `PA-02`, junto con `admin`; `farmaceutico` queda sin acceso a Inventario).

| Ubicación actual (`HU-10`) | Estado actual (verificado) | Delta exacto requerido |
|---|---|---|
| **Historia de usuario** (línea 4) | *"Como Operador de Stock / Farmacéutico / Administrador"* | Reemplazar por: **"Como Operador de Inventario (`operador`) / Administrador (`admin`)"** *(retirando `Farmacéutico`, separado de Inventario según `DUDA-02` y `PA-10`)*. |
| **Alcance — Actores** (línea 9) | *"4. Personas y Actores (Administrador de Pedidos / Farmacéutico / Operador de Stock)"* | Actualizar a: *"4. Personas y Actores (`operador`, `admin`)"* y referenciar `RF-09.2` (`CC-01 v1.1`). |
| **CA-4 — Etiqueta `"Precios bajos"`** (línea 36) | *"activada o desactivada directamente por el operador/farmacéutico en la ficha del producto — PA-02"* | Actualizar de forma definitiva a **"operador (`operador`) o administrador (`admin`)"** (`PA-10` resuelto el `2026-12-14`). |
| **CA-5 — Seguridad RBAC** (línea 41) | *"Solo usuarios con rol autorizado (Administrador, Farmacéutico u Operador de Stock bajo RBAC) pueden acceder a este módulo."* | Reemplazar por: **"Solo usuarios con rol autorizado (`operador` y `admin` bajo RBAC en `inventario/auth.py` con revalidación inmediata `S-05`) pueden acceder a este módulo; los roles `farmaceutico`, `supervisor`, `motorizado` y `cliente` reciben `403 Forbidden`."** |
| **Escenario 1 Gherkin** (líneas 49–51) | *"Scenario: Farmacéutico actualiza existencias..."* / *"And el farmacéutico ha iniciado sesión..."* | Reemplazar `Farmacéutico` / `el farmacéutico` por **`Operador de Inventario` (`rol = "operador"`)**. |
| **Puntos Abiertos — `PA-02`** (línea 77) | *"que el operador/farmacéutico activa o desactiva..."* | Actualizar definitivamente a `operador` y `admin` (confirmado por cierre de `PA-10` en `CC-01 v1.1`). |

---

### 3.4 Delta exacto sobre `HU-09` — Acceso de `farmaceutico` y `operador` al Panel de Reclamos (`PA-10` resuelto `v1.1`)

- **Archivo impactado:** `HUs/HU-09-logistica-inversa-reclamos-y-cambio-fisico.md`
- **Origen de negocio:** `CC-01 v1.1` §2.2.B, §3 y §7 (`PA-10` resuelto el `2026-12-14`: además de `admin`, los roles `farmaceutico` y `operador` tienen acceso al Panel de reclamos `/backoffice/reclamos`).
- **Evidencia de código actual:** `backend/src/modules/reclamos/auth.py` (líneas 58–66) habilita `require_consulta = require_roles("cliente", "motorizado", "admin")` y `require_inspector` para `{"motorizado", "admin"}`; `frontend/src/layouts/BackofficeLayout.tsx` (línea 45) limita `/backoffice/reclamos` solo a `admin`.

| Ubicación actual (`HU-09`) | Estado actual (verificado) | Delta exacto requerido |
|---|---|---|
| **Alcance — Actores y Cobertura** (líneas 9 y 16) | Solo menciona `Cliente Final`, `Motorizado` y referencias genéricas al panel de control del administrador. | Incorporar explícitamente a los perfiles de Backoffice autorizados para el panel `/backoffice/reclamos`: **`admin`, `farmaceutico` y `operador`** (`PA-10` resuelto `CC-01 v1.1`), manteniendo la inspección física en campo (`/despacho`) para **`motorizado` y `admin`**, y el registro/consulta de mis reclamos (`/reclamos`) para **`cliente`**. |
| **CA-5 — Política estricta de Cero Reembolsos** (línea 39) | *"tanto en la interfaz del cliente como en el panel de control del administrador."* | Explicitar que el bloqueo absoluto de reembolsos aplica en la interfaz del `cliente` y en el panel `/backoffice/reclamos` para todos los perfiles con acceso (**`admin`, `farmaceutico` y `operador`**). |
| **Nuevo CA-7 — Seguridad RBAC del Panel de Reclamos** (agregar tras línea 43) | *(No existe)* | Explicitar que el acceso al panel `/backoffice/reclamos` y sus endpoints de gestión Backoffice en `reclamos/auth.py` corresponde exclusivamente a **`admin`, `farmaceutico` y `operador`** (con revalidación inmediata `S-05`), bloqueando con `403 Forbidden` a `supervisor`, `motorizado` (quien opera su vista de campo `/despacho`) y `cliente` (quien opera `/reclamos`). |

---

### 3.5 Delta exacto sobre `HU-11` — Acceso de `farmaceutico` y `operador` a Reportería (`PA-10` resuelto `v1.1`)

- **Archivo impactado:** `HUs/HU-11-reporteria-y-metricas-del-backoffice.md`
- **Origen de negocio:** `CC-01 v1.1` §2.2.B, §3 y §7 (`PA-10` resuelto el `2026-12-14`: acceso a `/backoffice/reportes` habilitado para **`admin`, `supervisor`, `farmaceutico` y `operador`**; sin acceso para `motorizado` ni `cliente`).
- **Evidencia de código actual:** `backend/src/modules/reportes/auth.py` (línea 16) tiene hoy `ROLES_REPORTES = {"admin", "supervisor"}` y `frontend/src/layouts/BackofficeLayout.tsx` (líneas 46, 51) solo habilita `/backoffice/reportes` para `admin` y `supervisor`.

| Ubicación actual (`HU-11`) | Estado actual (verificado) | Delta exacto requerido |
|---|---|---|
| **Título e Historia de usuario** (líneas 1 y 4) | Línea 4: *"Como Administrador de Pedidos / Farmacéutico / Operador de Stock (Supervisor)"* (nomenclatura compuesta previa a `CC-01`). | Actualizar línea 4 a los 4 perfiles oficiales de `CC-01 v1.1`: **"Como Administrador (`admin`), Supervisor (`supervisor`), Farmacéutico (`farmaceutico`) u Operador de Inventario (`operador`)"**. |
| **Alcance — Actores** (línea 9) | *"4. Personas y Actores (Administrador de Pedidos / Farmacéutico / Operador de Stock)"* | Actualizar a: *"4. Personas y Actores (`admin`, `supervisor`, `farmaceutico`, `operador`)"* y referenciar `RF-09.2` / `PA-10` (`CC-01 v1.1`). |
| **CA-1 — Acceso restringido al panel (RBAC)** (línea 19) | *"Solo usuarios con rol autorizado (Administrador, Supervisor o Farmacéutico) pueden acceder al panel de reportería del Backoffice."* (Omitía a `operador`.) | Actualizar a: **"Solo usuarios con rol autorizado (`admin`, `supervisor`, `farmaceutico` y `operador` en `reportes/auth.py` con revalidación inmediata `S-05`) pueden acceder al panel `/backoffice/reportes` (solo lectura CQRS); los roles `motorizado` y `cliente` reciben `403 Forbidden`."** |

---

### 3.6 Verificación sobre `HU-02` (Sin cambios funcionales)

- **`HU-02`** (`HUs/HU-02-recuperacion-de-contrasena.md`): **Sin cambios funcionales** (`CC-01` §4, `PRD.md v1.9` §3.1). Aplicada resolución **`PA-11` Opción A** (Gate Humano 14/12/2026): si una cuenta de staff con `debe_cambiar_password = true` completa `/restablecer`, limpia automáticamente `debe_cambiar_password = false` e incrementa `token_version += 1` (y rechaza cuentas `suspendido`, `H-02`).

---

## 4. Insumos y Alertas de Handoff para UX, ARCH y LEAD

### Para **UX** (`docs/ux/ARQUITECTURA-NAVEGACION.md` y wireframes)
1. Incorporar el ítem **"Usuarios y Perfiles"** (`/backoffice/usuarios`) en `BackofficeLayout` **solo** para `admin` (propuesta en `CC-01` Observación 3: entre `Reportes` y `Estado del sistema`).
2. Actualizar la matriz RBAC de 6 roles en `ARQUITECTURA-NAVEGACION.md` y `BackofficeLayout.tsx` reflejando **`PA-10` resuelto (`CC-01 v1.1`)**:
   - `farmaceutico`: menú con **Despacho** (`/backoffice/despacho` — inicio/retorno `403`), **Reclamos** (`/backoffice/reclamos`), **Reportes** (`/backoffice/reportes`) y **Ver tienda pública** (`/`). Sin Inventario, Usuarios ni `/salud`.
   - `operador`: menú con **Inventario** (`/backoffice/inventario` — inicio/retorno `403`), **Reclamos** (`/backoffice/reclamos`), **Reportes** (`/backoffice/reportes`) y **Ver tienda pública** (`/`). Sin Despacho, Usuarios ni `/salud`.
   - `supervisor`: **Reportes** (`/backoffice/reportes`), **Estado del sistema** (`/salud`) y **Ver tienda pública** (`/`).
3. Diseñar el wireframe `docs/ux/wireframes/HU-12.md`: listado unificado (staff + clientes con campos mínimos LPDP), panel informativo de perfiles predefinidos (sin CRUD dinámico), alta exclusiva de staff (selector sin `cliente`), **edición de rol deshabilitada/oculta sobre cuentas `cliente` (`PA-08` resuelto)**, protección anti-lockout visible y pantalla aislada `/cambiar-contrasena` (`AuthIsolatedLayout`, sin links de navegación).
4. Actualizar el wireframe de `HU-01` (`/registro`) con la casilla obligatoria sin pre-marcar de consentimiento informado LPDP y el bloque neutro anti-enumeración.
5. **Decisiones UI/técnicas cerradas en Gate Humano ARCH (`14/12/2026`):** `PA-12` Opción A (cooldown 15 min / tope 3/24h con `429` explícito + botón deshabilitado/`409` ante estado incompatible), `DA-01` Opción B (`/salud` exclusivo `admin`/`supervisor`), `DA-02` Opción A (nuevo JWT tras `/cambiar-contrasena`) y `H-01` (`/despacho` exclusivo `motorizado`).

### Para **ARCH** (`TECH-DESIGN.md` y `adrs/`)
1. Actualizar `ADR-0003`: incorporar exactamente las 5 columnas técnicas/LPDP en `usuarios` (`consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`) sin agregar campos personales adicionales (`DUDA-05 = A`) ni tablas de permisos dinámicos o `auditoria_usuarios`.
2. Actualizar `ADR-0004`: catálogo oficial de 6 roles con matriz definitiva de **`PA-10`** (`despacho/auth.py` → `admin`, `farmaceutico` [y `motorizado` en `/despacho`]; `inventario/auth.py` → `admin`, `operador`; `reclamos/auth.py` → panel backoffice `admin`, `farmaceutico`, `operador`; `reportes/auth.py` → `admin`, `supervisor`, `farmaceutico`, `operador`; `usuarios/auth.py` → exclusivo `admin`), inmutabilidad de rol `cliente` en `PATCH /api/v1/backoffice/usuarios/{id}` (`PA-08`), `POST /api/v1/auth/cambiar-contrasena`, y mecanismo transversal de revalidación contra MySQL (`S-05`) en todos los módulos protegidos (incluido `GET /api/v1/auth/me` y endpoints de clientes).
3. Actualizar `ADR-0015` (persistencia auditable `consentimiento_datos_en` sin bloqueo retroactivo) y `ADR-0017` (coexistencia con `debe_cambiar_password`, `PA-11` y `PA-12`), además de documentar el modo *bootstrap* no destructivo de `seed.py` (`S-08`).

### Para **LEAD** (`contratos/CONTRATO-HU-12.md`)
- **Gate Humano completo (`14/12/2026 22:37`, `CC-01 v1.2`):** **`PA-08`, `PA-09` (`P0 / Must have`), `PA-10`, `PA-11` (Opción A), `PA-12` (Opción A) y `DA-01`–`DA-06` están 100% resueltos y aprobados**, con `TECH-DESIGN.md` y ADRs enmendados. Habilitado para que **LEAD** redacte `contratos/CONTRATO-HU-12.md` y lo someta a aprobación humana antes de pasar `HU-12` a `En curso` (`AGENTS.md — Regla de estados`).

---

## 5. Checklist de Calidad BA (`PLAYBOOK-BA.md`)

- [x] Situación identificada y ejecutada con rigor de `PLAYBOOK-BA.md` y plantilla oficial de `HUs/HU-01..HU-11` (bajo autorización explícita del usuario por no estar instalada `escribir-hus`).
- [x] Ningún dato no confirmado fue asumido en silencio: `PA-08`, `PA-09` y `PA-10` quedaron actualizados como **RESUELTOS** con base en `CC-01 v1.1`, y únicamente `PA-11` y `PA-12` permanecen abiertos con pregunta exacta para el negocio.
- [x] Ningún elemento fuera de alcance de `CC-01 v1.1` se coló en `HU-12` (excluidos CRUD dinámico de roles, `auditoria_usuarios`, campos personales adicionales, borrado físico, alta administrativa de clientes, conversión de rol `cliente` ↔ `staff` y LDAP/SSO).
- [x] Toda descripción del sistema existente cuenta con evidencia exacta de archivo y línea en el repositorio.
- [x] Los conflictos reales y deltas completos (`HU-01`, `HU-08`, `HU-09`, `HU-10`, `HU-11` y `auth/me` en `S-05`) quedaron documentados explícitamente.
- [x] Todo quedó guardado en archivos del proyecto (`HUs/HU-12-gestion-usuarios-y-roles-rbac.md`, `docs/ba/VALIDACION-CC-01-HU-12.md`, `docs/hus/MAPA-JIRA.md`), sin tocar código ni realizar commits.
- [x] Aviso de sincronización (`ENTREGA BA SYNC PA:`) enviado a `agy`.
