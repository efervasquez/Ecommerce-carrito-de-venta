# Plan de tests de abuso — S-10 ronda 1 (S-01 + S-04)

- **Rol:** TESTER · **Ronda:** 1 de tests de abuso (S-10 restante)
- **Spec base:** `SECURITY-REPORT.md` (pase 2, 11/12/2026): S-01 (verificación sugerida, línea 69), S-04 (verificación sugerida, línea 135) y S-10 (líneas 203-213).
- **Rutas del TESTER:** `backend/tests/**`, `frontend/tests/**` (esta ronda es backend).
- **Fix bajo prueba (DEV):** rama `security/fix-s01-s04` — S-01 (`JWT_SECRET` sin default, arranque fail-closed, min 32 bytes) y S-04 (bandera explícita `SANDBOX_PAGOS=true` para el fallback `whsec_test` y para `POST /pagos/{id}/sandbox-confirmar`).
- **Principio:** pruebas de caja negra contra la interfaz observable (arranque de la app + rutas HTTP). No miro el código del DEV; los nombres se verifican textualmente como los fije la spec/ENTREGA DEV.
- **Estado en el momento de redactar el plan:** no hay ninguna corrida de pytest en la máquina (solo `uvicorn` de DEV en 127.0.0.1:8000). Regla de un solo pytest a la vez: antes de cada corrida verifico que no haya un pytest del DEV en curso; si lo hay, espero y aviso al LEAD.

## Bloque A — S-01: `JWT_SECRET` fail-closed en arranque

Interfaz observable: el arranque de la aplicación (carga de `Settings` / app factory) bajo `APP_ENV=production`, y el rechazo HTTP de un token firmado con el valor histórico.

| # | Caso de la spec | Given (estado) | When (interfaz observable) | Then (spec) |
|---|---|---|---|---|
| A1 | S-01: fallar arranque si falta el secreto | `APP_ENV=production`, `JWT_SECRET` ausente | Arrancar la app / cargar Settings | Lanza excepción (arranque fallido) |
| A2 | S-01: fallar si está vacío | `APP_ENV=production`, `JWT_SECRET=""` | Arrancar | Lanza excepción |
| A3 | S-01: rechazar el valor histórico | `APP_ENV=production`, `JWT_SECRET=insecure-dev-secret-cambiar-en-produccion` | Arrancar | Lanza excepción |
| A4 | S-01: longitud mínima ≥32 bytes | `APP_ENV=production`, secreto de 31 bytes | Arrancar | Lanza excepción |
| A5 | S-01: control positivo | `APP_ENV=production`, secreto fuerte ≥32 bytes | Arrancar | Arranca sin excepción |
| A6 | S-01: token con el default rechazado | App en producción con secreto fuerte de test | `GET` autenticada con Bearer firmado con `insecure-dev-secret-cambiar-en-produccion` | 401 (rechazado), texto de error según spec |

## Bloque B — S-04: `SANDBOX_PAGOS` explícito (fail-closed)

Interfaz observable: `POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar` y `POST` de webhook con firma HMAC.

| # | Caso de la spec | Given | When | Then (spec) |
|---|---|---|---|---|
| B1 | S-04: endpoint sin bandera | `APP_ENV=development`, `SANDBOX_PAGOS` ausente/false | `POST /pagos/{id}/sandbox-confirmar {"resultado":"aprobado"}` | Fail-closed: **403** (código exacto por confirmar, ver abajo) |
| B2 | S-04: con bandera funciona | `SANDBOX_PAGOS=true`, `APP_ENV=development` | Mismo `POST` sobre `pi_test_` propio | Éxito (camino KAN-33 conservado) |
| B3 | S-04: producción sigue bloqueada | `SANDBOX_PAGOS=true`, `APP_ENV=production` | Mismo `POST` | 403 (comportamiento KAN-33 que no cambia) |
| B4 | S-04: webhook `whsec_test` sin bandera | `SANDBOX_PAGOS` ausente/false, sin `STRIPE_WEBHOOK_SECRET` | Webhook firmado con `whsec_test` válido | Rechazado (no confirma el pago) |
| B5 | S-04: webhook `whsec_test` con bandera | `SANDBOX_PAGOS=true`, `APP_ENV=development` | Webhook firmado con `whsec_test` válido | Aceptado (KAN-33 conservado) |
| B6 | No-regresión KAN-33 | Bandera activa | Intento con prefijo distinto de `pi_test_` | 400 (se conserva) |

## Bloque C — No-regresión y gate de cobertura (S-10)

| # | Caso | Acción |
|---|---|---|
| C1 | Suite existente verde | Correr `backend/tests/` completo; especialmente `test_hu12_gate_rbac_gateway.py`, cuyos helpers `_token` (línea 60) y `_expired_token` (línea 76) firman con el default. **Ajuste solo si la nueva behavior lo exige** (p. ej. si el default deja de existir como secreto efectivo); cada ajuste se documenta en `informes/TESTER-S10.md` con su justificación desde la spec. Si la spec nueva no lo exige, la prueba queda intacta. |
| C2 | Gate de CI (§7 / S-10) | Misma corrida que `ci.yml:80`: `pytest -q --color=no --cov=src.core.rbac --cov=src.core.rate_limit --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos --cov-report=term-missing --cov-fail-under=85`. Reporto el % agregado y por módulo. |
| C3 | Un solo pytest a la vez | Antes de cada corrida verifico procesos; si el DEV tiene un pytest en curso, espero y aviso al LEAD antes de correr. |

## Entregables

1. Archivos nuevos de abuso en `backend/tests/` (nombres `test_s10_abuso_*.py`), commiteados solo en mis rutas con prefijo `[TESTER]`.
2. `informes/TESTER-S10.md`: tabla caso de la spec → prueba, cómo se corren, salida de la corrida, cobertura, ajustes de C1 y pendientes `NO VERIFICADO`.
3. Aviso `ENTREGA TESTER` al LEAD con copia al orquestador.

## Preguntas abiertas (antes de escribir las pruebas)

1. **Código exacto de B1:** el encargo dice "403/503". La verificación es textual: necesito que la spec/ENTREGA DEV fije **uno** (¿403 o 503?). Si DEV aún no lo ha fijado, pregunto al LEAD y espero; no acepto "uno de los dos" en la prueba.
2. **A7 — `JWT_SECRET` en `APP_ENV=development` sin variable:** la spec solo define el fail-closed en producción ("fallar el arranque si `APP_ENV=production`…"). ¿En development con el default eliminado arranca con otro mecanismo, exige secreto igual, o queda fuera de esta ronda? No elijo: espero confirmación.
3. **Rama del TESTER:** ¿commito en la misma `security/fix-s01-s04` o en rama paralela (p. ej. `security/s10-tests-abuso`)?
