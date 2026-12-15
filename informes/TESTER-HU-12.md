# INFORME TESTER — HU-12 Gestión administrativa de usuarios y roles (RBAC), segregación de staff, delta LPDP en HU-01 y remediación `S-05` / `S-08`

- **Spec:** `contratos/CONTRATO-HU-12.md` (`v1.0`, Aprobado `2026-12-14`)
- **Tipo de tarea:** Feature (construcción en paralelo con `DEV`, sin inspeccionar su implementación interna)
- **Rama de trabajo:** `feat/hu-12-usuarios-rbac`
- **Nuevas suites creadas:**
  - `backend/tests/test_hu12_usuarios_rbac.py` (**55 casos recolectados**, incluyendo 3 casos dedicados a verificación AMQP de la cola `email.auth`)
  - `frontend/tests/BackofficeUsuarios.test.tsx` (**17 casos recolectados**)
- **Suites existentes actualizadas por regresión (§11.1):**
  - Backend (9 archivos): `test_hu01_auth.py`, `test_hu02_password_recovery.py`, `test_hu05_cart_reservations.py`, `test_hu06_ocr_recetas.py`, `test_hu07_pagos_pedidos.py`, `test_hu08_despacho.py`, `test_hu09_reclamos.py`, `test_hu10_contingencia_stock.py`, `test_hu11_reportes_backoffice.py` (`test_kan25_despacho.py` verificado compatible sin cambios).
  - Frontend (5 archivos): `Registro.test.tsx`, `Kan19Caracterizacion.test.tsx`, `Kan19Fase0.test.tsx`, `Kan20Auth.test.tsx` y `Kan30HomeHeaderAuth.test.tsx` *(actualizado el conteo de `<input>` en `/registro` de 1 a 2 para reflejar `#email` + checkbox LPDP `#acepta_tratamiento_datos` sin añadir PII extra)*.

---

## 1. Matriz Caso de la Spec → Prueba

### 1.1 Backend (`backend/tests/test_hu12_usuarios_rbac.py`)

