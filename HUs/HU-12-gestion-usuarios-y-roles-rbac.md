# HU-12: Gestión administrativa de usuarios y roles (RBAC), segregación de staff y remediación de seguridad (`S-05` / `S-08`)

> **Origen:** Control de Cambio `CC-01` (`ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md`, `v1.1 — Cerrado / Aprobado`, `2026-12-14`, incluyendo cierre de `PA-08`, `PA-09` y `PA-10`), `PRD.md` (`v1.9` / sincronización `v1.1`) y `docs/pm/EVALUACION-CC-01-HU-12.md`.  
> **Priorización oficial (`PA-09` resuelto `2026-12-14`):** **`P0 / Must have`** para salida a producción real (*go-live*).  
> **Estado en flujo (`AGENTS.md — Regla de estados`):** `Completado` *(PR #26 mergeado a `main` en `859d483`; `informes/VEREDICTO-HU-12.md` `APROBADO`; Jira `KAN-34` en `Completado`; cierre documental `9752de2`). El cierre de verificación de cobertura (`AGENTS.md` §7) se sigue en `contratos/CONTRATO-CIERRE-HU-12.md`.*

## Historia de usuario
Como Administrador (`admin`) de Botica la Luz  
Quiero gestionar desde un módulo exclusivo del Backoffice las cuentas de usuarios (staff y clientes) y asignar los perfiles predefinidos del sistema —creando exclusivamente cuentas del personal interno con contraseña inicial segura y cambio obligatorio en el primer inicio de sesión, separando operativamente los roles `farmaceutico` y `operador`, aplicando baja lógica con revocación inmediata de privilegios y protegiendo el acceso administrativo ante bloqueos accidentales—  
Para gobernar de forma centralizada, segura y conforme a la LPDP los accesos del personal de la botica, eliminar la dependencia de seeds destructivos en servidor y garantizar segregación estricta de funciones en tiempo real.

## Alcance específico de la HU
- **Sección del PRD (`v1.9`):**
  - `3. Alcance` (`3.1 Lo que INCLUYE — Módulo de Gestión Administrativa de Usuarios y Roles (RBAC)` y ajuste LPDP en `Módulo de Autoregistro, Autenticación y Recuperación`; `3.2 Lo que NO INCLUYE — exclusiones CC-01`).
  - `4. Personas y Actores del Sistema` (desglose oficial de los 6 perfiles: `cliente`, `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`).
  - `5. Requerimientos Funcionales` (`RF-09`: `RF-09.1` a `RF-09.9`, y trazabilidad cruzada con `RF-01.1`/`RF-01.3` en `HU-01`, `RF-07.1` en `HU-08`, `RF-04.1`/`RF-04.2` en `HU-09`, `RF-05.1`/`RF-05.2` en `HU-10` y `RF-08.1` en `HU-11`).
  - `8. Criterios de Éxito` (Criterios operativos y de seguridad derivados de `CC-01`).
  - `9. Puntos Abiertos` (`PA-08`, `PA-09`, `PA-10`, `PA-11` y `PA-12` **todos resueltos** en `CC-01 v1.2`).
- **Requerimientos Funcionales asociados:**
  - `RF-09.1` *(Acceso exclusivo `admin` y consulta integral de staff y clientes con búsqueda y filtros, campos mínimos de negocio).*
  - `RF-09.2` *(Catálogo informativo de perfiles predefinidos sin CRUD dinámico y habilitación operativa de `farmaceutico` en `/backoffice/despacho`, `/backoffice/reclamos` y `/backoffice/reportes`, y de `operador` en `/backoffice/inventario`, `/backoffice/reclamos` y `/backoffice/reportes`, ambos sin `/salud` ni `/backoffice/usuarios` — `PA-10` resuelto).*
  - `RF-09.3` *(Alta administrativa exclusiva de staff —excluyendo `cliente`—, unicidad de email `409 Conflict` y contraseña inicial conforme a política DP-2 almacenada con `bcrypt`).*
  - `RF-09.4` *(Cuenta de staff nace `activo` con `debe_cambiar_password = true`; cambio obligatorio en pantalla aislada `/cambiar-contrasena` en el 1.er login, bloqueando con `403` endpoints operativos hasta completar el cambio).*
  - `RF-09.5` *(Mantenimiento de usuarios: edición de perfil/rol exclusivamente entre los 5 perfiles de staff —con rol `cliente` inmutable por `PA-08` resuelto— y respetando anti-lockout, suspensión/reactivación por baja lógica sin borrado físico, reenvío de activación para `pendiente_activacion` y disparo de recuperación de contraseña para `activo`).*
  - `RF-09.6` *(Protección anti-lockout: prohibir auto-suspensión y auto-degradación del `admin` en sesión y garantizar siempre `≥ 1` `admin` activo).*
  - `RF-09.7` *(Revocación inmediata de privilegios contra MySQL —remediación `S-05`— revalidando estado `activo`, rol vigente y `token_version` en cada petición protegida).*
  - `RF-09.8` *(Auditoría ligera: logs JSON estructurados con `correlation_id` sin credenciales/hashes/tokens + columnas `creado_por` y `actualizado_en` en `usuarios`).*
  - `RF-09.9` *(Seed inicial en modo bootstrap no destructivo —remediación `S-08`— insertando solo si no existe, sin sobrescribir rol, estado ni contraseña).*
  - *Trazabilidad cruzada (`CC-01` / `DUDA-10`):* `RF-01.1` y `RF-01.3` *(consentimiento informado LPDP obligatorio en `/registro` de `HU-01`, persistido en `usuarios.consentimiento_datos_en` sin bloquear cuentas históricas; ver deltas exactos en `docs/ba/VALIDACION-CC-01-HU-12.md`).*
- **Criterios de éxito y RNF asociados:**
  - `RNF-02` *(Seguridad, cifrado TLS/InnoDB TDE, minimización LPDP `ADR-0015`, consentimiento auditable `consentimiento_datos_en`, política de contraseñas `DP-2` + `bcrypt`, validación estricta `Pydantic`/`Zod`, revocación inmediata `S-05`, seed no destructivo `S-08`, logs JSON con `correlation_id` sin fuga de secretos y cobertura backend `≥ 85%` según `AGENTS.md §7`).*
  - Criterios operativos y de seguridad (§8 PRD `v1.9`): 100% de cuentas de staff administrables desde `/backoffice/usuarios` sin sobrescritura del seed (`S-08`), 0 minutos de ventana de acceso residual tras suspensión/cambio de rol (`S-05`), 100% de nuevos clientes con consentimiento LPDP persistido y cobertura backend `≥ 85%`.
- **Cobertura:** Módulo administrativo `/backoffice/usuarios` (solo `admin`), panel informativo de perfiles predefinidos, listado/búsqueda/filtros de staff y clientes, formulario de alta exclusiva de staff, flujo aislado `/cambiar-contrasena` en primer login, edición de rol y baja lógica (suspender/reactivar), acciones de soporte de credenciales (reenvío de activación y disparo de recuperación), protección anti-lockout, revalidación inmediata `S-05` contra MySQL, actualización RBAC para `farmaceutico` y `operador`, seed *bootstrap* no destructivo `S-08`, columnas técnicas/LPDP en `usuarios` y consentimiento informado LPDP en `/registro` (`HU-01`).

## Criterios de aceptación funcionales

1. **Acceso exclusivo para el perfil `admin` (RBAC estricto — `RF-09.1`):**
   - En el frontend (`BackofficeLayout`), el ítem de navegación **"Usuarios y Perfiles"** (`/backoffice/usuarios`) se muestra **únicamente** cuando el usuario autenticado posee `rol === "admin"`.
   - Cualquier intento de acceso directo por URL a `/backoffice/usuarios` (o sus subrutas) por un usuario `guest`, `cliente`, `motorizado`, `supervisor`, `farmaceutico` u `operador` presenta la vista `403 Acceso restringido` sin exponer datos ni controles administrativos.
   - En el backend, todos los endpoints administrativos (`/api/v1/backoffice/usuarios*` y `/api/v1/backoffice/perfiles`) aplican verificación estricta `require_admin`: devuelven `401 Unauthorized` si falta el token o es inválido/expirado y `403 Forbidden` para cualquier rol distinto de `admin`.

2. **Catálogo oficial de perfiles predefinidos y matriz de accesos operativa (`RF-09.2`, `DUDA-01 = A`, `DUDA-02`, `PA-10` resuelto `v1.1`):**
   - El módulo presenta una vista/panel informativo de los **6 perfiles predefinidos del sistema** y sus módulos habilitados (`GET /api/v1/backoffice/perfiles`), sin botones ni endpoints para crear, editar o eliminar perfiles/permisos dinámicamente en esta versión:
     - **`admin`** (Staff): acceso integral al Backoffice y **acceso exclusivo** a `/backoffice/usuarios`, más Despacho (`/backoffice/despacho`), Inventario (`/backoffice/inventario`), Reclamos (`/backoffice/reclamos`), Reportes (`/backoffice/reportes`) y Estado del sistema (`/salud`).
     - **`supervisor`** (Staff): Reportería (`/backoffice/reportes`) y Estado del sistema (`/salud`).
     - **`farmaceutico`** (Staff — nuevo rol separado, `PA-10` resuelto): **Despacho de medicinas, Reclamos y Reportes** — Buzón de despacho (`/backoffice/despacho`, auditoría farmacéutica y ciclo de despacho), Panel de reclamos (`/backoffice/reclamos`) y Reportería (`/backoffice/reportes`). **Sin acceso** a `/backoffice/inventario`, `/backoffice/usuarios` ni `/salud`. *(Impacta `despacho/auth.py`, `reclamos/auth.py`, `reportes/auth.py` y `BackofficeLayout`.)*
     - **`operador`** (Staff — nuevo rol separado, `PA-10` resuelto): **Inventario/stocks, Reclamos y Reportes** — Módulo de contingencia de inventario (`/backoffice/inventario`, alta/edición de productos, etiqueta manual `"Precios bajos"` de `PA-02` y validación/ajuste manual de stock), Panel de reclamos (`/backoffice/reclamos`) y Reportería (`/backoffice/reportes`). **Sin acceso** a `/backoffice/despacho`, `/backoffice/usuarios` ni `/salud`. *(Impacta `inventario/auth.py`, `reclamos/auth.py`, `reportes/auth.py` y `BackofficeLayout`.)*
     - **`motorizado`** (Staff): Hoja de ruta de entregas (`/despacho`) e inspección física en campo de reclamos (`HU-08`, `HU-09`).
     - **`cliente`** (Externo): Storefront, carrito, OCR, pagos y mis reclamos (`/reclamos`, `/reclamos/nuevo`); visible en el listado administrativo con **rol inmutable (`PA-08`)**, nunca creable desde el Backoffice.

3. **Listado integral (Staff y Clientes) con búsqueda, filtros y minimización LPDP (`RF-09.1`, `DUDA-05 = A`, `DUDA-07`):**
   - `GET /api/v1/backoffice/usuarios` y la tabla de `/backoffice/usuarios` incluyen **tanto usuarios de staff como cuentas `cliente` registradas**.
   - Se muestran únicamente los campos de negocio vigentes (por minimización LPDP `ADR-0015`): **correo electrónico (`email`), perfil/rol (`rol`), estado (`pendiente_activacion`, `activo`, `suspendido`) y fecha de creación (`creado_en`)**, sin agregar datos personales adicionales (`nombre_completo`, `telefono`, `documento`).
   - Permite buscar por **correo electrónico** y filtrar por **perfil/rol** (los 6 perfiles) y **estado** (`pendiente_activacion`, `activo`, `suspendido`), con paginación.

4. **Alta administrativa exclusiva de personal interno (Staff) (`RF-09.3`, `DUDA-02`, `DUDA-03 = B`):**
   - El formulario de creación permite registrar exclusivamente perfiles de staff: `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`.
   - El rol `cliente` queda excluido del selector en frontend y es rechazado explícitamente en backend (`422`/`400`) si se envía en el payload de `POST /api/v1/backoffice/usuarios`.
   - Exige correo electrónico válido y único (si ya existe en `usuarios`, devuelve `409 Conflict` sin duplicar ni sobrescribir la cuenta) y una contraseña inicial conforme a política **DP-2** (mínimo 8 caracteres, al menos 1 mayúscula, 1 minúscula y 1 dígito), validada con `Zod` en frontend y `Pydantic` en backend.
   - La contraseña inicial se almacena exclusivamente mediante hash `bcrypt` (nunca en texto plano ni en logs).
   - La cuenta creada nace con `estado = "activo"`, `debe_cambiar_password = true`, `token_version = 1` y `creado_por = id del admin autenticado`. El alta administrativa no encola correos en `email.auth` (preservando la cuota SMTP diaria de `ADR-0018`).

5. **Cambio obligatorio de contraseña en el primer inicio de sesión del staff (`RF-09.4`, `DUDA-03 = B`):**
   - Cuando un usuario de staff con `debe_cambiar_password = true` inicia sesión en `/login` con su contraseña inicial, el sistema lo dirige obligatoriamente a la pantalla aislada `/cambiar-contrasena` (`AuthIsolatedLayout`, sin enlaces de navegación al Backoffice ni a la tienda).
   - Mientras `debe_cambiar_password` permanezca en `true`, el backend bloquea con `403 Forbidden` toda petición a los endpoints operativos del Backoffice y demás endpoints protegidos (permitiendo únicamente completar el cambio en `POST /api/v1/auth/cambiar-contrasena` y cerrar sesión).
   - La nueva contraseña debe cumplir la política **DP-2** y ser **distinta** de la contraseña inicial asignada por el `admin`.
   - Al completarse el cambio exitosamente (`DA-02 A` aprobado `2026-12-14`): se actualiza `password_hash` (`bcrypt`), `debe_cambiar_password` pasa a `false`, `token_version` se incrementa en `1` (invalidando tokens emitidos previamente), se actualiza `actualizado_en`, se emite un nuevo JWT vigente (`LoginResponse`) y el usuario es redirigido directamente al módulo principal de su rol.
   - *Regla cerrada (`PA-11 A` aprobado `2026-12-14`):* si una cuenta de staff con `debe_cambiar_password = true` restablece su contraseña mediante `/restablecer` (`HU-02`) antes de su primer inicio de sesión, el sistema limpia automáticamente `debe_cambiar_password = false` e incrementa `token_version += 1`.

6. **Mantenimiento de usuarios existentes: edición de rol (solo staff), baja lógica y soporte de credenciales (`RF-09.5`, `DUDA-04`, `PA-08` resuelto `v1.1`):**
   - **Edición de perfil/rol exclusivamente entre perfiles de staff (`PATCH /api/v1/backoffice/usuarios/{id}`, `PA-08` resuelto):** permite reasignar el rol **únicamente entre los 5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`), respetando la protección anti-lockout (CA-7), actualizando `actualizado_en` e incrementando `token_version`. **El rol `cliente` es inmutable:** está prohibido promover una cuenta `cliente` a un rol de staff o degradar una cuenta de staff a `cliente` (el selector de edición no ofrece `cliente` y se deshabilita el cambio de rol sobre filas `cliente` en UI; el backend rechaza cualquier intento con `422`/`400` o `409`). Sobre cuentas `cliente`, las acciones administrativas permitidas son únicamente consulta, suspensión/reactivación y soporte de credenciales.
   - **Suspensión y reactivación (baja lógica):** permite cambiar el estado entre `activo` y `suspendido` sin eliminar físicamente registros de la tabla `usuarios`, preservando la integridad referencial e histórica de pedidos, despachos, recetas y reclamos. Al suspender, se incrementa `token_version` y se actualiza `actualizado_en`.
   - **Soporte de credenciales:**
     - **Reenviar enlace de activación** (`POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion`): disponible para cuentas en estado `pendiente_activacion` (p. ej. clientes aún no activados); invalida tokens previos no usados y encola un nuevo evento en `email.auth`.
     - **Disparar restablecimiento de contraseña** (`POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena`): disponible para cuentas en estado `activo`; invalida tokens previos de recuperación no usados y encola un enlace de recuperación de un solo uso en `email.auth`.
     - *Regla cerrada (`PA-12 A` aprobado `2026-12-14`):* las acciones administrativas de soporte de credenciales heredan el cooldown de 15 min y tope de 3 envíos/24h de `ADR-0017` devolviendo `429 Too Many Requests` explícito al `admin`, y ante estados incompatibles (p. ej. `suspendido`) se deshabilitan en UI y el backend responde `409 Conflict`.

7. **Protección administrativa anti-lockout (`RF-09.6`, `DUDA-07`):**
   - El sistema bloquea que un `admin` pueda suspenderse a sí mismo (`usuario_objetivo.id == admin_actual.id`) o cambiar su propio rol `admin` a otro perfil desde su sesión activa.
   - El sistema impide suspender o degradar de rol al **último usuario `admin` en estado `activo`** de la plataforma, garantizando siempre `≥ 1` `admin` activo en MySQL.
   - En ambos casos, el backend rechaza la solicitud con un error claro de regla de negocio (`409 Conflict` / `400 Bad Request` a fijar en contrato) y la interfaz deshabilita o advierte la restricción antes del envío.

8. **Revocación inmediata de privilegios y sesiones contra MySQL — Remediación `S-05` (`RF-09.7`, `DUDA-06 = A`):**
   - Todas las dependencias de autenticación y autorización RBAC (tanto del Backoffice como de endpoints autenticados de clientes y `GET /api/v1/auth/me`) validan en cada petición protegida contra MySQL que:
     1. El usuario exista y su `estado === "activo"`.
     2. Su `rol` vigente en BD coincida con los roles autorizados para el endpoint (no confiar solo en el claim `rol` del JWT).
     3. El `token_version` del JWT coincida con el `usuarios.token_version` vigente en BD.
     4. Si `debe_cambiar_password === true`, solo se permita el endpoint de cambio obligatorio de contraseña (bloqueando con `403` el resto de endpoints operativos).
   - Como resultado, suspender una cuenta, cambiar su rol o completar el cambio de contraseña surte efecto **inmediato (0 minutos de ventana residual)**, sin esperar la expiración del JWT (60 min por defecto).

9. **Persistencia técnica/LPDP, auditoría ligera y seed *bootstrap* no destructivo — Remediación `S-08` (`RF-09.8`, `RF-09.9`, `DUDA-08 = A`, `DUDA-09 = A`):**
   - La tabla `usuarios` incorpora exclusivamente las columnas técnicas y LPDP acordadas: `consentimiento_datos_en` (`DATETIME NULL`), `debe_cambiar_password` (`BOOLEAN NOT NULL DEFAULT FALSE`), `token_version` (`INT NOT NULL DEFAULT 1`), `creado_por` (`BIGINT NULL`, FK a `usuarios.id`) y `actualizado_en` (`DATETIME NULL`).
   - Cada operación administrativa (alta, edición de rol, suspensión, reactivación, reenvío de activación, disparo de recuperación y cambio obligatorio de contraseña) emite un log estructurado en JSON con `correlation_id`, actor (`admin_id`), objetivo (`usuario_id`) y acción ejecutada, **prohibiendo terminantemente** registrar contraseñas, hashes o tokens.
   - El mecanismo de inicialización (`backend/src/modules/despacho/seed.py`) opera en modo **bootstrap no destructivo**: inserta la cuenta semilla únicamente si no existe previamente en BD, **sin sobrescribir** `rol`, `estado` ni `password_hash` de cuentas existentes gestionadas desde el Backoffice.

10. **Consentimiento informado LPDP obligatorio en autoregistro de clientes — Trazabilidad `HU-01` (`RF-01.1`, `RF-01.3`, `DUDA-10`):**
    - Como parte del paquete de `CC-01`, `/registro` (`HU-01`) exige una casilla de verificación obligatoria (sin pre-marcar) con texto estándar de Botica la Luz informando que la botica podrá usar y gestionar la información del cliente conforme a LPDP.
    - `POST /api/v1/auth/registro` exige `acepta_tratamiento_datos: true` (devolviendo `422` si falta o es `false`, preservando la respuesta genérica anti-enumeración una vez validado el formulario) y persiste la fecha/hora UTC en `usuarios.consentimiento_datos_en`.
    - Las cuentas de clientes registradas con anterioridad (`consentimiento_datos_en = NULL`) **no sufren bloqueo retroactivo**. `HU-02` permanece sin cambios funcionales. *(Detalle del delta en `docs/ba/VALIDACION-CC-01-HU-12.md`.)*

## Escenarios Gherkin

### Escenario 1 — Camino feliz: Alta de personal `farmaceutico` por `admin` y cambio obligatorio de contraseña en 1.er inicio de sesión
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Administrador crea un usuario farmacéutico y este completa su cambio obligatorio de contraseña en el primer login
    Given que el administrador "admin@boticalaluz.pe" ha iniciado sesión con rol "admin"
    And se encuentra en el módulo "Usuarios y Perfiles" en "/backoffice/usuarios"
    When abre el formulario de creación de usuario de staff
    And ingresa el correo "qf.despacho@boticalaluz.pe", selecciona el perfil "farmaceutico" e ingresa una contraseña inicial válida según política DP-2 "Temporal2026!"
    And confirma la creación del usuario
    Then el sistema crea la cuenta en estado "activo" con "debe_cambiar_password = true", "token_version = 1" y "creado_por" igual al ID del administrador
    And almacena la contraseña inicial exclusivamente con hash bcrypt sin escribirla en logs
    And registra la operación en el log JSON estructurado con "correlation_id"
    When "qf.despacho@boticalaluz.pe" inicia sesión en "/login" con la contraseña inicial "Temporal2026!"
    Then el sistema lo redirige obligatoriamente a la pantalla aislada "/cambiar-contrasena" sin enlaces de navegación al Backoffice ni a la tienda
    When el usuario define y confirma una nueva contraseña válida y distinta "FarmaciaSegura2026!"
    Then el sistema actualiza el hash de la contraseña, cambia "debe_cambiar_password" a "false" e incrementa "token_version"
    And habilita el acceso del usuario a sus módulos operativos autorizados ("/backoffice/despacho", "/backoffice/reclamos" y "/backoffice/reportes"), bloqueando "/backoffice/inventario", "/backoffice/usuarios" y "/salud"
```

### Escenario 2 — Camino feliz: Listado integral (staff y clientes), filtros y consulta de perfiles predefinidos
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Administrador consulta el listado unificado de staff y clientes, filtra cuentas y revisa los perfiles predefinidos
    Given que existen cuentas registradas de staff ("admin", "supervisor", "farmaceutico", "operador", "motorizado") y cuentas externas con rol "cliente"
    And el administrador ha iniciado sesión con rol "admin"
    When ingresa a "/backoffice/usuarios"
    Then visualiza en la tabla tanto usuarios del staff como cuentas "cliente" con únicamente los campos de negocio: correo electrónico, perfil/rol, estado y fecha de creación
    And visualiza el panel informativo de los 6 perfiles predefinidos del sistema y sus módulos habilitados sin opciones de crear o eliminar perfiles dinámicos
    When filtra el listado por perfil "cliente" y estado "pendiente_activacion"
    Then la tabla muestra únicamente las cuentas cliente pendientes de activación
    When busca por correo electrónico "operador.stock@boticalaluz.pe"
    Then el listado muestra la cuenta coincidente con su rol y estado vigente
```

### Escenario 3 — Camino feliz: Suspensión por baja lógica con revocación inmediata (`S-05`) y posterior reactivación
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Administrador suspende una cuenta con sesión activa, bloqueando su acceso de inmediato sin borrar historial, y luego la reactiva
    Given que el usuario "operador.stock@boticalaluz.pe" con rol "operador" mantiene un JWT vigente y ha realizado movimientos previos de inventario
    And el administrador ha iniciado sesión con rol "admin" en "/backoffice/usuarios"
    When el administrador suspende la cuenta de "operador.stock@boticalaluz.pe"
    Then el sistema cambia el estado de la cuenta a "suspendido" mediante baja lógica, actualiza "actualizado_en" e incrementa "token_version"
    And conserva intactos el registro del usuario y su historial operativo en la base de datos
    And emite un log JSON estructurado con "correlation_id"
    When "operador.stock@boticalaluz.pe" intenta realizar una nueva petición protegida a "/api/v1/backoffice/inventario" usando su JWT previamente emitido
    Then el sistema revalida estado y "token_version" en MySQL y rechaza de inmediato la petición sin esperar la expiración del JWT
    When el administrador reactiva la cuenta de "operador.stock@boticalaluz.pe"
    Then el estado vuelve a "activo" permitiendo que el usuario vuelva a iniciar sesión normalmente
```

### Escenario 4 — Camino feliz: Reasignación de rol de staff con efecto inmediato (`S-05`) y acciones de soporte de credenciales
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Administrador reasigna el perfil de un usuario de staff y ejecuta acciones de soporte de credenciales
    Given que "staff.botica@boticalaluz.pe" tiene rol "operador" y una sesión activa
    And existe una cuenta cliente "pendiente@ejemplo.com" en estado "pendiente_activacion"
    And existe una cuenta "activa@ejemplo.com" en estado "activo"
    When el administrador cambia el rol de "staff.botica@boticalaluz.pe" a "farmaceutico"
    Then el sistema actualiza "rol" a "farmaceutico", actualiza "actualizado_en" e incrementa "token_version"
    And cualquier petición subsecuente con el JWT anterior hacia "/api/v1/backoffice/inventario" es rechazada inmediatamente
    When el administrador ejecuta "Reenviar enlace de activación" sobre "pendiente@ejemplo.com"
    Then el sistema genera un nuevo token de activación, invalida los previos no usados y encola el envío en "email.auth"
    When el administrador ejecuta "Enviar recuperación de contraseña" sobre "activa@ejemplo.com"
    Then el sistema genera un nuevo token de recuperación, invalida los previos no usados y encola el envío en "email.auth"
```

### Escenario 5 — Camino feliz: Seed inicial en modo bootstrap no destructivo (`S-08`)
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Reinicio del servidor con variables de seed no sobrescribe cambios realizados desde el Backoffice
    Given que existe la cuenta "admin@boticalaluz.pe" cuya contraseña fue actualizada después del arranque inicial
    And las variables de entorno "SEED_RBAC_USERS=true" y "SEED_ADMIN_EMAIL=admin@boticalaluz.pe" están configuradas
    When el servidor backend se reinicia y ejecuta el proceso de seed bootstrap
    Then el sistema detecta que "admin@boticalaluz.pe" ya existe en la tabla "usuarios"
    And no sobrescribe su rol, estado ni "password_hash"
    And solo inserta cuentas semilla cuyo correo aún no exista en la base de datos
```

### Escenario 6 — Caso borde: Control RBAC estricto para usuarios no autenticados y roles distintos de `admin`
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario Outline: Usuario sin rol admin intenta acceder al módulo de Usuarios y Perfiles
    Given que el usuario ha iniciado sesión con rol "<rol>"
    When visualiza el menú lateral del Backoffice
    Then no se renderiza el ítem de navegación "Usuarios y Perfiles"
    When intenta navegar directamente a "/backoffice/usuarios"
    Then la aplicación muestra la pantalla "403 Acceso restringido" sin exponer listado ni formularios de usuarios
    When intenta invocar "GET /api/v1/backoffice/usuarios" con su token de sesión
    Then el backend responde con código HTTP 403 Forbidden

    Examples:
      | rol          |
      | supervisor   |
      | farmaceutico |
      | operador     |
      | motorizado   |
      | cliente      |

  Scenario: Petición sin token o con token inválido al endpoint administrativo
    Given que el solicitante no posee un JWT válido
    When invoca "GET /api/v1/backoffice/usuarios"
    Then el backend responde con código HTTP 401 Unauthorized
```

### Escenario 7 — Caso borde: Exclusión e inmutabilidad del rol `cliente` (`PA-08`) y rechazo por correo duplicado
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Intento de crear un usuario con rol cliente desde el Backoffice es rechazado
    Given que el administrador ha iniciado sesión con rol "admin"
    When abre el formulario de creación de usuario en "/backoffice/usuarios"
    Then el selector de perfiles muestra únicamente "admin", "supervisor", "farmaceutico", "operador" y "motorizado"
    When se envía una petición directa "POST /api/v1/backoffice/usuarios" con rol "cliente"
    Then el backend rechaza la solicitud con código HTTP 422 o 400 sin crear ninguna cuenta

  Scenario: Intento de promover una cuenta cliente a staff o degradar staff a cliente es rechazado (PA-08)
    Given que existe una cuenta "cliente.final@ejemplo.com" con rol "cliente" y una cuenta "operador.stock@boticalaluz.pe" con rol "operador"
    And el administrador ha iniciado sesión con rol "admin" en "/backoffice/usuarios"
    When intenta editar la cuenta "cliente.final@ejemplo.com" para cambiar su rol a "operador"
    Then la interfaz no permite modificar el rol de cuentas "cliente" (solo consulta, suspensión/reactivación y soporte de credenciales)
    And una petición directa "PATCH /api/v1/backoffice/usuarios/{id_cliente}" con rol "operador" es rechazada por el backend preservando el rol "cliente"
    When se envía una petición directa "PATCH /api/v1/backoffice/usuarios/{id_operador}" intentando cambiar su rol a "cliente"
    Then el backend rechaza la solicitud preservando el rol "operador" sin degradarlo a "cliente"

  Scenario: Intento de crear un usuario de staff con un correo ya registrado
    Given que ya existe un usuario registrado con el correo "existente@boticalaluz.pe"
    When el administrador intenta crear un nuevo usuario de staff con "existente@boticalaluz.pe" y rol "operador"
    Then el backend rechaza la solicitud con código HTTP 409 Conflict
    And muestra un mensaje claro indicando que el correo electrónico ya se encuentra registrado sin alterar la cuenta existente
```

### Escenario 8 — Caso borde: Protección anti-lockout del administrador
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Administrador intenta suspenderse o quitarse el rol admin a sí mismo
    Given que "admin@boticalaluz.pe" ha iniciado sesión con rol "admin"
    When intenta suspender su propia cuenta o cambiar su propio rol a "supervisor"
    Then el sistema bloquea la operación con un mensaje de protección anti-lockout
    And mantiene la cuenta en estado "activo" y con rol "admin"

  Scenario: Intento de suspender o degradar al último administrador activo del sistema
    Given que existe únicamente un usuario con rol "admin" en estado "activo" en toda la plataforma
    When se solicita suspender dicha cuenta o cambiar su rol a otro perfil
    Then el sistema rechaza la operación para garantizar siempre al menos un administrador activo
    And no modifica el estado ni el rol del último administrador
```

### Escenario 9 — Caso borde: Bloqueo de endpoints operativos mientras `debe_cambiar_password = true` y validación DP-2
```gherkin
Feature: Gestión administrativa de usuarios y roles (RBAC)
  Scenario: Usuario de staff recién creado intenta operar sin cambiar su contraseña inicial o ingresa una clave inválida
    Given que "operador.nuevo@boticalaluz.pe" fue creado por un administrador con contraseña inicial "Inicial2026!" y "debe_cambiar_password = true"
    And ha iniciado sesión obteniendo su token temporal de primer ingreso
    When intenta invocar "GET /api/v1/backoffice/inventario" antes de cambiar su contraseña
    Then el backend responde con código HTTP 403 Forbidden exigiendo completar el cambio obligatorio de contraseña
    When en "/cambiar-contrasena" intenta guardar la misma contraseña "Inicial2026!" o una contraseña débil "abc123"
    Then el sistema rechaza la solicitud indicando que debe cumplir la política DP-2 y ser distinta a la contraseña inicial
    And mantiene "debe_cambiar_password = true" sin habilitar el acceso al Backoffice
```

### Escenario 10 — Caso borde: Consentimiento informado LPDP obligatorio en `/registro` (`HU-01` / `RF-01.3`) y cuentas históricas
```gherkin
Feature: Consentimiento informado LPDP en autoregistro de clientes
  Scenario: Cliente intenta registrarse sin aceptar el uso de información personal
    Given que un visitante no autenticado se encuentra en "/registro"
    And la casilla de autorización de uso de información personal de Botica la Luz aparece desmarcada por defecto
    When ingresa el correo "nuevo.cliente@ejemplo.com" y pulsa "Registrarme" sin marcar la casilla
    Then el frontend bloquea el envío y muestra un mensaje de validación exigiendo aceptar el uso de información personal
    When se envía "POST /api/v1/auth/registro" con "acepta_tratamiento_datos: false" o sin el campo
    Then el backend responde con código HTTP 422 sin crear la cuenta ni despachar correos

  Scenario: Registro válido persiste fecha UTC de consentimiento sin bloquear cuentas históricas
    Given que existe una cuenta histórica "historico@ejemplo.com" con "consentimiento_datos_en = NULL" y estado "activo"
    When un nuevo cliente "consentido@ejemplo.com" marca la casilla de consentimiento LPDP y envía "/registro"
    Then el backend responde con el mensaje genérico anti-enumeración y persiste "consentimiento_datos_en" en formato UTC
    When "historico@ejemplo.com" inicia sesión normalmente en "/login"
    Then el sistema permite su acceso sin exigir bloqueo retroactivo por consentimiento faltante
```

## Supuestos
- **Alineación con `DUDA-01` a `DUDA-10` y `PA-08` a `PA-10` cerrados en `CC-01 v1.1`:** Todas las decisiones de negocio cerradas en `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.1`, aprobado el `2026-12-14`) se consideran línea base vinculante y no se reabren salvo instrucción explícita del Product Owner.
- **Reutilización de infraestructura de autenticación existente:** El módulo reutiliza la entidad `Usuario`, la tabla `tokens`, el hash `bcrypt`, la política de contraseñas **DP-2** (`backend/src/modules/auth/security.py`) y la cola RabbitMQ `email.auth` (`backend/src/modules/auth/service.py`) definidos en `HU-01`, `HU-02` y `ADR-0017`.
- **Alcance transversal de `S-05`:** Al remediarse `S-05` mediante revalidación contra MySQL (`estado`, `rol` y `token_version`), dicha revalidación protege de forma uniforme los endpoints del Backoffice (`usuarios`, `despacho`, `inventario`, `reclamos`, `reportes`) y los endpoints autenticados de clientes (`auth/me`, `pagos`, `reclamos`, carrito/OCR).

## Puntos Abiertos

### Resueltos por el Product Owner (`2026-12-14` — `CC-01 v1.1`)
- **PA-08 — Mutabilidad de rol en cuentas `cliente` al editar desde Backoffice:** **RESUELTO (`2026-12-14`).** El cambio de rol al editar aplica **únicamente entre los 5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`). El rol **`cliente` es inmutable**: no se puede promover una cuenta `cliente` a staff ni degradar una cuenta de staff a `cliente` (sobre cuentas `cliente` solo aplican consulta, suspensión/reactivación y soporte de credenciales).
- **PA-09 — Priorización formal (Tier y clasificación MoSCoW) de `HU-12`:** **RESUELTO (`2026-12-14`).** `HU-12` queda priorizada oficialmente como **`P0 / Must have`** para salida a producción real (*go-live*).
- **PA-10 — Matriz operativa de `farmaceutico` y `operador` (Reclamos, Reportes, `/salud` y `PA-02`):** **RESUELTO (`2026-12-14`).** Tanto **`farmaceutico`** como **`operador`** tienen acceso a **Reportes (`/backoffice/reportes`)** y **Reclamos (`/backoffice/reclamos`)**, además de su módulo principal (`farmaceutico` en `/backoffice/despacho`; `operador` en `/backoffice/inventario`, incluida la etiqueta manual `"Precios bajos"` de `PA-02`). Ambos quedan **sin acceso** a `/salud` ni `/backoffice/usuarios` (ni al módulo principal del otro rol).

