# Informe DEV — Ronda 3 lote D: resto de S-04

- **Rol:** DEV · **Ronda:** 3 · **Lote:** D
- **Spec:** `contratos/CONTRATO-R3D-S04-resto.md` v1 (aprobación humana total, orquestador como autoridad)
- **Rama:** `security/fix-r3d` — commit `5946f9e` + este informe
- **Rutas tocadas (solo DEV):**
  - `backend/src/config.py`
  - `backend/src/modules/pagos/service.py`
  - `backend/src/modules/pagos/router.py`
  - `backend/.env.example`
- **Rutas NO tocadas:** `backend/tests/**` (TESTER), `frontend/vite.config.ts` / Stripe.js real (fuera de alcance), S-03.

---

## 1. S-04 — `amount`/`currency` del webhook contra `Pago`

- **Dónde:** `PagoService.validar_evento_webhook(session, event)` llamado por el handler HTTP
  `POST /api/v1/pagos/webhook` antes de `procesar_webhook`.
- **Regla (fail-closed):** para `payment_intent.succeeded`, `data.object` debe traer `amount` y `currency`
  y coincidir con el `Pago` en BD:
  - `amount` entero (centavos) `== int(round(float(pago.monto) * 100))`; se rechazan `bool`, `str` y
    valores no enteros.
  - `currency` string comparado `case-insensitive` contra `pago.moneda`.
  - Ausencia de `amount` o `currency`, tipos inválidos, `Pago` inexistente o no-coincidencia →
    `validar_evento_webhook` devuelve `False` y el handler responde **`200 {"recibido": true, "procesado": false}`**
    sin cambiar el estado del pago.
- **No regresión:** firma/parseo actuales intactos (`400` firma inválida / evento inválido). El evento
  sintético de `POST /pagos/{id}/sandbox-confirmar` no pasa por el handler HTTP y sigue procesando por
  `service.procesar_webhook` (D4/D5).

## 2. S-04 — Claves Stripe fail-closed en producción

- **Dónde:** `Settings.validar_stripe_produccion` (`backend/src/config.py`), mismo patrón que S-12.
- Con `APP_ENV=production` (normalizado con `strip().lower()`), `STRIPE_SECRET_KEY` y
  `STRIPE_WEBHOOK_SECRET` son obligatorias, no pueden estar vacías/espacios ni contener el prefijo
  `REEMPLAZAR` (`STRIPE_PLACEHOLDER_PREFIX`, mismo criterio que `gateway._using_real_stripe`).
  - Mensajes (Decisión 2):
    - `STRIPE_SECRET_KEY no está definido o usa el placeholder REEMPLAZAR: es obligatorio en producción (S-04).`
    - `STRIPE_WEBHOOK_SECRET no está definido o usa el placeholder REEMPLAZAR: es obligatorio en producción (S-04).`
- `APP_ENV=development` conserva los defaults de sandbox (D9).
- `backend/.env.example` documenta la obligatoriedad en producción.

## 3. Verificación manual (sin pytest)

Script desechable fuera del repo (`r3d_check.py`), 26 checks verdes:

- **Settings D5–D8:** `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` ausente / vacía / espacios /
  `REEMPLAZAR` en producción → `ValueError` con el mensaje de la variable; `APP_ENV=Production`
  normalizado también falla; producción con claves reales arranca; development con claves vacías arranca.
- **Validación de evento:** `amount`/`currency` correctos (incluye `PEN` y `pen`) → `True`; `amount`
  distinto, `currency` distinta, ausencia de cualquiera, tipos inválidos o `Pago` inexistente → `False`;
  `payment_intent.payment_failed` no aplica validación; evento sintético sin `amount`/`currency` sigue
  procesando por `procesar_webhook`.
- **HTTP ASGI real:** firma válida con `amount` incorrecto, `currency` incorrecta o sin `amount` →
  `200 {"recibido": true, "procesado": false}`; firma inválida → `400 Firma de webhook inválida.`;
  `sandbox-confirmar` sin auth → `401` (ruta intacta).

## 4. Notas para TESTER / LEAD

- Las pruebas `D1–D9` del TESTER (`backend/tests/test_s10_abuso_s04_resto.py`) cubren los mismos casos;
  sus aserciones de mensaje normalizan acentos y coinciden con los textos anteriores.
- No se ejecutó `pytest` (lane del TESTER). Sin cambios en `backend/tests/**`.
