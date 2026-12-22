# Informe TESTER — R3D (S-04 resto · webhook amount/currency fail-closed + claves Stripe en producción)

- **Rol:** TESTER · **Ronda:** 3, lote D
- **Spec:** `contratos/CONTRATO-R3D-S04-resto.md` **v1** (Decisión 1 FAIL-CLOSED y Decisión 2 mensajes de arranque, aprobadas 22/12/2026)
- **Rama:** `security/fix-r3d`
- **Fix del DEV:** `5946f9e` (`validar_evento_webhook` en el handler: `amount` centavos `== round(pago.monto*100)` y `currency` case-insensitive; ausencia/no-coincidencia → `200 {recibido:true,procesado:false}` con firma intacta; `validar_stripe_produccion` en `Settings` con los mensajes de la Decisión 2; `sandbox-confirmar` sin pasar por el handler).
- **Commits TESTER:** `7cec4e9` (D1–D9 + C1 en 7 archivos), `403f169` (D6/D7 asertan mensaje aprobado), `00ad91f` (limpieza con credenciales de test), `ca37ff3` (C1 en 6 archivos con webhook firmado).

## Resultado final

- **Suite completa backend:** `574 passed, 17 skipped` (**0 failed**).
- **Gate de cobertura (idéntico a `ci.yml`):** `98.50%` agregado — umbral `--cov-fail-under=85` **alcanzado**.
- **S-04 resto propio (D1–D9):** `16/16` verde (los casos parametrizados suman 16 pruebas).
- **C1 (13 archivos de pruebas tocados):** verdes en aislado y en suite.

| Módulo cubierto | Cobertura |
|---|---|
| `src/core/rbac.py` | 100% |
| `src/core/rate_limit.py` | 92% |
| `src/modules/usuarios/*` | 100% |
| `src/modules/auth/*` | 94–100% |
| `src/modules/pagos/*` | 95–100% |
| **TOTAL** | **98.50%** |

## Tabla caso → prueba

| Caso | Prueba | Resultado |
|---|---|---|
| D1 `amount` **ausente** → no confirma (`200 {recibido:true,procesado:false}`, estado `procesando`, sin pedido) | `test_s10_abuso_s04_resto.py::test_d1_amount_ausente_no_confirma` | ✅ |
| D2 `amount` **no coincide** (−100 / +100 centavos) → no confirma | `test_d2_amount_no_coincide_no_confirma[un_pen_menos/un_pen_mas]` | ✅ 2/2 |
| D3 `currency` **ausente** o `"usd"` → no confirma | `test_d3_currency_ausente_o_distinta_no_confirma[currency_ausente/currency_distinta]` | ✅ 2/2 |
| D4 `amount` correcto + `currency` `"pen"` / `"PEN"` → **confirma** (estado `confirmado`, pedido `BL-\d+`) | `test_d4_amount_y_currency_coinciden_confirma[minusculas/mayusculas]` | ✅ 2/2 |
| D5 No-regresión: `sandbox-confirmar` sigue confirmando con `SANDBOX_PAGOS` | `test_d5_sandbox_confirmar_sigue_funcionando` | ✅ |
| D6 `STRIPE_SECRET_KEY` ausente / vacía / `REEMPLAZAR` en producción → arranque falla con el mensaje de la Decisión 2 | `test_d6_stripe_secret_key_invalida_en_produccion_falla[ausente/vacia/placeholder]` | ✅ 3/3 |
| D7 `STRIPE_WEBHOOK_SECRET` ídem | `test_d7_stripe_webhook_secret_invalida_en_produccion_falla[ausente/vacia/placeholder]` | ✅ 3/3 |
| D8 Control: producción con claves válidas → arranca | `test_d8_produccion_con_claves_stripe_reales_arranca` | ✅ |
| D9 No-regresión: development con claves vacías → arranca | `test_d9_development_con_claves_vacias_arranca` | ✅ |

**Atribución del rojo:** en D1–D3 la firma `Stripe-Signature` es **válida** y `currency`/`amount` correctos salvo el defecto que prueba cada caso, de modo que un rojo solo puede venir del control nuevo y no del verificador de firma. D6/D7 fijan credenciales internas de producción válidas (S-12) para que la excepción sea atribuible a la variable Stripe bajo prueba.

## Nombres no negociables verificados textualmente

| Elemento | Valor verificado |
|---|---|
| Variables de entorno | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Placeholder | prefijo `REEMPLAZAR` |
| Estado de pago confirmado | `confirmado` |
| Respuesta fail-closed | `200 {"recibido":true,"procesado":false}` |
| Comparación de monto | `amount` (centavos) `== int(round(monto*100))` |
| Comparación de moneda | case-insensitive (`pen` == `PEN`) |
| Mensaje de arranque | `«<VAR> no está definido o usa el placeholder REEMPLAZAR: es obligatorio en producción (S-04).»` (aserción tolerante a tildes) |

