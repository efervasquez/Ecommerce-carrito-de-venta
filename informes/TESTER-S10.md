# Informe TESTER — S-10 ronda 1 (tests de abuso S-01 y S-04)

- **Rol:** TESTER · **Ronda:** 1 de tests de abuso (S-10 restante)
- **Spec:** `SECURITY-REPORT.md` (pase 2, 11/12/2026): S-01 (verificación sugerida, línea 69), S-04 (línea 135) y S-10 (líneas 203-213).
- **Rama:** `security/fix-s01-s04` · **Fix del DEV:** commits `0325100` (S-01), `f1ddd25` (S-04), `31f36d0` (A7 OPCIÓN A), informe `92a9334`.
- **Decisión humana A7 (orquestador):** OPCIÓN A — `JWT_SECRET` fail-closed en **todos** los entornos; valor histórico rechazado en todos lados; ≥32 bytes. `.env.example`/CI proveen el valor de ejemplo.
- **Decisiones del LEAD:** B1 = **403** textual (`SECURITY-REPORT.md:135`); B4/B5 se aserta por **efecto** (el pago no se confirma / se confirma), sin inventar código HTTP.

## Resultado final

- **Suite completa backend:** `506 passed, 16 skipped`.
- **Gate de cobertura (idéntico a `ci.yml:80`):** `99.34%` agregado (umbral `--cov-fail-under=85` **alcanzado**).

| Módulo | Cobertura |
|---|---|
| `src/core/rbac.py` | 100% |
| `src/core/rate_limit.py` | 96% (55-56, 69) |
| `src/modules/auth/*` | 94-100% (security 94%: 38-39; router 98%: 32) |
| `src/modules/pagos/*` | 95-100% (router 95%: 67-68) |
| `src/modules/usuarios/*` | 100% |
| **TOTAL** | **99.34%** |

## Tabla caso de la spec → prueba

Archivos nuevos en `backend/tests/` (ruta del TESTER).

### Bloque A — S-01 (`test_s10_abuso_jwt_secret.py`)

| # | Caso (spec) | Prueba | Resultado |
|---|---|---|---|
| A1 | producción + `JWT_SECRET` ausente → excepción | `test_a1_produccion_sin_jwt_secret_lanza_excepcion_al_arrancar` | ✅ |
| A2 | producción + vacío → excepción | `test_a2_produccion_con_jwt_secret_vacio_lanza_excepcion_al_arrancar` | ✅ |
| A3 | producción + valor histórico → excepción | `test_a3_produccion_con_jwt_secret_historico_lanza_excepcion_al_arrancar` | ✅ |
| A4 | producción + <32 bytes → excepción | `test_a4_produccion_con_jwt_secret_menor_a_32_bytes_lanza_excepcion` | ✅ |
| A5 | producción + ≥32 bytes → arranca (control) | `test_a5_produccion_con_jwt_secret_fuerte_arranca` | ✅ |
| A6 | token firmado con el default → 401 | `test_a6_token_firmado_con_el_default_es_rechazado_en_produccion` | ✅ |
| A7 | development: ausente → excepción (decisión OPCIÓN A) | `test_a7_development_sin_jwt_secret_lanza_excepcion_al_arrancar` | ✅ |
| A7 | development: vacío → excepción | `test_a7_development_con_jwt_secret_vacio_lanza_excepcion_al_arrancar` | ✅ |
| A7 | development: histórico → excepción | `test_a7_development_con_jwt_secret_historico_lanza_excepcion_al_arrancar` | ✅ |
| A7 | development: <32 bytes → excepción | `test_a7_development_con_jwt_secret_menor_a_32_bytes_lanza_excepcion` | ✅ |
| A7 | development: ≥32 bytes → arranca (control) | `test_a7_development_con_jwt_secret_fuerte_arranca` | ✅ |
| A1/A7 | control de causalidad del chdir | `test_a1_a7_control_arranque_ok_con_secret_fuerte_sin_env_local` | ✅ |

**Nota (artefacto de prueba, no hallazgo):** `backend/.env` local define `JWT_SECRET` (64 bytes). Para modelar "secreto ausente de TODAS las fuentes", A1/A7a cambian el `cwd` a un directorio vacío (`monkeypatch.chdir(tmp_path)`) de modo que pydantic no cargue el `.env`; el control `test_a1_a7_control_...` prueba la causalidad (mismo `chdir`, secreto fuerte → arranca).

### Bloque B — S-04 (`test_s10_abuso_sandbox_pagos.py`)