| Sección del Contrato | Caso / Regla | Prueba |
|---|---|---|
| §1 Migración Alembic `0008` | Archivo `0008_extend_usuarios_rbac_lpdp.py` con `revision="0008"` y `down_revision="0007"` | `TestMigracionAlembic0008::test_archivo_migracion_0008_existe_con_revisiones_exactas` |
| §1 Migración Alembic `0008` | 5 columnas nuevas en `usuarios`, FK `fk_usuarios_creado_por` (`ON DELETE SET NULL`), índice `ix_usuarios_rol_estado`, ausencia de `roles_permisos` y `auditoria_usuarios` | `TestMigracionAlembic0008::test_esquema_mysql_tiene_5_columnas_fk_indice_y_no_crea_tablas_dinamicas` |
| §1 Migración Alembic `0008` | Filas históricas conservan defaults (`consentimiento_datos_en=NULL`, `debe_cambiar_password=0`, `token_version=1`, `creado_por=NULL`, `actualizado_en=NULL`) | `TestMigracionAlembic0008::test_insercion_historica_conserva_defaults_de_migracion_0008` |
| §2 JWT (`tv`) y `S-05` (`DA-03 A1`) | Claims JWT en login: `sub`, `rol`, `scopes == [rol]`, `tv == token_version`, `iat`, `exp` | `TestRevalidacionS05YJwt::test_jwt_login_contiene_claims_sub_rol_scopes_tv_iat_exp` |
| §2 `S-05` | Token ausente o malformado → `401` `"No autenticado o token inválido."` | `TestRevalidacionS05YJwt::test_token_ausente_o_malformado_retorna_401` |
| §2 `S-05` | Usuario inexistente en MySQL con JWT bien firmado → `401` | `TestRevalidacionS05YJwt::test_usuario_inexistente_en_mysql_con_jwt_bien_firmado_retorna_401` |
| §2 `S-05` (7 puntos protegidos) | Suspensión revoca inmediatamente (`401`) en `/auth/me`, `/backoffice/usuarios`, `/backoffice/perfiles`, `/despacho/pedidos`, `/backoffice/productos`, `/reclamos`, `/backoffice/reportes/*`, `/pagos/*`, `/ocr/recetas` y `/carrito` (con Bearer; sin Bearer sigue guest `200`) | `TestRevalidacionS05YJwt::test_revocacion_inmediata_s05_por_suspension_en_los_7_puntos_protegidos` |
| §2 `S-05` (`token_version`) | Incremento de `token_version` revoca inmediatamente JWT previo (`401`) | `TestRevalidacionS05YJwt::test_token_revocado_por_incremento_de_token_version_retorna_401` |
| §2 `debe_cambiar_password` | Permite `GET /auth/me` (`200`) y bloquea endpoints operativos con `403` `"Debes cambiar tu contraseña inicial antes de operar en el sistema."` | `TestRevalidacionS05YJwt::test_debe_cambiar_password_permite_me_y_bloquea_endpoints_operativos_con_403` |
| §2 `S-05` rol en BD | Valida `usuarios.rol` desde MySQL (no solo claim del JWT) | `TestRevalidacionS05YJwt::test_s05_valida_rol_vigente_en_mysql_no_solo_claim_del_jwt` |
| §3 Catálogo de Perfiles | `GET /api/v1/backoffice/perfiles`: orden fijo 6 perfiles, campos exactos, `cliente` único externo no creable/no editable | `TestPerfilesYMatrizRBAC::test_catalogo_perfiles_admin_orden_y_esquema_exacto` |
| §3 Sin CRUD dinámico | `POST`/`PUT`/`PATCH`/`DELETE /api/v1/backoffice/perfiles*` → `404`/`405` | `TestPerfilesYMatrizRBAC::test_crud_dinamico_perfiles_no_existe` |
| §3 Matriz RBAC (`PA-10`, `DA-04 A`, `H-01`) | Validación de los 6 roles sobre Usuarios, Perfiles, Despacho Backoffice, Despacho Consulta, Despacho Campo (`H-01`), Inventario, Reclamos Consulta/Inspección/Registro/Cero Reembolsos (`DA-04 A`) y Reportería (`MD-02 A`) | `TestPerfilesYMatrizRBAC::test_matriz_rbac_completa_6_roles_pa10_da04_h01` |
| §3 `H-04` Despacho | `POST /api/v1/despacho/asignaciones` con motorizado `suspendido` → `404` `"Motorizado no encontrado."` | `TestPerfilesYMatrizRBAC::test_h04_asignacion_despacho_rechaza_motorizado_suspendido_con_404` |
| §4.3 Alta staff + §9.1 Log JSON | `POST /api/v1/backoffice/usuarios` camino feliz (`201`, `bcrypt`, `debe_cambiar_password=true`, `creado_por`, sin RabbitMQ `email.auth`, log JSON `usuario_creado` sin contraseñas) + los 5 roles staff | `TestUsuariosListadoDetalleAlta::test_alta_staff_camino_feliz_crea_bcrypt_sin_rabbitmq_y_emite_log_json`, `test_alta_acepta_los_5_perfiles_staff[...]` |
| §4.3 Errores alta staff | Rol `cliente`/inválido (`422`), email duplicado case-insensitive (`409`), email inválido/vacío (`422`), password débil DP-2 (`422`) | `TestUsuariosListadoDetalleAlta::test_alta_rechaza_rol_cliente_o_invalido_con_422[...]`, `test_alta_email_duplicado_case_insensitive_retorna_409`, `test_alta_email_invalido_o_vacio_retorna_422[...]`, `test_alta_password_debil_retorna_422_exacto[...]` |
| §4.1–§4.2 Listado y Detalle | Paginación `{items, total, limit, offset}`, staff + clientes, búsqueda `q` case-insensitive, filtros `rol`/`estado`, filtros inválidos (`422`), sin coincidencias (`200`), detalle (`200`/`404`) sin PII/secretos | `TestUsuariosListadoDetalleAlta::test_listado_filtros_paginacion_y_detalle` |
| §5 Edición rol staff + §9.1 | `PATCH` reasignación entre staff incrementa `token_version`, revoca JWT previo, fija `actualizado_en` y emite log JSON `usuario_actualizado` | `TestUsuariosMantenimientoYAntiLockout::test_reasignacion_rol_staff_incrementa_tv_actualiza_fecha_y_loga` |
| §5 Baja lógica | Suspensión (`403` en login, registro preservado) y reactivación (`200` en login) | `TestUsuariosMantenimientoYAntiLockout::test_suspension_y_reactivacion_baja_logica_preserva_registro` |
| §5 `PA-08` inmutabilidad cliente | `PATCH` rol sobre `cliente` → `409`; degradar staff a `cliente`/inválido → `422` | `TestUsuariosMantenimientoYAntiLockout::test_pa08_cliente_inmutable_409_y_degradar_staff_a_cliente_422` |
| §5 `RF-09.6` Anti-lockout propio | Auto-suspensión / auto-degradación de `admin` → `409` exacto | `TestUsuariosMantenimientoYAntiLockout::test_anti_lockout_auto_suspension_y_auto_degradacion_retorna_409` |
| §5 `H-03` Anti-lockout concurrencia | Dos `admin` intentando suspenderse simultáneamente (`asyncio.gather`) garantizan ≥ 1 admin activo y `409` exacto | `TestUsuariosMantenimientoYAntiLockout::test_anti_lockout_h03_concurrencia_dos_admins_preserva_al_menos_uno_activo` |
| §5 Reglas de borde y `DELETE` | `pendiente_activacion` → `activo` (`409`), `pendiente_activacion` → `suspendido` (`200`), estado inválido (`422`), `{}` (`422`), inexistente (`404`), `DELETE` (`405`) | `TestUsuariosMantenimientoYAntiLockout::test_reglas_borde_patch_pendiente_vacio_404_y_delete_405` |
| §6.1 `PA-12 A` Reenviar activación | Camino feliz (`200` + RabbitMQ `auth.activacion_solicitada` + log JSON sin token), cooldown `< 15 min` (`429`), tope `3/24h` (`429`), estados incompatibles (`409`), inexistente (`404`) | `TestSoporteCredencialesPA12::test_reenviar_activacion_camino_feliz_cooldown_tope_24h_y_errores` |
| §6.2 `PA-12 A` Recuperar contraseña | Camino feliz (`200` + RabbitMQ `auth.recuperacion_solicitada` + log JSON sin token), cooldown `< 15 min` (`429`), tope `3/24h` (`429`), estados incompatibles (`409`), inexistente (`404`) | `TestSoporteCredencialesPA12::test_recuperar_contrasena_admin_camino_feliz_cooldown_tope_24h_y_errores` |
| §7.2 Cambio obligatorio (`DA-02 A`) | `POST /api/v1/auth/cambiar-contrasena`: nuevo `LoginResponse` con `tv+1`, revoca JWT previo, limpia `debe_cambiar_password`, log JSON sin claves | `TestCambioObligatorioYRestablecer::test_cambiar_contrasena_camino_feliz_emite_nuevo_jwt_revoca_anterior_y_loga` |
| §7.2 Errores y rate limit `ADR-0019` | Débil (`422`), igual a inicial (`422`), sin cambio pendiente (`409`), sin sesión (`401`), `> 3 req/min/IP` (`429`) | `TestCambioObligatorioYRestablecer::test_cambiar_contrasena_errores_422_409_401_y_rate_limit_429` |
| §7.3 `H-02` `/activar` y `/restablecer` | Cuenta `suspendido` con token vigente rechazada con `400` en `/activar` y `/restablecer` | `TestCambioObligatorioYRestablecer::test_h02_activar_rechaza_cuenta_suspendida_con_400`, `test_h02_restablecer_rechaza_cuenta_suspendida_con_400` |
| §7.3 `PA-11 A` `/restablecer` | Limpia `debe_cambiar_password=false`, incrementa `token_version += 1`, revoca JWT previo y actualiza `actualizado_en` | `TestCambioObligatorioYRestablecer::test_pa11a_restablecer_limpia_debe_cambiar_password_e_incrementa_tv` |
| §8 Delta LPDP `HU-01` | Persistencia UTC `consentimiento_datos_en`, duplicado anti-enumeración no altera fecha, orden validación email→LPDP, `false`/ausente `422` sin crear cuenta ni evento | `TestDeltaLpdpRegistro::test_registro_con_consentimiento_persiste_consentimiento_datos_en_utc`, `test_orden_validacion_email_invalido_prevalece_sobre_lpdp_false`, `test_lpdp_false_o_ausente_retorna_422_y_no_crea_cuenta` |
| §9.2 Seed *bootstrap* (`S-08`, `H-09`) | Crea si no existe sin filtrar clave; nunca sobrescribe `rol`/`estado`/`password_hash`; en `APP_ENV=production` no siembra si ya existe un `admin` activo | `TestSeedBootstrapNoDestructivo::test_seed_s08_crea_si_no_existe_y_nunca_sobrescribe_cuenta_existente`, `test_seed_h09_en_production_no_siembra_si_ya_existe_admin_activo` |

