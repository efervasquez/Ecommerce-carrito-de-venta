# VEREDICTO — Cierre de HU-12 (cobertura `§7`, docs de estado y Dependabot `#15`–`#22`)

**Unidad de trabajo:** `HU-12` — cierre de sus 3 puntos abiertos
**Spec aplicada:** `contratos/CONTRATO-CIERRE-HU-12.md` (**`v1.0`**, Gate Humano `2026-12-15`)
**Rama:** `feat/hu-12-gate-cobertura` → `main` (**PR #27**)
**Árbitro:** `LEAD`
**Veredicto final:** 🟢 **APROBADO**
**Fecha:** `2026-12-16`

---

## 1. Decisiones aplicadas (spec en la mano)

| ID | Tipo | Decisión | Origen |
|---|---|---|---|
| `D-1` | Humana | Aplicar los 3 cambios documentales de estado (`HUs/HU-12` → `Completado`, `ControlCambios/Cambio-01` → formalizada/cumplido) | Gate humano `2026-12-15`, commit `5a3ee82` |
| `D-2` | Humana | Dependabot secuencial `#16 → #17 → #19 → #18 → #20 → #21 → #22`; cerrar `#15` | Gate humano `2026-12-15` |
| `D-3` | Humana | `.github/workflows/**` → `DEV`; `ControlCambios/**` → `LEAD` (aplicado en `AGENTS.md` en este commit de cierre) | Aprobación humana `2026-12-15` |
| `A` | Humana | **`AGENTS.md §7` se exige como TOTAL AGREGADO `≥ 85%` de los 5 objetivos, NO por módulo** | Decisión humana `2026-12-15` |
| `accesos_user.txt` | Humana | **Riesgo aceptado (`§8`)**: sin trackear → ahora **ignorado explícitamente** en `.gitignore:18`; no se borra ni se mueve | Decisión humana `2026-12-16` |
| `L-1..L-5` | LEAD | Medición autoritativa = suite completa en CI; gate sobre total agregado; un solo `pytest` a la vez; `--cov-data-file` fresco; merges ejecuta el LEAD | `CONTRATO-CIERRE-HU-12.md v1.0` |

---

## 2. Resumen de ejecución de verificaciones (gate en CI)

| Gate / Suite | Evidencia | Resultado |
|---|---|---|
| **Cobertura `≥85%` agregada (5 objetivos)** | PR #27, run `49968339339`, commit `327b3c5`: `Required test coverage of 85% reached. Total coverage: 98.00%` | 🟢 **98.00%** (1301 stmts, 26 miss) |
| **Backend Pytest + SAST + pip-audit** | Mismo run: **485 passed / 0 failed / 15 skipped**, bandit sin hallazgos bloqueantes | 🟢 |
| **Frontend Vitest + Typecheck + Build + npm audit** | Mismo run: **249 passed** (incluye `BackofficeUsuarios` estabilizado) | 🟢 |
| **CI de `main` tras cada merge Dependabot** | Runs `49665153933`, `49665360331`, `49669459393`, `49670588641`, `49671490339`, `49674603808`, `49676167257` | 🟢 7/7 SUCCESS |

### 2.1 Desglose por módulo (CI, Python 3.12, corrida fresca)

| Objetivo | Antes (73.25%) | Después | Miss restantes |
|---|---|---|---|
| `src/core/rbac.py` | 76% | **100%** | — |
| `src/core/rate_limit.py` | 93% | **93%** | `46-47, 55-56, 69` |
| `modules/usuarios` (`service` 52% / `repository` 90%) | — | **100% / 90%** | `repository` 3 |
| `modules/auth` (`service` 56% / `repository` 84% / `router` 88%) | — | **100% / 84% / 88%** | `repository` 9, `router` 5 |
| `modules/pagos` (`service` 47% / `gateway` 77% / `router` 95%) | — | **100% / 100% / 95%** | `router` 2 |
| **TOTAL agregado** | **73.25%** (348 miss) | **98.00%** (26 miss) | 322 sentencias cubiertas |

---

## 3. Registro de arbitrajes

| Vuelta | Destinatario | Causa raíz verificada contra la spec | Resolución | Resultado |
|---|---|---|---|---|
| **Vuelta 1** | **LEAD (spec)** | `--cov=src/core/rbac.py` (forma de archivo) produjo `CoverageWarning: module-not-imported`: el primer gate (71.83%) **no medía `rbac` ni `rate_limit`**; la forma de la spec (`L-1`) era defectuosa | DEV corrigió `ci.yml` a forma de módulo (`--cov=src.core.rbac` …) en `469e9bf` | 🟢 Resuelto |
| **Vuelta 1** | **TESTER (medición local)** | La entrega local de 86% no era admisible: Python 3.15 local vs 3.12 CI, `backend/.coverage` acumulado (inflaba), 101 fallos locales RabbitMQ y conteos de sentencias imposibles (`usuarios/schemas.py` 14 vs 38 reales) | TESTER re-midió en CI con `--cov-data-file` fresco: **73.25%** autoritativo; después cerró el hueco con 152 pruebas unitarias mockeadas (`b693b48`) | 🟢 Resuelto |
| **Vuelta 1** | **TESTER (flaky frontend)** | `BackofficeUsuarios.test.tsx` fallaba intermitente con `role "columnheader"` (FAIL en `49671142462` y `49674989815`, PASS en reruns y en `main`) | `findAllByRole` asíncrono con timeout 5000 ms, aserción intacta (`327b3c5`); 3/3 local + CI verde | 🟢 Resuelto |

---

## 4. Dependabot `#15`–`#22` (decisión `D-2`)

| PR | Contenido | Acción | Evidencia |
|---|---|---|---|
| `#16`, `#17`, `#19` | GitHub Actions 4 → 7 | Mergeado secuencialmente | CI `main` SUCCESS |
| `#18` | `jsdom` 31 | Mergeado | run `49670588641` SUCCESS |
| `#20` | `@types/node` 26 | Mergeado | run `49671490339` SUCCESS |
| `#21` | `zustand` 5 | Mergeado | run `49674603808` SUCCESS |
| `#22` | `vite` 8 | Mergeado | run `49676167257` SUCCESS |
| `#15` | `react` 19 (grupo incompleto) | **Cerrado** con causa `ERESOLVE` documentada (React 19 exige subir `react`, `react-dom`, `@types/react`, `@types/react-dom` en bloque) y plan de upgrade coordinado en rama propia | Comentario en PR `#15` |

---

## 5. Propiedad de rutas y disciplina de commits (cierre)

| Commit | Prefijo | Rol | Archivos tocados | Cumple `AGENTS.md` + Contrato |
|---|---|---|---|---|
| `5a3ee82` | `[LEAD]` | LEAD | `HUs/HU-12-*.md`, `ControlCambios/Cambio-01_*.md`, `contratos/CONTRATO-CIERRE-HU-12.md` | ✅ Sí (`D-1`) |
| `a573892`, `bf3a676`, `e937615`, `469e9bf`, `ff948a7`, `27f11a6`, `6998f1c` | `[DEV]` | DEV | `backend/requirements-dev.txt`, `.github/workflows/ci.yml`, `informes/DEV-CIERRE-HU-12.md` | ✅ Sí (rutas DEV: `.github/workflows/**` según `D-3`) |
| `b693b48`, `327b3c5` | `[TESTER]` | TESTER | `backend/tests/test_hu12_gate_{pagos_service,auth_service,usuarios_service,rbac_gateway}.py`, `frontend/tests/BackofficeUsuarios.test.tsx` | ✅ Sí |
| (commit de cierre) | `[LEAD]` | LEAD | `informes/VEREDICTO-CIERRE-HU-12.md`, `AGENTS.md` (diff de rutas `D-3`), `.gitignore:18`, addendum `informes/VEREDICTO-HU-12.md` | ✅ Sí |

- **Rutas ajenas:** ningún rol tocó rutas de otro; `SECURITY-REPORT.md` y `accesos_user.txt` permanecieron sin trackear (`accesos_user.txt` ahora con `.gitignore`).
- **Disciplina de pytest:** un solo `pytest` a la vez; `--cov-data-file` fresco (`L-4`).

---

## 6. Matriz de trazabilidad (puntos abiertos de HU-12)

| Punto abierto | Evidencia | Resultado |
|---|---|---|
| **Cobertura `≥85%` (`AGENTS.md §7`)** — decisión humana `A` (agregado) | Gate `--cov-fail-under=85` en `ci.yml` (`e937615` + fix `469e9bf`); run `49968339339` → **98.00%** agregado, 485 passed, 0 failed; 152 pruebas nuevas del TESTER solo en `backend/tests/**` | 🟢 |
| **Docs de estado históricos** (`D-1`) | `5a3ee82`: `HUs/HU-12:5` → `Completado`; `ControlCambios/Cambio-01:6` → ✅ Formalizada; `:155` → ✅ Cumplido | 🟢 |
| **Dependabot `#15`–`#22`** (`D-2`) | §4 de este veredicto: 7 merges con CI verde + cierre documentado de `#15` | 🟢 |
| **Propiedad de rutas en `AGENTS.md`** (`D-3`) | Diff en el commit de cierre de este PR (`.github/workflows/**` → DEV, `ControlCambios/**` → LEAD) | 🟢 |
| **`accesos_user.txt` (riesgo aceptado `§8`)** | `.gitignore:18` (`git check-ignore` verificado); archivo intacto | 🟢 *(riesgo aceptado por el humano)* |

---

## 7. `NO VERIFICADO` / salvedades

1. **RabbitMQ en vivo (`email.auth`):** 15 `SKIPPED` en CI y 101 fallos locales `AMQPConnectionError` (broker `5672` ausente) — sin hallazgos de producción; queda para la validación en entorno con broker (mismo criterio del `VEREDICTO-HU-12.md` §5.1).
2. **`SECURITY-REPORT.md`:** sigue sin trackear y sin ignorar; el humano decidirá si también se ignora (consulta abierta del orquestador).
3. **`rate_limit` 93%, `auth/repository` 84%, `auth/router` 88%, `pagos/router` 95%, `usuarios/repository` 90%:** por debajo de 85% solo en el caso hipotético de exigencia **por módulo**, descartado por la decisión humana `A`; el gate agregado está en 98%.
