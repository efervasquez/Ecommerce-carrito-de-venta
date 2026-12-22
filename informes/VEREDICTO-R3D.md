# Veredicto — Ronda 3 Lote D (S-04 resto · amount/currency + claves Stripe en producción)

- **Rol:** LEAD · **Fecha:** 22/12/2026
- **Tipo de tarea:** feature (fix de seguridad, con no-regresión).
- **Spec:** `contratos/CONTRATO-R3D-S04-resto.md` **v1** (Decisión 1 FAIL-CLOSED y Decisión 2 mensajes, aprobadas 22/12/2026).
- **Rama:** `security/fix-r3d` (desde `origin/main`).
- **Entregas:** ENTREGA DEV (`informes/DEV-R3D.md`, `5946f9e`) + ENTREGA TESTER (`informes/TESTER-R3D.md`, `57c039c`).

## Resultado

**APROBADO en verde.** Verificación independiente (corrida por el LEAD): `574 passed, 17 skipped` (0 failed) · cobertura **98.50%** (umbral 85 alcanzado).

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| D1 — `amount` ausente → no confirma (`200 {procesado:false}`, estado `procesando`) | `test_d1_amount_ausente_no_confirma` | 🟢 |
| D2 — `amount` no coincide (−100/+100 centavos) → no confirma | `test_d2_..._[un_pen_menos/un_pen_mas]` | 🟢 2/2 |
| D3 — `currency` ausente/`usd` → no confirma | `test_d3_..._[currency_ausente/currency_distinta]` | 🟢 2/2 |
| D4 — `amount`/`currency` correctos (`pen`/`PEN`) → confirma + pedido `BL-\d+` | `test_d4_..._[minusculas/mayusculas]` | 🟢 2/2 |
| D5 — no-regresión sandbox-confirmar | `test_d5_sandbox_confirmar_sigue_funcionando` | 🟢 |
| D6 — `STRIPE_SECRET_KEY` inválida en prod → arranque falla (mensaje Decisión 2) | `test_d6_..._[ausente/vacia/placeholder]` | 🟢 3/3 |
| D7 — `STRIPE_WEBHOOK_SECRET` ídem | `test_d7_..._[ausente/vacia/placeholder]` | 🟢 3/3 |
| D8 — control prod con claves válidas → arranca | `test_d8_produccion_con_claves_stripe_reales_arranca` | 🟢 |
| D9 — dev con claves vacías → arranca (no-regresión) | `test_d9_development_con_claves_vacias_arranca` | 🟢 |
| Gate cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **98.50%** | 🟢 |

## Propiedad de rutas — sin hallazgos

`git log origin/main..HEAD --name-only` agrupado por prefijo:

- `[LEAD]` → `contratos/CONTRATO-R3D-S04-resto.md` ✅
- `[DEV]` → `backend/.env.example`, `backend/src/config.py`, `backend/src/modules/pagos/{router,service}.py`, `informes/DEV-R3D.md` ✅
- `[TESTER]` → `backend/tests/**` (nuevo + 13 archivos C1), `informes/TESTER-R3D.md` ✅

Ningún archivo fuera de ruta. El DEV no tocó `backend/tests` ni `vite.config.ts`.

## Arbitrajes

- **Ningún rojo de spec.** El único rojo intermedio (47 tests con `amount:2400` fijo) fue **mantenimiento de fixtures** por el propio fail-closed — el TESTER lo corrigió pasando el monto real del checkout, sin aflojar ninguna aserción. No es violación de spec ni del DEV.

## C1 (13 archivos) — mantenimiento legítimo, sin aflojamiento

El contrato estimó 2 archivos; el impacto real fue 13 por el fail-closed de arranque (claves Stripe) y el fail-closed de webhook (amount/currency reales). Cada ajuste completa los datos que el flujo real de Stripe siempre envía; ninguna aserción se debilitó. Verificado por diff y por la suite en verde.

## No verificables / notas

- **Push Protection**: los literales `sk_live_`/`whsec_` de prueba se reemplazaron por valores neutros (`r3d-valid-…`); anotado como gotcha.
- **Stripe.js real** (stubs en `vite.config.ts`): fuera de este lote — decisión de producto/go-live.

## Desenlace

Ronda 3 Lote D **APROBADA**. Con esto, **el resto de S-04 queda cerrado en código**. Listo para PR `security/fix-r3d → main` con esta matriz. No se mergea ni se hace push a `main` (competencia humana).