### 1.2 Frontend (`frontend/tests/BackofficeUsuarios.test.tsx`)

| Sección del Contrato | Caso / Regla | Prueba |
|---|---|---|
| §10 `DA-06 A` + `App.tsx` | `zod` en `dependencies` de `frontend/package.json`; 4 rutas nuevas y `React.lazy` en `BackofficeUsuarios`, `UsuarioForm`, `UsuarioEditar` | `1. Dependencia Zod (DA-06 A) y 4 rutas nuevas con React.lazy en App.tsx` (2 casos) |
| §10 `HU-12-S1` (`/backoffice/usuarios`) | `h1`, CTA `"Nuevo usuario de staff"`, 6 perfiles solo lectura, columnas estrictas sin PII extra, búsqueda `q` y filtros `Perfil`/`Estado`, `403` para no-admin con retorno por rol | `2. HU-12-S1 — Panel Usuarios y Perfiles (/backoffice/usuarios)` (3 casos) |
| §10 `HU-12-S2` (`/backoffice/usuarios/nuevo`) | Exactamente 5 roles staff (sin `cliente`), validación `Zod` previa a `fetch`, manejo `409 Conflict`, creación `201` con payload exacto | `3. HU-12-S2 — Crear usuario de staff (/backoffice/usuarios/nuevo)` (1 caso) |
| §10 `HU-12-S3` (`/backoffice/usuarios/:id/editar`) | Edición rol staff, suspensión directa sin modal (`MD-05 A`), reactivación, `PA-08` cliente inmutable, anti-lockout UI en propia cuenta, `PA-12 A` habilitación/deshabilitación por estado y alerta `429` | `4. HU-12-S3 — Gestionar usuario (PA-08, anti-lockout, suspensión directa y PA-12 A)` (4 casos) |
| §10 `HU-12-S4` + Guardia global (`DA-02 A`) | `/cambiar-contrasena` en `AuthIsolatedLayout` sin `<nav>` ni enlaces prohibidos, validación `Zod`, `422`, `200` actualiza store y redirige por rol; `Login` ignora `?next=` si `debe_cambiar_password=true`; guardia global en `App`; hidratación F5 y `401` (`S-05`) | `5. HU-12-S4 — /cambiar-contrasena (AuthIsolatedLayout + DA-02 A) y guardia global` (4 casos) |
| §10 `H-05` y `H-01` | `StorefrontLayout` (`Panel operativo` para `farmaceutico` y `operador`), `BackofficeReportes` (`Ver en inventario` para `admin` y `operador`), `H-01` (`/despacho` `403` para `farmaceutico` y `operador` con botones `Ir a Despacho`/`Ir a Inventario`) | `6. Consistencia UI (H-05) y /despacho exclusivo motorizado (H-01)` (3 casos) |

