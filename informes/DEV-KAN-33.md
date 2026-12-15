# Informe de Entrega DEV — KAN-33 (Modo Sandbox Demo local para pagos con tarjeta en desarrollo, PCI-safe)

- **Unidad:** `KAN-33`
- **Contrato:** `contratos/CONTRATO-KAN-33.md` v1.0 (Aprobado)
- **Rama:** `feat/kan-33-sandbox-pago-local`
- **Rol:** `DEV` (caja negra estricta — sin lectura ni ejecución de `backend/tests/test_kan33_pagos_sandbox.py` ni `frontend/tests/Kan33SandboxPago.test.tsx`)

---

## 1. Resumen de entregables implementados

### 1.1 Backend PCI-safe (`backend/src/modules/pagos/`)
- **`backend/src/modules/pagos/schemas.py`**:
  - Agregados `SandboxResultado = Literal["succeeded", "insufficient_funds", "card_declined"]`, `SandboxConfirmInput` con `model_config = ConfigDict(extra="forbid")` (rechaza con `HTTP 422` cualquier campo extra PCI como `pan`, `card_number`, `cvc`, `exp_month`, `exp_year`) y `SandboxConfirmResponse(recibido=True, procesado, estado)`.
- **`backend/src/modules/pagos/service.py`**:
  - Agregado `PagoService.confirmar_sandbox(session, payment_intent_id, usuario_id, resultado)`:
    - **Doble guard obligatorio (`HTTP 403`):** bloquea antes de consultar o mutar pagos si `settings.app_env.lower() == "production"` **o** `gateway._using_real_stripe(settings.stripe_secret_key)` es `True`.
    - **Prefijo obligatorio (`HTTP 400`):** exige `payment_intent_id.startswith("pi_test_")`.
    - **Propiedad y existencia (`HTTP 404`):** verifica existencia del `Pago` y que `pago.usuario_id == usuario_id`.
    - **Reutilización transaccional:** delega en `self.procesar_webhook` con `payment_intent.succeeded` (`succeeded`) o `payment_intent.payment_failed` (`insufficient_funds` / `card_declined`), recarga el estado actualizado de `Pago` y devuelve `SandboxConfirmResponse` (idempotente en reintentos).
- **`backend/src/modules/pagos/router.py`**:
  - Expuesto `POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar` protegido con `Depends(require_user_id)`.

### 1.2 Frontend Sandbox Demo interactivo (`frontend/src/stripe-stubs/`)
- **`frontend/src/stripe-stubs/stripe-js.ts`**:
  - Mantiene prioridad absoluta de `globalThis.__hu07Stripe` en `loadStripe`.
  - Exporta `isSandboxPublishableKey(publishableKey)` (`true` cuando `!publishableKey?.trim() || publishableKey === 'pk_test_placeholder' || publishableKey.includes('REEMPLAZAR')`); en modo sandbox retorna el cliente sandbox local sin invocar `window.Stripe(placeholder)`, y para claves reales delega a `window.Stripe`.
  - `confirmCardPayment(clientSecret, data)` extrae `paymentIntentId = clientSecret.split('_secret_')[0]`, valida en memoria cliente número (13–19 dígitos), vencimiento `MM/AA` (`01`–`12`) y CVC (3–4 dígitos) devolviendo `{ error: { code: 'incomplete_card', message: 'Complete los datos de la tarjeta de prueba.' } }` sin invocar `fetch` si faltan, mapea `4242424242424242 -> succeeded`, `4000000000009995 -> insufficient_funds`, otras -> `card_declined`, envía `POST /api/v1/pagos/{paymentIntentId}/sandbox-confirmar` con `Authorization: Bearer` (desde `localStorage.access_token`), `credentials: 'include'` y body **exclusivamente** `{ resultado }`, y retorna `{ paymentIntent: { id, status: 'succeeded' } }` o `{ error: { code: 'card_declined', decline_code: 'insufficient_funds' | 'generic_decline', ... } }`.
- **`frontend/src/stripe-stubs/react-stripe-js.tsx` + `SandboxCardElement.module.css`**:
  - `CardElement` estilizado exclusivamente con CSS Modules y tokens de `tokens.css` (cero `style={{}}` inline).
  - Contenedor con `aria-label="Número de tarjeta"`, inputs `#sandbox-card-number`, `#sandbox-card-expiry` y `#sandbox-card-cvc` (`autoComplete="off"`, `inputMode="numeric"`), y los 3 botones rápidos `"Aprobada (4242...4242)"`, `"Saldo insuficiente (4000...9995)"` y `"Rechazada (4000...0002)"`.
  - Limpieza automática del estado en memoria al desmontar (`resetSandboxCardValues`) y cero `console.*` con datos sensibles.
  - `Checkout.tsx` no requirió cambios.

---

## 2. Verificaciones ejecutadas

1. **Sintaxis y SAST Backend:**
   - `backend\.venv\Scripts\python.exe -m py_compile src\modules\pagos\schemas.py src\modules\pagos\service.py src\modules\pagos\router.py` → **EXIT 0**.
   - `backend\.venv\Scripts\python.exe -m bandit -r src\modules\pagos -ll -q` → **EXIT 0** (0 hallazgos medios/altos).
2. **Build de producción Frontend (`tsc && vite build`):**
   - `Set-Location frontend; npm run build` → **EXIT 0** (0 errores TypeScript, 0 dependencias nuevas).
3. **Invariantes estáticas PCI/UI:**
   - Cero llamadas `console.*` en `frontend/src/stripe-stubs/`.
   - Cero `style={{` inline en `frontend/src/stripe-stubs/react-stripe-js.tsx`.
4. **Cumplimiento de caja negra y propiedad de rutas:**
   - No se leyó, modificó ni ejecutó `backend/tests/test_kan33_pagos_sandbox.py`, `frontend/tests/Kan33SandboxPago.test.tsx` ni ningún test existente.
   - No se tocaron `Checkout.tsx`, `ControlCambios/`, `SECURITY-REPORT.md`, `accesos_user.txt`, `contratos/**`, `docs/**` ni `adrs/**`.
