# Evaluación de Producto y Alcance — Control de Cambio CC-01 (`HU-12`: Gestión de Usuarios y Roles RBAC)

| Campo | Detalle |
|---|---|
| **Proyecto** | Plataforma E-commerce — Botica la Luz (`Ecommerce_DMC` / Jira `KAN`) |
| **Control de Cambio evaluado** | `CC-01` (`ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md`, **`v1.1 — Cerrado / Aprobado`**, `2026-12-14`) |
| **Historia de Usuario asociada** | `HU-12` — Gestión de Usuarios y Roles (RBAC) + ajuste LPDP en `HU-01` y alineación de roles en `HU-08` / `HU-09` / `HU-10` / `HU-11` |
| **Fecha de evaluación** | `14/12/2026` *(cierre definitivo de `PA-08`, `PA-09` y `PA-10` el `14/12/2026`)* |
| **Rol autor** | Product Manager (`PM`) |
| **Estado de validación PM** | **Cerrado y Aprobado — 0 Puntos Abiertos** (`PA-08`, `PA-09` y `PA-10` resueltos por el Product Owner el `14/12/2026` e incorporados en `CC-01 v1.1`, `PRD.md` `v1.9`, `docs/pm/PRD.md` y `docs/pm/PRIORIZACION-HUs.md`) |
| **Insumos leídos y cruzados** | `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.0` y `v1.1`), `PRD.md` (`v1.8` → `v1.9`), `docs/pm/PRD.md`, `docs/pm/PRIORIZACION-HUs.md`, `docs/pm/EVALUACION-UX-ALCANCE.md`, `AGENTS.md`, `HUs/HU-01-autoregistro-y-autenticacion-cliente.md`, `adrs/0003-modelo-datos.md`, `adrs/0004-contratos-api.md`, `adrs/0015-lpdp.md`, `adrs/0017-tokens-seguridad.md`, `docs/ux/ARQUITECTURA-NAVEGACION.md` y `SECURITY-REPORT.md` |

---

## 1. Veredicto Ejecutivo de Validación PM