### 1.3 Regresión en Suites Existentes (§11.1)

| Archivo | Cambio aplicado |
|---|---|
| `backend/tests/test_hu01_auth.py` | Helper `register` envía `"acepta_tratamiento_datos": True`; `/auth/me` espera `debe_cambiar_password`; `/login` verifica `debe_cambiar_password is False`; nuevos casos LPDP `422` (`false`/ausente sin evento) y cuenta histórica (`consentimiento_datos_en = NULL`). |
| `backend/tests/test_hu02_password_recovery.py`, `test_hu05_cart_reservations.py`, `test_hu06_ocr_recetas.py`, `test_hu07_pagos_pedidos.py`, `test_hu08_despacho.py`, `test_hu09_reclamos.py`, `test_hu10_contingencia_stock.py` | Helpers de registro actualizados para incluir `"acepta_tratamiento_datos": True`. |
| `backend/tests/test_hu11_reportes_backoffice.py` | Helper de registro con `"acepta_tratamiento_datos": True`; `MSG_RBAC` actualizado a `"Acceso restringido al personal autorizado de reportería."` (`MD-02 A`); nuevos tests `200` para `farmaceutico` y `operador` (`PA-10`). |
| `backend/tests/test_kan25_despacho.py` | Verificado compatible (`setdefault` coherente y roles `403` intactos bajo `PA-10`). |
| `frontend/tests/Registro.test.tsx` | Verifica checkbox `#acepta_tratamiento_datos` desmarcado + texto LPDP, lo marca en camino feliz verificando `acepta_tratamiento_datos: true`, y añade caso negativo LPDP. |
| `frontend/tests/Kan20Auth.test.tsx` | Actualiza `/registro` a 2 inputs (`#email` + `#acepta_tratamiento_datos`), añade caso negativo LPDP, y amplía `getDefaultRouteForRole` y redirecciones de login a 6 roles (preservando `admin → /backoffice/despacho`, `MD-01 A`). |
| `frontend/tests/Kan19Caracterizacion.test.tsx` | Actualiza `solicitarRegistro('nuevo@boticalaluz.pe', true)` y alinea `/salud` a `DA-01 B` (`403` para `guest`, `200` para `admin`). |
| `frontend/tests/Kan19Fase0.test.tsx` | Actualiza `/salud` a `DA-01 B` (`403` para `guest`, `cliente`, `motorizado`, `farmaceutico`, `operador`), agrega `Usuarios y Perfiles` al menú de `admin` y cubre menús de `farmaceutico` y `operador`. |
| `frontend/tests/Kan30HomeHeaderAuth.test.tsx` | Actualiza aserción de `<input>` en `Registro` a 1 `input[type="email"]` + 1 `input#acepta_tratamiento_datos[type="checkbox"]` (2 total, sin PII extra). |