| # | Caso (spec) | Prueba | Resultado |
|---|---|---|---|
| B0 | nombre no negociable `whsec_test` | `test_b0_secreto_de_prueba_del_webhook_es_whsec_test` | ✅ |
| B1 | sandbox-confirmar sin bandera → 403 | `test_b1_..._retorna_403_y_no_confirma[bandera_ausente]` y `[bandera_false]` | ✅ |
| B2 | con bandera + development → funciona | `test_b2_sandbox_confirmar_con_bandera_en_development_funciona` | ✅ |
| B3 | con bandera + producción → 403 (Guard KAN-33) | `test_b3_sandbox_confirmar_con_bandera_en_produccion_retorna_403` | ✅ |
| B4 | webhook `whsec_test` sin bandera → no confirma (efecto) | `test_b4_webhook_whsec_test_sin_bandera_no_confirma_el_pago` | ✅ |
| B5 | webhook `whsec_test` con bandera → confirma (efecto) | `test_b5_webhook_whsec_test_con_bandera_confirma_el_pago` | ✅ |
| B6 | prefijo inválido con bandera → 400 (no-regresión) | `test_b6_prefijo_invalido_con_bandera_retorna_400` | ✅ |

## C1 — Ajustes a pruebas existentes (exigidos por la behavior nueva, justificados desde la spec)

Todos en `backend/tests/**` (ruta del TESTER). Cada ajuste responde a la eliminación del default (`S-01`/`A7`) o al gating explícito `SANDBOX_PAGOS` (`S-04`).

| Archivo | Cambio | Justificación (spec) |
|---|---|---|
| `test_hu12_gate_rbac_gateway.py` | `_TEST_SECRET = get_settings().jwt_secret`; `_token`/`_expired_token` y los 3 `jwt.encode` inline firman con `_TEST_SECRET` en vez del literal `insecure-dev-secret-cambiar-en-produccion`. | S-01 "eliminar el default" + A7: ya no existe default; un token debe firmarse con el secreto efectivo del entorno (≥32 bytes). |
| `test_hu12_gate_rbac_gateway.py` | fixture `stripe_settings`: `sandbox_pagos=True`. | S-04: el fallback `whsec_test` exige la bandera; el test de fallback (`secret_vacio_en_no_produccion`) describe ese camino habilitado. |
| `test_kan33_pagos_sandbox.py` | `_build_app`: `monkeypatch.setenv("SANDBOX_PAGOS", "true")`. | S-04: los flujos sandbox de KAN-33 solo están habilitados con la bandera; sin ella, `sandbox-confirmar`/webhook se cierran (403). Los escenarios "sin bandera" los cubre `test_s10_abuso_sandbox_pagos.py`. |
| `test_hu12_gate_pagos_service.py` | fixture `settings`: `sandbox_pagos=True`. | S-04: `confirmar_sandbox` exige la bandera; los casos fail-closed (producción/clave real/sin bandera) se cubren en tests dedicados. |
| `conftest.py` | `default_env`: `SANDBOX_PAGOS=true`. | S-04: el entorno de pruebas habilita el sandbox para los flujos de confirmación de HU-07/08/09/11 (que usan `app`→`default_env`). |

## Cómo se corren

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q --color=no ^
  --cov=src.core.rbac --cov=src.core.rate_limit ^
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos ^
  --cov-report=term-missing --cov-fail-under=85
```

Regla de 1 solo pytest respetada: verifiqué procesos antes de cada corrida (sin corridas del DEV en curso).

## No verificables / pendientes

- Ninguno. Todos los casos de S-01/S-04 de la ronda se verifican desde la interfaz observable (arranque de la app y rutas HTTP).

## Trazabilidad de la ronda

1. Plan enviado al LEAD y aprobado (preguntas resueltas: B1=403, A7=OPCIÓN A, misma rama).
2. Escalación A7: tras ver los commits locales del DEV (`0325100`, solo-producción) detecté 4 rojos "DID NOT RAISE" en development y lo **escalé sin juzgar**; el LEAD arbitró (código apartado, devuelto al DEV) → `31f36d0` cerró A7.
3. Primeras corridas pre-fix: 8 verdes (evidencia de que las pruebas no son vacías) + 7 rojas (vectores S-01/S-04 aún sin fix, marcadas "ROJA PRE-FIX esperada").
4. Post-fix: re-corrida completa **22/22** en A+B; C1 ajustado y verificado (**49/49** y **208/208** en los archivos afectados); suite completa **506 passed, 16 skipped** con gate **99.34%**.