### Resueltos en Gate Humano ARCH (`2026-12-14 22:37` — `CC-01 v1.2`)
- **PA-11 — Interacción entre recuperación de contraseña (`HU-02`) y `debe_cambiar_password = true`:** **RESUELTO (`2026-12-14`, Opción A).** Si un usuario de staff con `debe_cambiar_password = true` restablece su contraseña vía `/restablecer`, el sistema limpia automáticamente `debe_cambiar_password = false`, incrementa `token_version += 1` y actualiza `actualizado_en` (rechazando siempre cuentas `suspendido`, `H-02`).
- **PA-12 — Límites de frecuencia (`ADR-0017`) y reglas de estado en acciones administrativas de soporte de credenciales:** **RESUELTO (`2026-12-14`, Opción A).** `reenviar-activacion` y `recuperar-contrasena` aplican el mismo cooldown de 15 min y tope de 3 envíos/24h devolviendo `429 Too Many Requests` explícito al `admin`, y ante estados incompatibles (`activo`/`suspendido` en activación o `pendiente_activacion`/`suspendido` en recuperación) se deshabilitan en UI y el backend devuelve `409 Conflict`.

### Vigentes
*Ninguno — 0 puntos abiertos (`DUDA-01`–`DUDA-10`, `PA-08`–`PA-12` y `DA-01`–`DA-06` cerrados en Gate Humano).*

