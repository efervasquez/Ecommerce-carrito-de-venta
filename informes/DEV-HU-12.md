# Informe de Entrega DEV — HU-12

**Contrato:** `contratos/CONTRATO-HU-12.md` (`v1.0`, Aprobado)  
**Tipo de tarea:** Feature  
**Rama:** `feat/hu-12-usuarios-rbac`  
**Fecha:** 2026-12-14  

---

## 1. Resumen de implementación

### Backend (FastAPI + SQLAlchemy Async + Alembic)

1. **Migración Alembic `0008` (`backend/alembic/versions/0008_extend_usuarios_rbac_lpdp.py`) y modelo ORM (`backend/src/modules/auth/models.py`):**
   - Extiende `usuarios` con las 5 columnas contractuales: `consentimiento_datos_en` (`DATETIME NULL`), `debe_cambiar_password` (`BOOLEAN NOT NULL DEFAULT 0`), `token_version` (`INT NOT NULL DEFAULT 1`), `creado_por` (`BIGINT NULL`, FK `fk_usuarios_creado_por` → `usuarios.id` `ON DELETE SET NULL`), `actualizado_en` (`DATETIME NULL`) y el índice `ix_usuarios_rol_estado (rol, estado)`.
   - Downgrade limpio `0008 → 0007` verificado contra MySQL local.

2. **Revalidación inmediata `S-05` centralizada (`backend/src/core/rbac.py` — `DA-03 A1`, `H-07`):**
   - Implementa `resolve_principal`, `require_authenticated` y `require_roles` reutilizando la misma `AsyncSession` vía `Depends(get_db_session)` y consulta por PK (`session.get(Usuario, usuario_id)`).
   - Valida firma/expiración del JWT, presencia y vigencia del claim `tv == usuarios.token_version`, `estado == "activo"`, bloqueo `403` si `debe_cambiar_password == true` (excepto `GET /api/v1/auth/me` y `POST /api/v1/auth/cambiar-contrasena`) y rol vigente directamente desde MySQL.
   - Integrado en los **7 puntos protegidos**:
     1. `backend/src/modules/auth/router.py` (`/auth/me`, `/auth/cambiar-contrasena`)
     2. `backend/src/modules/usuarios/auth.py` (`/backoffice/usuarios*`, `/backoffice/perfiles`)
     3. `backend/src/modules/despacho/{auth,router}.py` (`/despacho/*`)
     4. `backend/src/modules/inventario/{auth,router}.py` (`/backoffice/productos*`)
     5. `backend/src/modules/reclamos/{auth,router}.py` (`/reclamos/*`)
     6. `backend/src/modules/reportes/auth.py` (`/backoffice/reportes/*`)
     7. `backend/src/modules/pagos/auth.py` (`/pagos/*`, `/pedidos/*`, `/zonas`, `/direcciones`, `/ocr/*`) y `backend/src/modules/carrito/router.py` (`/carrito*`, `/checkout` cuando trae `Authorization: Bearer`).

