# Veredicto — Ronda 1 de fixes de seguridad (S-01 / S-04)

- **Rol:** LEAD · **Fecha:** 19/12/2026
- **Tipo de tarea:** fix (remediación de seguridad) — spec base `SECURITY-REPORT.md` (pase 2, 11/12/2026): S-01 (línea 68), S-04 (líneas 134-135), S-10 (líneas 203-213), más las decisiones humanas:
  - **A7 — OPCIÓN A** (18/12/2026): `JWT_SECRET` fail-closed en **todos** los entornos (requerido, ≥32 bytes, valor histórico rechazado en todos lados; `.env.example`/CI proveen valor de ejemplo).
  - **B1 = 403** textual (`SECURITY-REPORT.md:135`); B4/B5 se asertan por **efecto** (no se confirma / se confirma), sin inventar código HTTP.
- **Rama:** `security/fix-s01-s04` (desde `main` @ `be7b2ca`), pusheada.
- **Entregas:** ENTREGA DEV (`informes/DEV-S01-S04.md`, tip `92a9334`) + ENTREGA TESTER (`informes/TESTER-S10.md`, `7e4bc81`).

## Resultado

**APROBADO en verde.** Suite completa independiente (corrida por el LEAD, no fiado del informe):
`506 passed, 16 skipped` · cobertura **99.34%** agregado (umbral `--cov-fail-under=85` alcanzado).

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| S-01: producción + `JWT_SECRET` ausente → excepción | `test_a1_produccion_sin_jwt_secret_lanza_excepcion_al_arrancar` | 🟢 |
| S-01: producción + vacío → excepción | `test_a2_produccion_con_jwt_secret_vacio_lanza_excepcion_al_arrancar` | 🟢 |
| S-01: producción + valor histórico → excepción | `test_a3_produccion_con_jwt_secret_historico_lanza_excepcion_al_arrancar` | 🟢 |
| S-01: producción + <32 bytes → excepción | `test_a4_produccion_con_jwt_secret_menor_a_32_bytes_lanza_excepcion` | 🟢 |
| S-01: producción + ≥32 bytes → arranca (control) | `test_a5_produccion_con_jwt_secret_fuerte_arranca` | 🟢 |
| S-01: token firmado con el default → 401 | `test_a6_token_firmado_con_el_default_es_rechazado_en_produccion` | 🟢 |
| A7 (OPCIÓN A): development ausente/vacío/histórico/<32B → excepción; ≥32B arranca | `test_a7_development_*` (5) | 🟢 |
| A1/A7 causalidad del `chdir` (no cargar `.env` local) | `test_a1_a7_control_arranque_ok_con_secret_fuerte_sin_env_local` | 🟢 |
| S-04: nombre no negociable `whsec_test` | `test_b0_secreto_de_prueba_del_webhook_es_whsec_test` | 🟢 |
| S-04: sandbox-confirmar sin bandera → 403 (ausente y `false`) | `test_b1_..._retorna_403_y_no_confirma[bandera_ausente]` / `[bandera_false]` | 🟢 |
| S-04: con bandera + development → funciona | `test_b2_sandbox_confirmar_con_bandera_en_development_funciona` | 🟢 |
| S-04: con bandera + producción → 403 (Guard KAN-33) | `test_b3_sandbox_confirmar_con_bandera_en_produccion_retorna_403` | 🟢 |
| S-04: webhook `whsec_test` sin bandera → no confirma (efecto) | `test_b4_webhook_whsec_test_sin_bandera_no_confirma_el_pago` | 🟢 |
| S-04: webhook `whsec_test` con bandera → confirma (efecto) | `test_b5_webhook_whsec_test_con_bandera_confirma_el_pago` | 🟢 |
| S-04: prefijo inválido con bandera → 400 (no-regresión) | `test_b6_prefijo_invalido_con_bandera_retorna_400` | 🟢 |
| S-10: gate de cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **99.34%** | 🟢 |

Cobertura por módulo (corrida LEAD): `rbac` 100%, `rate_limit` 96%, `usuarios` 100%, `auth` 94-100%, `pagos` 95-100%.

## Propiedad de rutas — sin hallazgos

`git log main..HEAD --name-only` agrupado por prefijo:

- `[TESTER]` → `backend/tests/**`, `informes/TESTER-*.md` ✅
- `[DEV]` → `backend/src/config.py`, `backend/src/modules/pagos/{gateway,service}.py`, `backend/.env.example`, `.github/workflows/ci.yml`, `informes/DEV-S01-S04.md` ✅
- `[LEAD]` → `PRD.md`, `SECURITY-REPORT.md`, `adrs/0016`, `adrs/0019`, `README.md` ✅

Ningún archivo fuera de ruta ni commit sin prefijo.

## Arbitrajes

- **A7 (vuelta 1):** el TESTER detectó 4 rojos `DID NOT RAISE` en development (fix del DEV `0325100` era solo-producción, contra la decisión humana OPCIÓN A). **Se apartó el código** → devuelto al DEV con el caso exacto → cerrado en `31f36d0`. No hubo segunda vuelta.

## Trampas / vacíos

- **Sin trampas:** los rojos pre-fix (8 verdes / 7 rojas) y el `DID NOT RAISE` de A7 prueban que las pruebas asertan causa real, no vacío.
- **C1** (ajustes a `test_hu12_gate_*`, `test_kan33_*`, `conftest.py`) cada uno justificado desde la spec (eliminación del default → firmar con el secreto efectivo; gating `SANDBOX_PAGOS` → habilitar la bandera donde el caso lo pide). No hubo pruebas modificadas entre vueltas sin justificación.

## NO VERIFICADO y fuera del alcance de la ronda (transparencia, no rojo)

- **S-04 (resto de la remediación recomendada) quedó fuera del alcance de esta ronda** (el encargo fijó la bandera `SANDBOX_PAGOS`): (1) arranque fallido en producción si faltan claves de Stripe; (2) comprobar `amount`/`currency` del evento contra `Pago`; (3) decidir el camino a Stripe.js real (stubs permanentes). Se registran como **pendientes de una ronda siguiente**.
- **S-01 (despliegue):** rotar el secreto en el servidor si se usó el histórico, y documentar en el runbook que `JWT_SECRET` se define como variable de entorno del sistema fuera de la raíz web (sin ella, IIS no levanta la app). Acciones de despliegue, no de código — documentadas por el DEV (§6 de su informe).
- **Artefactos generados sin trackear:** `backend/uploads/` (y `backend/.coverage` durante la corrida) no entran al PR; queda pendiente el ítem **S-14** (añadir `uploads/` a `.gitignore`) para una ronda de higiene de configuración.

## Desenlace

Ronda 1 **APROBADA**. Listo para PR `security/fix-s01-s04 → main` con esta matriz en la descripción. No se mergea ni se hace push a `main` (competencia humana).