## Exclusiones ("No incluye")
- **Alta administrativa de clientes desde el Backoffice y conversión de rol `cliente` ↔ `staff` (`PA-08` resuelto):** El módulo crea exclusivamente usuarios del staff de la botica (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`) y el rol `cliente` es inmutable; los clientes mantienen su autoregistro (`/registro`, `HU-01`) y recuperación autónoma (`/recuperar`, `HU-02`).
- **CRUD dinámico de roles y matriz configurable de permisos en BD (`DUDA-01 = A`):** Esta versión opera únicamente con los 6 perfiles predefinidos del sistema; la administración dinámica de roles/permisos queda diferida a versiones futuras.
- **Tabla o pantalla UI dedicada de historial de auditoría (`auditoria_usuarios`) (`DUDA-08 = A`):** En esta versión la trazabilidad se cubre mediante logs JSON estructurados con `correlation_id` y metadatos `creado_por` / `actualizado_en` en `usuarios`.
- **Campos personales adicionales en la entidad `usuarios` (`DUDA-05 = A`):** No se agregan `nombre_completo`, `telefono`, `documento` ni notas en esta versión por principio de minimización LPDP (`ADR-0015`).
- **Eliminación física (`DELETE`) de cuentas de usuario (`DUDA-04`):** Toda desactivación opera mediante baja lógica (`estado = "suspendido"`).
- **Integración con directorios corporativos externos (`LDAP` / `Active Directory` / `SSO SAML-OIDC`):** Fuera de alcance en esta iteración.
- **Cambios funcionales en `HU-02` (Recuperación de contraseña) o en reglas de pedidos/reclamos/pagos:** Sin modificaciones más allá de la armonización técnica que resulte de `PA-11` y `S-05`.
