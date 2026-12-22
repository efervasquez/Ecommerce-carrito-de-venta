# CONTRATO — R3D Resto de S-04 (amount/currency del webhook + fail-closed de claves Stripe)

**Tipo:** Feature (fix de seguridad, con no-regresión)
**Versión:** v1
**Estado:** Aprobado (orquestador como autoridad, 22/12/2026 — con decisión de autoridad FAIL-CLOSED para amount/currency)
**Origen:** `SECURITY-REPORT.md` S-04 (pase 2, HIGH) — encargo del orquestador (ronda 3, lote D)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-04 (líneas 115-136) | Remediation restante: «comprobar `amount`/`currency` del evento contra `Pago`» y «arranque fallido en producción si faltan claves». |
| `backend/src/modules/pagos/gateway.py` | `verify_webhook_signature`, `parse_webhook_event`, `_using_real_stripe`, `PLACEHOLDER_PREFIX = "REEMPLAZAR"`. |
| `backend/src/modules/pagos/service.py` | `procesar_webhook` → `_confirmar_pago`/`_rechazar_pago`; `Pago.monto` (`Numeric(10,2)`, PEN), `Pago.moneda` (default `PEN`). |
| `backend/src/config.py` | `stripe_secret_key` y `stripe_webhook_secret` (default `""`), `sandbox_pagos`. |

## Interfaz observable

- `POST /api/v1/pagos/webhook` (firma `Stripe-Signature` + evento `payment_intent.succeeded`).
- Arranque de la app (`Settings`) bajo `APP_ENV=production`.

## Comportamiento

### 1. S-04 — `amount`/`currency` del webhook contra `Pago` (FAIL-CLOSED)

**Decisión de autoridad (22/12/2026):** fail-closed. Un webhook real de Stripe **siempre** trae `amount` y `currency` en el `PaymentIntent`; su ausencia o no-coincidencia es sospechosa → no se confirma.

**Entrada**

```text
POST /api/v1/pagos/webhook   (firma válida + evento payment_intent.succeeded)
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| D1 — `amount` ausente | evento `succeeded` sin `data.object.amount` | **no confirma** (estado no cambia); `200` `{recibido:true, procesado:false}` | decisión de autoridad fail-closed |
| D2 — `amount` no coincide | `amount` (centavos) ≠ `round(Pago.monto × 100)` | no confirma; `200` `procesado:false` | S-04 + fail-closed |
| D3 — `currency` ausente/no coincide | sin `currency` o `currency` ≠ `Pago.moneda` (case-insensitive) | no confirma; `200` `procesado:false` | S-04 + fail-closed |
| D4 — coinciden | `amount` y `currency` correctos | confirma (estado `confirmado`) | comportamiento actual conservado |
| D5 — no-regresión sandbox | `POST /pagos/{id}/sandbox-confirmar` (autenticado + `SANDBOX_PAGOS`) | sigue funcionando; el DEV decide si su evento sintético incluye `amount`/`currency` (leyéndolos del `Pago`) o si el check vive solo en el handler del webhook real | comportamiento actual conservado |

Comparación exacta: `amount` entero (centavos) contra `int(round(float(pago.monto) * 100))`; `currency` contra `pago.moneda` ignorando mayúsculas (Stripe manda `pen`, el `Pago` guarda `PEN`).

### 2. S-04 — fail-closed de claves Stripe en producción

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| D6 — `STRIPE_SECRET_KEY` inválida en prod | `APP_ENV=production` y `STRIPE_SECRET_KEY` ausente/vacía/`REEMPLAZAR…` | arranque falla (excepción) | S-04 remediation |
| D7 — `STRIPE_WEBHOOK_SECRET` inválida en prod | `APP_ENV=production` y `STRIPE_WEBHOOK_SECRET` ausente/vacía/`REEMPLAZAR…` | arranque falla (excepción) | S-04 |
| D8 — control prod OK | `APP_ENV=production` con claves reales (no vacías ni placeholder) | arranca | S-04 |
| D9 — dev/test conservado | `APP_ENV=development` con claves vacías | arranca (no-regresión) | comportamiento actual conservado |

El placeholder es el prefijo `REEMPLAZAR` (mismo criterio que `gateway._using_real_stripe`).

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Variables de entorno | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Placeholder a rechazar en prod | prefijo `REEMPLAZAR` |
| Estado pago confirmado | `confirmado` |
| Respuesta webhook fail-closed | `200` `{"recibido":true,"procesado":false}` (sin cambio de estado) |
| Comparación amount | `amount` (centavos) == `round(monto × 100)` |
| Comparación currency | case-insensitive |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| DEV | `backend/src/**` (config, pagos/gateway, pagos/service), `backend/.env.example` (solo si documenta las claves), `.github/workflows/ci.yml` (solo si env) | AGENTS.md |
| TESTER | `backend/tests/**` | AGENTS.md |
| LEAD | `contratos/**`, `SECURITY-REPORT.md` (en cierre) | AGENTS.md |

## Decisiones (orquestador como autoridad)

| # | Decisión | Estado |
|---|---|---|
| 1 | **FAIL-CLOSED para amount/currency** (ausencia o no-coincidencia → no confirma, `200 {procesado:false}`) | **Aprobada (22/12/2026, orquestador)** |
| 2 | Mensajes de arranque: «STRIPE_SECRET_KEY no está definido o usa el placeholder REEMPLAZAR: es obligatorio en producción (S-04).» y análogo para `STRIPE_WEBHOOK_SECRET`. | Aprobada (22/12/2026, orquestador) |

## C1 anticipado (mantenimiento legítimo del TESTER, no aflojamiento)

- **Fixtures de webhook** (≈6 archivos: `test_s10_abuso_sandbox_pagos` B4/B5, `test_hu07_pagos_pedidos`, `test_hu08_despacho`, `test_hu09_reclamos`, `test_hu11_reportes_backoffice`, `test_s10_abuso_s14_archivos`): firman webhooks **sin** `amount`/`currency`; con fail-closed deben **fijar** `amount`/`currency` correctos en el fixture (mantenimiento, no aflojar aserciones).
- **App en producción sin claves Stripe** (`test_s10_abuso_sandbox_pagos::test_b3` y `test_s10_abuso_s12_credenciales::test_s12d_*`): con el fail-closed de arranque, deben fijar claves de prueba válidas (no placeholder) para que la app arranque.

## Fuera del contrato (decide el DEV)

- Dónde vive la comparación (en `procesar_webhook` o en `_confirmar_pago`), cómo el sandbox satisface el fail-closed (evento sintético con amount/currency o bypass), el validator de `Settings` (mismo patrón que S-12).
- **Fuera de alcance:** la decisión de Stripe.js real (stubs en `vite.config.ts`) — decisión de producto/go-live, no de este lote.

## Preguntas abiertas para el humano

Ninguna bloqueante (orquestador como autoridad). La Decisión 2 (mensajes) queda propuesta y el orquestador puede vetarla.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 22/12/2026 | Versión inicial con fail-closed de amount/currency (decisión de autoridad) | Encargo ronda 3 lote D (resto S-04) | Orquestador (autoridad) |