1. **Consistencia general de alcance:** `CC-01 v1.1` es **totalmente coherente con el objetivo del sistema declarado en `AGENTS.md §1`** (*"módulo centralizado de generación de usuarios con control de permisos y roles (RBAC)"*), cierra las **10 dudas originales (`DUDA-01` a `DUDA-10`)** y los **3 puntos abiertos de validación PM (`PA-08`, `PA-09`, `PA-10`)** con aprobación explícita del Product Owner (`2026-12-14`), y **no contradice** las exclusiones ni reglas de negocio vigentes de `PRD.md` (web app responsive, sin telemedicina, cero reembolsos, sin inserción parcial OCR, reserva 24h y anti-abuso `PA-06`/`PA-07`, cumplimiento LPDP `RNF-02`).
2. **Alineación con decisiones previas (`EVALUACION-UX-ALCANCE.md`, 13/12/2026):**
   - En el Gate Humano del `13/12/2026` (Hallazgo #1 Opción A), se había diferido temporalmente la creación de roles granulares (`farmaceutico`, `operador`) durante el rediseño UX para mantener acotado dicho frente.
   - `CC-01 v1.1` (`14/12/2026`, `DUDA-02` + `PA-10`) constituye una **decisión formal posterior del Product Owner** que reemplaza ese diferimiento e incorpora los perfiles predefinidos separados **`farmaceutico`** (Despacho, Reclamos y Reportes) y **`operador`** (Inventario incluida etiqueta `"Precios bajos"` de `PA-02`, Reclamos y Reportes), ambos sin `/salud` ni `/backoffice/usuarios`, manteniendo a **`supervisor`** acotado a `/backoffice/reportes` y `/salud`.
3. **Remediación directa de riesgos de seguridad (`SECURITY-REPORT.md`):** `CC-01` integra en el mismo alcance funcional las remediaciones de **`S-05`** (revocación inmediata de privilegios/sesiones contra MySQL mediante estado/rol vigente y `token_version`) y **`S-08`** (conversión de `seed.py` a *bootstrap* no destructivo), elevando `HU-12` a **`P0 / Must have`** para go-live real (`PA-09`).
4. **Cierre limpio — 0 Puntos Abiertos:** Los 3 vacíos reales detectados inicialmente por PM (`PA-08`, `PA-09`, `PA-10`) fueron resueltos explícitamente por el Product Owner el `14/12/2026` y sincronizados en `CC-01 v1.1`, `PRD.md` `v1.9`, `docs/pm/PRD.md` y `docs/pm/PRIORIZACION-HUs.md`. El alcance queda **100% cerrado y listo** para BA, ARCH, UX y LEAD.

---

## 2. Matriz de Validación de Reglas Cerradas en `CC-01 v1.1`

| Eje / Decisión en `CC-01 v1.1` | Estado | Validación de consistencia con `PRD.md` / `AGENTS.md` / ADRs | Reflejo aplicado en `PRD.md` `v1.9` |
|---|---|---|---|
| **Acceso exclusivo `admin` + anti-lockout** (`DUDA-07`) | Cerrado (`v0.3`) | Alineado con `AGENTS.md §5/§8` (RBAC estricto, mínimo privilegio). Bloquea auto-suspensión, auto-degradación y garantiza ≥ 1 `admin` activo. | §3.1, §4 (`Administrador`), `RF-09.1`, `RF-09.6` |
| **Perfiles predefinidos sin CRUD dinámico** (`DUDA-01 = A`) | Cerrado (`v0.5`) | Consistente con RBAC actual y alcance acotado. Panel informativo de perfiles predefinidos + asignación en usuarios; CRUD dinámico diferido. | §3.1, §3.2 (Fuera de alcance), `RF-09.2` |
| **Catálogo de 6 perfiles + matriz RBAC final (`PA-10`)** (`DUDA-02`, `PA-10`) | Cerrado (`v0.3` / `v1.1`) | Resuelve la brecha histórica de `PRD.md` v1.8 §4 (`ARQUITECTURA-NAVEGACION.md` Nota 1). **`farmaceutico`**: Despacho (`/backoffice/despacho`), Reclamos (`/backoffice/reclamos`) y Reportes (`/backoffice/reportes`); **`operador`**: Inventario (`/backoffice/inventario`, incluida etiqueta `"Precios bajos"` de `PA-02`), Reclamos (`/backoffice/reclamos`) y Reportes (`/backoffice/reportes`); ambos sin `/salud` ni `/backoffice/usuarios`. | §3.1, §4, `RF-04.1`, `RF-05.1`, `RF-07.1`, `RF-08.1`, `RF-09.2`, §9.1 (`PA-02`), §9.2 (`PA-10`) |
| **Alta administrativa exclusiva de staff + contraseña inicial DP-2 + cambio obligatorio en 1.er login** (`DUDA-03 = B`) | Cerrado (`v0.5`/`v0.6`) | Sin colisión con `ADR-0017` ni `RF-01`: el enlace de activación por correo permanece para autoregistro de clientes (`HU-01`), mientras el alta administrativa de staff usa contraseña inicial DP-2 (`bcrypt`), nace `activo` con `debe_cambiar_password = true`, exige cambio en `/cambiar-contrasena` y bloquea con `403` endpoints operativos hasta completar el cambio. No consume cuota diaria SMTP (`ADR-0018`). | §3.1, §3.2, `RF-09.3`, `RF-09.4` |
| **Listado staff + clientes, inmutabilidad de `cliente` (`PA-08`) y operaciones con baja lógica** (`DUDA-04`, `DUDA-07`, `PA-08`) | Cerrado (`v0.3`/`v0.5`/`v1.1`) | Consistente con integridad histórica (`ADR-0003`) y separación de canales (`DUDA-02`): listar/buscar/filtrar (staff y clientes); edición de rol **restringida solo entre los 5 perfiles de staff** manteniendo **`cliente` inmutable** (sin promoción a staff ni degradación a `cliente`); suspender/reactivar (baja lógica sin borrado físico); reenviar activación y disparar recuperación. | §3.1, §3.2, §4, `RF-09.1`, `RF-09.5`, §9.2 (`PA-08`) |
| **Campos mínimos de negocio + columnas técnicas/LPDP** (`DUDA-05 = A`) | Cerrado (`v0.6`) | Estricto cumplimiento del principio de minimización LPDP (`ADR-0015`). Mantiene `email`, `rol`, `estado`, `creado_en` y agrega solo `consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`. | §3.1, §3.2, `RF-09.1`, `RNF-02` |
| **Revocación inmediata en BD (`S-05`)** (`DUDA-06 = A`) | Cerrado (`v0.5`) | Remedia directamente hallazgo `S-05` de `SECURITY-REPORT.md`. Revalidación en MySQL (estado `activo`, rol vigente y `token_version`) en cada petición protegida. | §3.1, `RF-09.7`, `RNF-02`, §8 |
| **Auditoría ligera: logs JSON + `creado_por` / `actualizado_en`** (`DUDA-08 = A`) | Cerrado (`v0.5`) | Cumple `AGENTS.md §6` (JSON + `correlation_id`, cero logging de contraseñas/hashes/tokens). Sin tabla/pantalla `auditoria_usuarios` en esta versión. | §3.2, `RF-09.8`, `RNF-02` |
| **Seed bootstrap no destructivo (`S-08`)** (`DUDA-09 = A`) | Cerrado (`v0.5`) | Remedia hallazgo `S-08` de `SECURITY-REPORT.md`: el seed solo inserta la cuenta inicial si no existe previamente, sin sobrescribir rol, estado ni contraseña gestionados desde Backoffice. | §3.1, `RF-09.9`, §8 |
| **Consentimiento LPDP obligatorio en `/registro` (`HU-01`)** (`DUDA-10`) | Cerrado (`v0.4`) | Refuerza `RNF-02` y `ADR-0015` (LPDP Perú). Casilla sin pre-marcar con texto estándar de Botica la Luz, `acepta_tratamiento_datos: true` obligatorio (`422` si falta/`false`, preservando anti-enumeración tras validar), timestamp UTC en `usuarios.consentimiento_datos_en` y sin bloqueo retroactivo a cuentas históricas (`NULL` permitido). `HU-02` sin cambios. | §3.1, `RF-01.1`, `RF-01.3`, `RNF-02`, §8 |
| **Priorización oficial `P0 / Must have` (`PA-09`)** | Cerrado (`v1.1`) | Ratificada por el Product Owner el `14/12/2026` como prerrequisito para go-live en producción real. | §9.2 (`PA-09`) y `docs/pm/PRIORIZACION-HUs.md` |

---

## 3. Análisis de Impacto en Alcance, Documentación y Dependencias

### 3.1 Documentos de Producto actualizados (alcance PM — 0 puntos abiertos)
1. **`PRD.md` (`v1.8` → `v1.9` final)** y su espejo **`docs/pm/PRD.md`** (sincronizados idénticos):
   - **§1 Control de Versiones:** registro consolidado de `v1.9 (14/12/2026)` trazando `CC-01 v1.1` con cierre de `PA-08`, `PA-09` y `PA-10`.
   - **§3.1 Lo que INCLUYE:** ajuste de `Módulo de Autoregistro, Autenticación y Recuperación` (consentimiento LPDP en `/registro`), actualización de roles en Reclamos (`admin`, `farmaceutico`, `operador`), Inventario (`operador`, `admin`), Despacho (`farmaceutico`, `admin`) y Reportería (`admin`, `supervisor`, `farmaceutico`, `operador`), e incorporación del **`Módulo de Gestión Administrativa de Usuarios y Roles (RBAC)`** con rol `cliente` inmutable.
   - **§3.2 Lo que NO INCLUYE:** exclusiones cerradas de `CC-01` (alta administrativa de clientes y conversión de rol hacia/desde `cliente`, CRUD dinámico de roles/permisos, tabla/vista `auditoria_usuarios`, campos personales adicionales, borrado físico y LDAP/AD/SSO).
   - **§4 Personas y Actores del Sistema:** los **6 perfiles oficiales** con sus módulos exactos según `DUDA-02`, `PA-08` y `PA-10`.
   - **§5 Requerimientos Funcionales:** ajuste en **`RF-01.1`** + adición de **`RF-01.3`** (consentimiento LPDP en registro, `HU-02` sin cambios), actualización de roles en `RF-04.1`, `RF-05.1`, `RF-07.1`, `RF-08.1` y creación de **`RF-09` (`RF-09.1`–`RF-09.9`)**.
   - **§6 `RNF-02`:** consentimiento LPDP auditable, minimización de datos, revocación inmediata RBAC (`S-05`), política `DP-2` + `bcrypt`, cobertura ≥ 85% (`AGENTS.md §7`) y logs JSON sin fuga de credenciales.
   - **§8 Criterios de Éxito:** criterios verificables operativos y de seguridad derivados de `CC-01`.
   - **§9 Puntos Abiertos:** todos cerrados (**`PA-01`–`PA-10` RESUELTOS — 0 puntos abiertos**).
   - **§10 Próximo paso:** handoff limpio hacia **BA**, **ARCH**, **UX** y **LEAD**.
2. **`docs/pm/PRIORIZACION-HUs.md`:**
   - `HU-12` incorporada oficialmente como **`P0 / Must have`** para go-live en producción real (`PA-09` aprobado el `14/12/2026`).

### 3.2 Impacto en otros roles (fuera de edición directa del PM)
* **BA (`HUs/` y `docs/hus/MAPA-JIRA.md`):**
  1. Redactar `HUs/HU-12-gestion-usuarios-y-roles-rbac.md` reflejando `RF-09` y el cierre de `PA-08`, `PA-09` y `PA-10` (**0 puntos abiertos**).
  2. Actualizar `HUs/HU-01-autoregistro-y-autenticacion-cliente.md` con el consentimiento informado LPDP obligatorio (`RF-01.1` / `RF-01.3`), preservando anti-enumeración y sin alterar `HU-02`.
  3. Alinear la nominación y permisos de roles en `HU-08` (`farmaceutico` y `admin` en Despacho; `motorizado` en campo), `HU-09` (`admin`, `farmaceutico` y `operador` en `/backoffice/reclamos`), `HU-10` (`operador` y `admin` en Inventario, incluida etiqueta `"Precios bajos"` de `PA-02`) y `HU-11` (`admin`, `supervisor`, `farmaceutico` y `operador` en Reportes).
  4. Registrar `HU-12` en `docs/hus/MAPA-JIRA.md` (y proponer creación de ticket en Jira `KAN` en estado `Por hacer` según `AGENTS.md — Regla de estados`).
* **ARCH (`TECH-DESIGN.md`, `adrs/`):**
  1. Actualizar `ADR-0003` (columnas técnicas/LPDP en `usuarios`: `consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`).
  2. Actualizar `ADR-0004` (catálogo oficial de 6 roles incluyendo `farmaceutico` en Despacho/Reclamos/Reportes y `operador` en Inventario/Reclamos/Reportes — impactando `despacho/auth.py`, `inventario/auth.py`, `reclamos/auth.py` y `reportes/auth.py` —, inmutabilidad de `cliente`, revalidación inmediata `S-05` y bloqueo `403` mientras `debe_cambiar_password = true`).
  3. Verificar impacto en `ADR-0015` (evidencia de consentimiento LPDP) y `ADR-0017` / `S-08` (coexistencia de recuperación/activación con `debe_cambiar_password` y seed *bootstrap* no destructivo).
* **UX (`docs/ux/`):**
  1. Actualizar `docs/ux/ARQUITECTURA-NAVEGACION.md` (matriz RBAC de 6 roles con accesos exactos de `PA-10`, nuevo ítem `"Usuarios y Perfiles"` en `BackofficeLayout` exclusivo para `admin`, nueva ruta aislada `/cambiar-contrasena` en `AuthIsolatedLayout`, actualización de `/registro` con casilla LPDP).
  2. Generar `docs/ux/wireframes/HU-12.md` (y actualizar wireframe `HU-01` para `/registro`).
* **LEAD (`contratos/`):**
  1. Redactar `contratos/CONTRATO-HU-12.md` tras formalización de `HUs/HU-12-*.md` y actualización de ADRs/UX, para aprobación en gate humano antes de pasar a `En curso`.
  2. Nota de caso borde para `CONTRATO-HU-12.md`: definir explícitamente el comportamiento de `debe_cambiar_password` cuando un `admin` dispara recuperación de contraseña (`POST /api/v1/backoffice/usuarios/{id}/recuperar-contrasena`) sobre un usuario de staff que aún no completó su primer inicio de sesión (si al restablecer su propia contraseña vía `/restablecer` el flag `debe_cambiar_password` pasa a `false` e incrementa `token_version`).

---

## 4. Puntos Abiertos — Todos Resueltos (`14/12/2026`, 0 puntos abiertos)

Los 3 vacíos reales identificados inicialmente por PM fueron consultados y cerrados formalmente por el Product Owner el **`14/12/2026`** (incorporados en `CC-01 v1.1`, `PRD.md` `v1.9` y `docs/pm/PRIORIZACION-HUs.md`):

| ID | Tema | Estado | Decisión oficial del Product Owner (`14/12/2026`) | Documentos actualizados |
|---|---|---|---|---|
| **PA-08** | **Edición de rol sobre cuentas `cliente` existentes** | **RESUELTO** | **Aceptada recomendación PM:** al editar un usuario existente en `/backoffice/usuarios`, el cambio de rol aplica **solo entre los 5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`) respetando anti-lockout. El rol **`cliente` es inmutable** (solo admite consulta, suspensión/reactivación y soporte de credenciales; sin promoción a staff ni degradación de staff a `cliente`). | `CC-01 v1.1`, `PRD.md` `v1.9` (§3.1, §3.2, §4, `RF-09.5`, §9.2), `docs/pm/PRD.md` |
| **PA-09** | **Tier y clasificación MoSCoW formal de `HU-12`** | **RESUELTO** | **Aceptada recomendación PM:** `HU-12` queda clasificada oficialmente como **`P0 / Must have`** para go-live en producción real (prerrequisito por `S-05`, `S-08`, segregación `farmaceutico`/`operador` y consentimiento LPDP en `/registro`). | `CC-01 v1.1`, `docs/pm/PRIORIZACION-HUs.md`, `PRD.md` `v1.9` (§9.2), `docs/pm/PRD.md` |
| **PA-10** | **Acceso de `farmaceutico` y `operador` a módulos Backoffice y alineación de `PA-02`** | **RESUELTO** | **Ampliación aprobada por PO:** tanto **`farmaceutico`** como **`operador`** tienen acceso a **Reportes** (`/backoffice/reportes`) y **Reclamos** (`/backoffice/reclamos`), además de su módulo principal (`farmaceutico` en `/backoffice/despacho`; `operador` en `/backoffice/inventario` incluida la etiqueta `"Precios bajos"` de `PA-02`). Ambos perfiles permanecen **sin acceso a `/salud` ni `/backoffice/usuarios`**. | `CC-01 v1.1`, `PRD.md` `v1.9` (§3.1, §4, `RF-04.1`, `RF-08.1`, `RF-09.2`, §9.1 `PA-02`, §9.2 `PA-10`), `docs/pm/PRD.md` |

---

## 5. Checklist de Calidad PM (`PLAYBOOK-PM.md`)

- [x] Se leyeron completos `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (`v1.0` y `v1.1`), `PRD.md`, `docs/pm/PRD.md`, `docs/pm/PRIORIZACION-HUs.md`, `AGENTS.md` y documentos base relacionados antes de editar.
- [x] Toda regla incorporada en `PRD.md` `v1.9` proviene estrictamente de `CC-01 v1.1` aprobado y de las resoluciones explícitas del Product Owner (`DUDA-01`–`DUDA-10`, `PA-08`–`PA-10`), sin inventar requisitos.
- [x] Ninguna contradicción ni vacío fue asumido en silencio: los 3 puntos abiertos detectados (`PA-08`, `PA-09`, `PA-10`) fueron escalados al PO, cerrados formalmente y sincronizados en todos los documentos de producto (**0 puntos abiertos**).
- [x] Todas las exclusiones confirmadas quedaron registradas en `PRD.md` §3.2 ("Lo que NO INCLUYE").
- [x] No se tocó código (`backend/`, `frontend/`, `infra/`), no se editaron HUs/ADRs/contratos ni se realizaron commits.