## C1 — ajustes de mantenimiento en pruebas existentes (rutas del TESTER)

El contrato estimó 2 archivos; el impacto real fue **13**. Causa: (a) todo test que construye app con `APP_ENV=production` ahora necesita claves Stripe válidas, y (b) todo fixture que firma `payment_intent.succeeded` necesita `amount`/`currency` reales del checkout. **Ninguna aserción se aflojó**; solo se completaron los datos que el flujo real de Stripe siempre envía.

| # | Archivo | Ajuste |
|---|---|---|
| 1 | `test_s10_abuso_sandbox_pagos.py` | B3 con claves válidas; `_succeeded_event` lleva `amount`/`currency` reales del checkout (B4/B5) |
| 2 | `test_s10_abuso_s12_credenciales.py` | claves Stripe válidas para que el fallo siga siendo atribuible a S-12 |
| 3 | `test_kan33_pagos_sandbox.py` | `guard_1` (app productiva) con claves válidas |
| 4 | `test_s10_abuso_s02_cookie_guest.py` | `c1_produccion` (flag `Secure`) con claves válidas |
| 5 | `test_s10_abuso_jwt_secret.py` | A1–A5; el control A5 habría fallado por arranque, no por JWT |
| 6 | `test_s10_abuso_guest_cart_secret.py` | control de arranque con claves válidas |
| 7 | `test_s10_abuso_s16_superficie.py` | `s16a` (docs 404 en producción) con claves válidas |
| 8 | `test_hu07_pagos_pedidos.py` | `intent_event(..., monto)` → `amount = round(monto*100)` (8 llamadas) |
| 9 | `test_hu08_despacho.py` | `intent_event(..., monto)` con el monto del checkout |
| 10 | `test_hu09_reclamos.py` | `intent_event(..., monto)` con el monto del checkout |
| 11 | `test_hu11_reportes_backoffice.py` | `intent_event(pi, monto)` con `checkout_body["monto"]` |
| 12 | `test_s10_abuso_s14_archivos.py` | `_intent_event(pi, monto)` con el monto del checkout |
| 13 | `test_hu12_usuarios_rbac.py` | seed `H-09` en `APP_ENV=production` con claves Stripe válidas |

## Historial de corridas

| Paso | Comando | Resultado |
|---|---|---|
| 1 | `pytest tests/test_s10_abuso_s04_resto.py` (1.ª corrida) | 16 passed pero 8 **errores de teardown**: la limpieza leía el `MYSQL_PASSWORD` mutado por D6–D9. Corregido capturando las credenciales de test en el fixture (`00ad91f`). |
| 1b | `pytest tests/test_s10_abuso_s04_resto.py` | **16 passed** |
| 2 | `pytest` de los 7 archivos C1 | **73 passed, 1 skipped** |
| 3 | Suite completa + gate | **47 rojos** en 6 archivos: fixtures de webhook con `amount: 2400` fijo, que ya no coincide con el monto real del carrito (fail-closed funcionando como debe). **No es violación de spec**: era C1 pendiente. Corregido en `ca37ff3` pasando el monto real del checkout. |
| 3b | `pytest` de los 5 archivos de webhook + seed H-09 | **112 passed, 7 skipped** |
| 3c | Suite completa + gate | **574 passed, 17 skipped, 0 failed · 98.50%** |

## Cómo se corren

```powershell
cd backend
# Casos S-04 resto
.\.venv\Scripts\python.exe -m pytest tests/test_s10_abuso_s04_resto.py -q --color=no

# Suite completa con el gate de cobertura de ci.yml
.\.venv\Scripts\python.exe -m pytest -q --color=no `
  --cov=src.core.rbac --cov=src.core.rate_limit `
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos `
  --cov-report=term-missing --cov-fail-under=85
```

## Notas / no verificables

- **Push Protection de GitHub:** los literales de prueba con prefijo `sk_live_` son detectados como secreto real y bloquean el push. Se usan valores neutros (`r3d-valid-stripe-secret-key-…`, `r3d-valid-webhook-secret-…`), que satisfacen el validador (no vacío y sin `REEMPLAZAR`).
- **Ubicación de la comparación** (`procesar_webhook` vs. handler/router): el contrato la deja al DEV; las pruebas la miden solo por su efecto observable vía `POST /api/v1/pagos/webhook`, sin acoplarse a la implementación.
- **Stripe.js real** (stubs en `vite.config.ts`) queda fuera de este lote.