3. **Nuevo módulo administrativo `backend/src/modules/usuarios/` (registrado en `backend/src/main.py`):**
   - `GET /api/v1/backoffice/perfiles`: catálogo de solo lectura de los 6 perfiles predefinidos en orden fijo (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`), sin endpoints de mutación (`405`).
   - `GET /api/v1/backoffice/usuarios` y `GET /api/v1/backoffice/usuarios/{id}`: listado paginado (`limit <= 100`, orden `creado_en DESC, id DESC`), filtros `q`, `rol`, `estado`, minimización LPDP (`UsuarioAdminItem` sin `password_hash`, `token_version` ni PII adicional).
   - `POST /api/v1/backoffice/usuarios`: alta exclusiva de 5 perfiles de staff con política DP-2, `bcrypt`, `estado="activo"`, `debe_cambiar_password=true`, `creado_por`, `409` ante duplicado case-insensitive, sin publicación a RabbitMQ.
   - `PATCH /api/v1/backoffice/usuarios/{id}`: edición de rol solo entre perfiles de staff (`PA-08`: `409` al mutar rol de `cliente`, `422` al asignar `cliente` o inválido), baja lógica `activo`/`suspendido` (sin `DELETE` → `405`), revocación inmediata `token_version += 1` y protección anti-lockout propia y concurrente con `SELECT ... FOR UPDATE` (`H-03`).
   - `POST /api/v1/backoffice/usuarios/{id}/reenviar-activacion` y `POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena` (`PA-12 A`): validación de estado (`409`), cooldown `15 min` y tope `3 envíos/24h` (`429`), invalidación de tokens previos, publicación en cola RabbitMQ `email.auth` (`auth.activacion_solicitada` / `auth.recuperacion_solicitada`).
   - Auditoría ligera estructurada en JSON (`correlation_id`, `accion`, `actor_id`, `usuario_objetivo_id`) sin contraseñas, hashes ni tokens (`RF-09.8`).

4. **Deltas en `backend/src/modules/auth/` y `backend/src/core/rate_limit.py`:**
   - Claim `tv` en `create_access_token` y `debe_cambiar_password` en `LoginResponse` y `MeResponse`.
   - Nuevo `POST /api/v1/auth/cambiar-contrasena` (`DA-02 A`, emite nuevo `LoginResponse` con `token_version += 1` e invalida JWT previo) incorporado a `AuthRateLimitMiddleware` (`3 req/min/IP`).
   - Salvaguardas `H-02` (`activar_cuenta` exige `pendiente_activacion`; `restablecer_contrasena` exige `activo`) y `PA-11 A` (`/restablecer` limpia `debe_cambiar_password = false` e incrementa `token_version += 1`).
   - Delta LPDP en `POST /api/v1/auth/registro`: orden estricto `email` → `acepta_tratamiento_datos === true` (`422` contractual), persistencia `consentimiento_datos_en` (UTC) sin bloqueo retroactivo de cuentas históricas.

5. **Matriz RBAC `PA-10` / `DA-04 A` / `H-01` / `H-04` / `MD-02 A` y Seed *bootstrap* `S-08` / `H-09`:**
   - `despacho`: backoffice (`admin`, `farmaceutico`), consulta (`admin`, `farmaceutico`, `motorizado`), campo exclusivo `motorizado` (`H-01`), rechazo `404` al asignar a motorizado no activo (`H-04`).
   - `inventario`: `admin` y `operador` preservando `FORBIDDEN_INVENTARIO`.
   - `reclamos`: `require_consulta` y `POST /reembolso` habilitados para `cliente`, `motorizado`, `admin`, `farmaceutico`, `operador`; `require_inspector` exclusivo `motorizado`, `admin` (`DA-04 A`).
   - `reportes`: `admin`, `supervisor`, `farmaceutico`, `operador` y `FORBIDDEN_REPORTES` actualizado (`MD-02 A`).
   - `despacho/seed.py`: modo *bootstrap* no destructivo (`S-08`), log JSON estructurado sin secretos y guarda de producción (`H-09`: `APP_ENV=production` ignora `ENVIRONMENT` y solo siembra si no existe ningún `admin` activo).

### Frontend (React 18 + Vite + TypeScript + `Zod`)

1. **Dependencia `zod` (`DA-06 A`):** instalada en `frontend/package.json` y `frontend/package-lock.json`.
2. **Servicios y estado (`frontend/src/services/auth.ts`, `frontend/src/services/usuarios.ts`, `frontend/src/store/useAuthStore.ts`):**
   - Soporte de `acepta_tratamiento_datos`, `debe_cambiar_password`, `cambiarContrasenaObligatoria` y clientes CRUD/soporte de `/backoffice/perfiles` y `/backoffice/usuarios*` con limpieza inmediata de sesión ante `401` (`S-05`).
3. **Nuevas rutas y guardia global (`frontend/src/App.tsx` — 26 rutas):**
   - `/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar` bajo `BackofficeLayout` con `React.lazy`.
   - `/cambiar-contrasena` bajo `AuthIsolatedLayout`.
   - `PasswordChangeGuard`: redirige obligatoriamente a `/cambiar-contrasena` cuando `usuario.debe_cambiar_password === true`.
4. **Nuevas pantallas (`frontend/src/pages/`):**
   - `BackofficeUsuarios.{tsx,module.css}` (`HU-12-S1`): panel solo lectura de 6 perfiles, filtros, tabla paginada estricta de 5 columnas y estados de carga/vacío/error.
   - `UsuarioForm.{tsx,module.css}` (`HU-12-S2`): alta exclusiva de 5 perfiles staff con validación `Zod` (email + DP-2).
   - `UsuarioEditar.{tsx,module.css}` (`HU-12-S3`): edición de perfil staff (`Zod`), inmutabilidad `cliente` (`PA-08`), protección anti-lockout propia, baja lógica directa sin modal bloqueante (`MD-05 A`) y botones de soporte `PA-12 A` habilitados solo en estados compatibles.
   - `CambiarContrasena.{tsx,module.css}` (`HU-12-S4`): aislado en `AuthIsolatedLayout`, validación `Zod` (DP-2 + confirmación), actualización de sesión y redirección directa al módulo del rol (`DA-02 A`).
5. **Layouts y pantallas existentes actualizadas:**
   - `BackofficeLayout.tsx`: 5 roles operativos, ítem `Usuarios y Perfiles` exclusivo `admin` entre `Reportes` y `Estado del sistema`, retirada de `DP-4a` en `/salud` (`DA-01 B`), `/despacho` exclusivo `motorizado` (`H-01`) y botones de retorno en `403` para los 6 roles + `guest`.
   - `StorefrontLayout.tsx` (`H-05`): `"Panel operativo"` mapeado también para `farmaceutico` y `operador`.
   - `Login.tsx`: `getDefaultRouteForRole` preserva `admin → '/backoffice/despacho'` (`MD-01 A`), añade `farmaceutico`/`operador` y fuerza `/cambiar-contrasena` ignorando `?next=` cuando `debe_cambiar_password === true`.
   - `Registro.{tsx,module.css}`: checkbox obligatorio `#acepta_tratamiento_datos` desmarcado por defecto con texto estándar LPDP y validación `Zod` en orden `email → consentimiento`.
   - `BackofficeReportes.tsx` (`H-05`): enlace `"Ver en inventario"` visible para `admin` y `operador`.

---

## 2. Verificación ejecutada por DEV (sin leer ni correr pruebas del TESTER)

- **Migración Alembic `0008`:** ejecutado `alembic current` (`0007`) → `alembic upgrade head` (`0008`) → `alembic downgrade 0007` → `alembic upgrade head` (`0008`) contra MySQL local sin errores.
- **Compilación Python (`py_compile`):** 0 errores en los 27 archivos Python creados/modificados.
- **OpenAPI FastAPI:** verificado registro de todos los nuevos endpoints y ausencia de `DELETE /backoffice/usuarios/{id}` y mutaciones sobre `/backoffice/perfiles`.
- **Smoke manual contra FastAPI + MySQL (script temporal fuera del repo, datos limpiados al terminar):** verificados en vivo perfiles (`200`/`405`), alta staff (`201`/`409`/`422`), primer login con `debe_cambiar_password=true` (`200` en `/me`, `403` en endpoints operativos, `422` clave igual, `200` `LoginResponse` + revocación JWT previo `401`, `409` al repetir), matriz `PA-10` para `farmaceutico`/`operador`, `PATCH` con revocación inmediata `S-05`, anti-lockout (`409`), `PA-08` inmutabilidad de `cliente` (`409`), `PA-12 A` (`409`/`429`), delta LPDP en `/registro` (`422`/`200`) y seed no destructivo `S-08`.
- **Build Frontend (`cd frontend && npm run build`):** `tsc` + `vite build` completado en verde (0 errores TypeScript, chunks lazy separados para `BackofficeUsuarios`, `UsuarioForm` y `UsuarioEditar`).

---

## 3. Cómo probar manualmente

1. **Aplicar migración:**
   ```powershell
   cd backend
   .venv\Scripts\alembic.exe upgrade head
   ```
2. **Levantar backend y frontend:**
   ```powershell
   # Terminal 1 (backend)
   cd backend
   .venv\Scripts\uvicorn.exe src.main:app --reload

   # Terminal 2 (frontend)
   cd frontend
   npm run dev
   ```
3. **Flujos clave:**
   - Iniciar sesión como `admin` → abrir `/backoffice/usuarios` → revisar panel solo lectura de 6 perfiles → crear `farmaceutico` en `/backoffice/usuarios/nuevo`.
   - Iniciar sesión con el `farmaceutico` recién creado → comprobar redirección obligatoria a `/cambiar-contrasena` sin `<nav>` → cambiar contraseña → redirección directa a `/backoffice/despacho`.
   - En `/registro`, intentar enviar sin marcar `#acepta_tratamiento_datos` (bloqueado con alerta LPDP) y luego marcarlo para completar el autoregistro.

---

## 4. Migraciones, variables de entorno e impacto en pruebas existentes

- **Migración requerida:** `0008_extend_usuarios_rbac_lpdp.py` (`alembic upgrade head`).
- **Variables de entorno nuevas:** ninguna nueva obligatoria (se reutilizan `APP_ENV`, `SEED_RBAC_USERS`, `SEED_ADMIN_*`, `SEED_MOTORIZADO_*` ya definidas en `backend/src/config.py`).
- **Impacto esperado en suites existentes (alineado a `CONTRATO-HU-12.md §11.1`):**
  - Suites backend que invocan `POST /api/v1/auth/registro` deben enviar `"acepta_tratamiento_datos": True` y contemplar `"debe_cambiar_password"` en `GET /api/v1/auth/me`.
  - `test_hu11_reportes_backoffice.py` debe reflejar el nuevo `FORBIDDEN_REPORTES` (`MD-02 A`) y acceso `200` para `farmaceutico` y `operador` (`PA-10`).
  - Suites frontend de `/registro` deben marcar `#acepta_tratamiento_datos` y `Kan19Fase0.test.tsx` debe reflejar el retiro de `DP-4a` en `/salud` (`DA-01 B`) y los nuevos menús de `BackofficeLayout`.

---

## 5. Vuelta 1 — Corrección de arbitraje LEAD (ciclo de importación en `python -m src.modules.despacho.seed`)

- **Causa raíz:** `backend/src/core/rbac.py` importaba `Usuario` y `decode_access_token` de `src.modules.auth` a nivel de módulo. Al ejecutar `python -m src.modules.despacho.seed`, el paquete `src.modules.despacho.__init__` cargaba `despacho.auth` → `core.rbac` → `auth.__init__` → `auth.router` → `from src.core.rbac import Principal, require_authenticated`, produciendo `ImportError` circular.
- **Corrección aplicada (`backend/src/core/rbac.py`):** se diferieron ambas importaciones dentro de `resolve_principal()`, eliminando la dependencia circular en tiempo de importación sin alterar las dependencias FastAPI (`Depends(get_db_session)`) ni la reutilización de sesión única `H-07`.
- **Verificación:**
  - `python -m src.modules.despacho.seed`: exit code `0` (`Usuarios sembrados (bootstrap): ninguno`).
  - Importación aislada verificada en verde para los 10 módulos (`despacho.seed`, `despacho.auth`, `inventario.auth`, `reclamos.auth`, `reportes.auth`, `pagos.auth`, `usuarios.auth`, `carrito.router`, `auth.router`, `src.main`).
  - Smoke end-to-end contra FastAPI + MySQL: **PASS**.