---

## 2. Cómo se corren las pruebas y verificación de sintaxis/recolección

Validado sintaxis y recolección sin errores (sin ejecutar contra implementación en progreso de `DEV`):

- **Backend (recolección verificada — 52 casos en `test_hu12_usuarios_rbac.py`, 285 casos en el lote actualizado):**
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -m pytest tests/test_hu12_usuarios_rbac.py -v
  .\.venv\Scripts\python.exe -m pytest --cov=src.core.rbac --cov=src.modules.usuarios --cov=src.modules.auth --cov-report=term-missing --cov-fail-under=85
  .\.venv\Scripts\python.exe -m pytest
  ```
- **Frontend (recolección verificada con `vitest list` — 17 casos en `BackofficeUsuarios.test.tsx`):**
  ```powershell
  cd frontend
  pnpm test
  pnpm build
  ```

---

## 3. Casos marcados `NO VERIFICADO` (para revisión manual del LEAD en veredicto)

1. **Downgrade en vivo de migración Alembic `0008 → 0007` (§1):** No se ejecuta destructivamente dentro de `pytest` para evitar pérdida de columnas/datos en la instancia compartida de MySQL durante la corrida paralela. **Verificación sugerida para LEAD:** `alembic downgrade 0007 && alembic upgrade head` en ventana de veredicto verificando eliminación y recreación limpia de `ix_usuarios_rol_estado`, `fk_usuarios_creado_por` y las 5 columnas.
2. **Reutilización de única `AsyncSession` sin abrir segunda conexión simultánea del pool MySQL (`H-07`, §2):** Es una propiedad interna de inyección de dependencias (`Depends(get_db_session)` en `backend/src/core/rbac.py`) no observable directamente desde respuestas HTTP de caja negra. **Verificación sugerida para LEAD:** inspección del código de `backend/src/core/rbac.py` en veredicto.
3. **JWT expirado (`"Token expirado. Inicie sesión nuevamente."`, §2):** Igual que en `HU-01`, no es provocable desde la API pública sin esperar `expires_in = 3600s` o conocer `JWT_SECRET` para firmar tokens expirados sintéticos. **Verificación sugerida para LEAD:** inspección de `core/rbac.py` / `auth/security.py` o prueba puntual en veredicto con `JWT_SECRET` de entorno.
4. **Publicación AMQP en cola `email.auth` cuando RabbitMQ (`127.0.0.1:5672`) no está levantado en el host (§4.3, §6.1, §6.2):** Los casos dedicados `test_alta_staff_no_publica_evento_en_cola_email_auth`, `test_reenviar_activacion_publica_evento_amqp_en_email_auth` y `test_recuperar_contrasena_publica_evento_amqp_en_email_auth` ejecutan todas las aserciones estrictas cuando el broker responde en `5672`, y se marcan `SKIPPED (NO VERIFICADO: RabbitMQ no disponible en 127.0.0.1:5672)` únicamente cuando el puerto no está accesible, manteniendo 100% activas las validaciones API + MySQL + tokens SHA-256 + cooldown/tope 24h + logs JSON en los casos principales.

---

## 4. Arbitraje LEAD — Vuelta 1 (ajustes aplicados)

1. `_cleanup_hu12_users` y prefijo en `backend/tests/test_hu12_usuarios_rbac.py`: prefijo cambiado a `hu12.case.` y exclusión explícita `AND email NOT IN (ADMIN_EMAIL, MOTORIZADO_EMAIL)` para no eliminar las cuentas semilla de la sesión.
2. Clientes `httpx.AsyncClient` en `_seeded_admin_session`, `_create_ready_staff` y `_create_active_cliente`: el login/setup usa un cliente efímero (`async with make_client()`) y retorna un cliente nuevo sin abrir para evitar `RuntimeError: Cannot open a client instance more than once`.
3. Independencia de RabbitMQ en tests no-AMQP (listado, baja lógica, `PA-08`, `H-02`, `PA-11 A`, `PA-12 A` API+MySQL+logs) y aislamiento de las 3 aserciones AMQP puras con `pytest.skip("NO VERIFICADO: RabbitMQ no disponible en 127.0.0.1:5672")` solo si el puerto `5672` no responde.
4. `frontend/tests/BackofficeUsuarios.test.tsx`: clic explícito en botón `Buscar` (wireframe `HU-12-S1`) en el test de filtros, y `getAllByText(/propia cuenta|anti-lockout/i)` en el banner anti-lockout (título + cuerpo).
5. `frontend/tests/Kan19Fase0.test.tsx`: actualización del mock `/auth/me` y `toEqual` en línea 1274 para incluir `debe_cambiar_password: false`.

---

## 5. Arbitraje LEAD — Vuelta 2 (ajustes aplicados)

1. `backend/tests/test_hu12_usuarios_rbac.py` (`test_matriz_rbac_completa_6_roles_pa10_da04_h01`): añadido query param obligatorio `?zona_id=1` en `GET /api/v1/despacho/pedidos/pendientes` (`CONTRATO-HU-08`).
2. `backend/tests/test_hu12_usuarios_rbac.py` (`test_h04_asignacion_despacho_rechaza_motorizado_suspendido_con_404`): lectura compatible `zona_list[0].get("zona_id", zona_list[0].get("id", 1))` para la respuesta de `GET /api/v1/despacho/zonas`.
