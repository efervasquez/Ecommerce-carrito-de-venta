# CONTRATO-CIERRE-HU-12 — Cierre de puntos abiertos de HU-12

| Campo | Valor |
|---|---|
| **ID** | `CIERRE-HU-12` |
| **Tipo de tarea** | Refactor / tooling de verificación (no feature nueva) |
| **Versión** | `v1.0` |
| **Estado** | `Aprobado` — Gate Humano `2026-12-15` (3 decisiones en `question`: docs, Dependabot, propiedad de rutas) |
| **Rama de trabajo** | `feat/hu-12-gate-cobertura` (creada desde `main` **después** de mergear #16/#17/#19) |
| **HU asociada** | `HU-12` / Jira `KAN-34` (estado `Completado`; este cierre es de verificación, no de alcance) |
| **LEAD** | pane `w2B:pH` |
| **TESTER** | pane `w2B:pJ` |
| **DEV** | pane `w2B:pK` |

## 1. Contexto

HU-12 se cerró con PR #26 (merge `859d483`) y cierre documental `9752de2`; Jira `KAN-34` y `KAN-33` en `Completado`. Quedan **tres puntos abiertos** que impiden dar la HU por cerrada sin reservas:

1. **Cobertura ≥ 85% en seguridad/usuarios/pagos (`AGENTS.md` §7)** — sigue `NO VERIFICADO` (`informes/VEREDICTO-HU-12.md:38` y `:75`). El CI no mide cobertura (`.github/workflows/ci.yml`, paso `pytest -q --color=no`).
2. **Documentos de estado histórico** desfasados (`HUs/HU-12-…md:5`, `ControlCambios/Cambio-01_…md:6` y `:155`) — **los edita el LEAD**, no TESTER ni DEV.
3. **PRs Dependabot #15–#22** abiertos; #15 roto de origen (`ERESOLVE`: `@types/react-dom@18.3.7` exige `@types/react@^18`).

## 2. Decisiones ya tomadas por el humano (no se re-discuten)

| # | Decisión | Quién la ejecuta |
|---|---|---|
| `D-1` | Se aprueban los 3 cambios documentales (`HUs/HU-12…md:5`, `ControlCambios/Cambio-01…md:6` y `:155`) | LEAD |
| `D-2` | Dependabot se cierra **secuencial**: #16 → #17 → #19 → #18 → #20 → #21 → #22, esperando rebase + CI verde en cada paso; **#15 se cierra** y el upgrade de React 19 se propone como tarea aparte | LEAD ejecuta merges; DEV diagnostica y corrige conflictos |
| `D-3` | Propiedad de rutas: `.github/workflows/**` → **DEV**; `ControlCambios/**` → **LEAD** (pendiente reflejarlo en `AGENTS.md`, también LEAD) | DEV / LEAD |

## 3. Decisiones del LEAD (técnicas, dentro del contrato)

| # | Decisión | Razón |
|---|---|---|
| `L-1` | La medición **autoritativa** de cobertura es la **suite completa** (`pytest -q`) con los 5 objetivos `--cov`, no un subconjunto de archivos | Es exactamente lo que correrá el CI; un subconjunto no es comparable ni reproducible |
| `L-2` | El gate se evalúa sobre el **total agregado** de los 5 objetivos (`--cov-fail-under=85`), y se **reporta por módulo** para visibilidad | `--cov-fail-under` opera sobre el agregado; §7 exige ≥85% en el backend de seguridad/usuarios/pagos, no un umbral por archivo |
| `L-3` | **Un solo `pytest` a la vez** en el repo: la suite usa la misma MySQL `test_botica` (`backend/tests/conftest.py`) y `.coverage` compartido; dos runs paralelos se pisan y producen falsos rojos | Riesgo real observado el `2026-12-15` 17:33 (dos runs simultáneos) |
| `L-4` | Todo run de cobertura debe usar `COVERAGE_FILE=.coverage.<rol>` y `-p no:cacheprovider` | Evita clobber del `.coverage` y del cache entre roles |
| `L-5` | Los merges de Dependabot los ejecuta **el LEAD**, uno a uno, con CI verde; DEV no mergea | `AGENTS.md` §10 y regla de publicación del playbook LEAD |

## 4. Alcance por rol

### TESTER — `backend/tests/**` (exclusivo)

1. Medir cobertura de la suite completa sobre: `src/core/rbac.py`, `src/core/rate_limit.py`, `src/modules/usuarios`, `src/modules/auth`, `src/modules/pagos` con `--cov-report=term-missing`.
2. Reportar el **% por módulo y el total agregado** con la salida cruda como evidencia.
3. Si el agregado < 85%, agregar pruebas **solo en `backend/tests/**`** cubriendo los huecos de mayor riesgo: `require_admin`/RBAC, `token_version` y revocación `S-05`, anti-lockout del último `admin`, cooldown 15 min / 3 por 24 h, flujos `auth` y `pagos`.
4. **No** tocar `backend/src/**`, `backend/requirements-dev.txt`, `.github/**`, `frontend/**`, `HUs/**`, `ControlCambios/**`, `docs/**`, `contratos/**`.
5. Commits con prefijo `[TESTER]`, solo sus rutas, en `feat/hu-12-gate-cobertura`.
6. Entorno local: RabbitMQ no corre en `5672` → preferir pruebas unitarias con mocks; no depender del broker.
7. Si encuentra un **bug de producción**, no lo corrige: lo reporta al LEAD.

### DEV — `backend/requirements-dev.txt`, `.github/workflows/**`, `frontend/package*.json` (vía PRs Dependabot)

1. `backend/requirements-dev.txt`: agregar `pytest-cov` con la versión medida (`7.1.0`) como mínimo.
2. `.github/workflows/ci.yml`: paso de pytest con `--cov=src/core/rbac.py --cov=src/core/rate_limit.py --cov=src/modules/usuarios --cov=src/modules/auth --cov=src/modules/pagos --cov-report=term-missing --cov-fail-under=85`.
3. **Esperar el GO del LEAD antes de editar `ci.yml`**: #16/#17/#19 modifican ese mismo archivo; se mergean primero para evitar conflicto.
4. Dependabot: diagnosticar #15 (causa raíz confirmada) y proponer el upgrade coordinado React 19 (`react`, `react-dom`, `@types/react`, `@types/react-dom` en bloque) como tarea aparte. No mergear nada.
5. **No** tocar `backend/src/**`, `backend/tests/**`, `HUs/**`, `ControlCambios/**`, `docs/**`.
6. Commits con prefijo `[DEV]`, solo sus rutas.

### LEAD — docs históricos, merges y cierre

1. `HUs/HU-12-gestion-usuarios-y-roles-rbac.md:5` → `Completado` con evidencia.
2. `ControlCambios/Cambio-01_Gestión_de Usuarios_y Roles_RBAC.md:6` y `:155` → anotación de cierre.
3. Merge secuencial de Dependabot + cierre de #15.
4. `AGENTS.md`: reflejar `D-3` (propiedad de `.github/workflows/**` y `ControlCambios/**`).
5. Addendum de cobertura en `informes/VEREDICTO-HU-12.md` con la medición final.
6. `VEREDICTO-CIERRE-HU-12.md`, PR y reporte al humano.

## 5. Criterios de aceptación (medibles)

| # | Criterio | Evidencia requerida |
|---|---|---|
| `CA-1` | Cobertura agregada de los 5 objetivos ≥ 85% | Salida `term-missing` del run autoritativo |
| `CA-2` | `pytest -q` completo en verde con el nuevo `--cov` (mismo número de tests, sin regresiones) | Salida local + CI |
| `CA-3` | `requirements-dev.txt` incluye `pytest-cov` y el CI falla si baja de 85% | Diff + job de CI |
| `CA-4` | Los 3 documentos de estado dicen la verdad verificable | Diff con `archivo:línea` |
| `CA-5` | #16/#17/#19/#18/#20/#21/#22 mergeados con CI verde; #15 cerrado con causa documentada | `gh pr list --state merged` / `--state closed` |
| `CA-6` | Cada rol tocó solo sus rutas | `git log --name-only` por prefijo |

## 6. Fuera de alcance

- `SECURITY-REPORT.md` y `accesos_user.txt` (**no tocar**; el segundo huele a credenciales en texto plano, ver §8 de `AGENTS.md` — queda para decisión humana).
- Upgrade efectivo de React 19 (se propone, no se ejecuta).
- Cualquier cambio de alcance funcional de HU-12.

## 7. Coordinación

- Un solo `pytest` a la vez (`L-3`). Antes de lanzar uno, verificar que no haya otro corriendo.
- Toda duda que la spec no responda se **escala al LEAD**; no se resuelve por mensaje directo entre TESTER y DEV.
- Entrega con: `herdr agent prompt lead "ENTREGA TESTER: …"` / `"ENTREGA DEV: …"`.
- Lo decidido durante el ciclo se escribe aquí (nueva versión + changelog), no en el chat.

## 8. Changelog

| Versión | Fecha | Cambio | Autor |
|---|---|---|---|
| `v1.0` | `2026-12-15` | Creación. Gate humano cerrado: `D-1`, `D-2`, `D-3`. Decisiones técnicas `L-1..L-5`. | LEAD |
