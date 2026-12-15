# CONTRATO — KAN-33 Modo Sandbox Demo local para pagos con tarjeta en desarrollo (PCI-safe)

**Tipo:** Feature Backend + Frontend (Seguridad / Pagos en desarrollo local)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, decisión humana explícita Opción 2 — Jira `KAN-33` en `En curso`)  
**Origen:** Jira `KAN-33` · `AGENTS.md` §5, §7, §8 · `adrs/0013-consistencia-pago.md` · `adrs/0021-arquitectura-ui-design-system.md`  
**Rama:** `feat/kan-33-sandbox-pago-local` desde `main` (`79da3f0`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Encargo humano `KAN-33` (Opción 2 aprobada 2026-12-14) | Habilitar pruebas de pago con tarjeta de punta a punta en desarrollo local (`Carrito → Checkout → Confirmación → Despacho → Reportes`) sin cuenta Stripe real ni Stripe CLI, manteniendo blindaje total en producción y cumplimiento PCI-DSS (cero envío o logging de PAN/vencimiento/CVC al backend). |
| `backend/src/modules/pagos/{router,schemas,service,gateway}.py` | `gateway._using_real_stripe(secret_key)` y `PagoService.procesar_webhook(session, event)` ya existen; el nuevo endpoint sandbox reutiliza exactamente el flujo transaccional de webhook (`_confirmar_pago` / `_rechazar_pago`). |
| `frontend/src/stripe-stubs/{stripe-js.ts,react-stripe-js.tsx}` y `frontend/src/pages/Checkout.tsx` | Stubs usados por Vite (`vite.config.ts` alias `@stripe/stripe-js` y `@stripe/react-stripe-js`) y consumo exacto en `Checkout.tsx:25-27,92-123`. |
| `frontend/tests/{Checkout,Kan22CarritoCheckout}.test.tsx` | Pruebas existentes que deben seguir 100 % en verde junto con los 224 tests Vitest. |

---

## Interfaz observable

- **Endpoint Backend nuevo:** `POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar`
- **Stubs Frontend mejorados:** `frontend/src/stripe-stubs/stripe-js.ts`, `frontend/src/stripe-stubs/react-stripe-js.tsx` y `frontend/src/stripe-stubs/SandboxCardElement.module.css`
- **Dependencias npm / migraciones DB:** Cero paquetes npm nuevos y cero migraciones Alembic.

---

## Comportamiento observable

### 1. Backend — `POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar`

**Entrada**
```http
POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar
Authorization: Bearer <jwt_usuario>
Content-Type: application/json

{ "resultado": "succeeded" | "insufficient_funds" | "card_declined" }
```

**Schema PCI-DSS (`backend/src/modules/pagos/schemas.py`):**
- `SandboxConfirmInput(BaseModel)` con `model_config = ConfigDict(extra="forbid")` y único campo `resultado: Literal["succeeded", "insufficient_funds", "card_declined"]`. Cualquier campo extra (como `card_number`, `pan`, `cvc`, `exp_month`, `exp_year`) debe ser rechazado con **`HTTP 422`**.
- `SandboxConfirmResponse(BaseModel)`: `{ "recibido": bool, "procesado": bool, "estado": str }`.

**Casos**

| Caso | Entrada / Condición | Salida esperada | Origen |
|---|---|---|---|
| **Sin autenticación / token inválido** | Sin header `Authorization: Bearer ...` o JWT inválido | **`HTTP 401`** (vía `Depends(require_user_id)`). | `KAN-33` §1 · `AGENTS.md` §8 |
| **Guard 1 — Entorno producción** | `settings.app_env.lower() == "production"` | **`HTTP 403`** sin consultar ni mutar pagos. | `KAN-33` §1 (doble guard obligatorio) |
| **Guard 2 — Clave Stripe real configurada** | `gateway._using_real_stripe(settings.stripe_secret_key) is True` (incluso si `app_env != "production"`) | **`HTTP 403`** sin consultar ni mutar pagos. | `KAN-33` §1 (doble guard obligatorio) |
| **Prefijo inválido** | `payment_intent_id` no empieza por `"pi_test_"` (ej. `"pi_live_123"` o `"pi_123"`) | **`HTTP 400`** sin mutar estado. | `KAN-33` §1 |
| **Payload PCI prohibido o resultado inválido** | `resultado` fuera de `{"succeeded", "insufficient_funds", "card_declined"}` o presencia de campos extra (`pan`, `card_number`, `cvc`, etc.) | **`HTTP 422`** (`ConfigDict(extra="forbid")`). | `KAN-33` §1 (PCI-DSS) |
| **Pago inexistente o de otro usuario** | `Pago` con `payment_intent_id` no existe o `pago.usuario_id != usuario_id` | **`HTTP 404`** (`"Pago no encontrado."`). | `KAN-33` §1 |
| **Confirmación exitosa (`succeeded`)** | Pago propio en estado `"procesando"`, `pi_test_*`, entorno no-producción sin clave Stripe real, `{ "resultado": "succeeded" }` | Ejecuta `procesar_webhook(session, {"type": "payment_intent.succeeded", "data": {"object": {"id": payment_intent_id}}})` (confirma stock, crea `Pedido` `BL-...`, vacía carrito). Devuelve **`HTTP 200`**: `{"recibido": true, "procesado": true, "estado": "confirmado"}`. Una segunda invocación idempotente devuelve `HTTP 200` con `procesado: false, estado: "confirmado"`. | `KAN-33` §1 · `service.py:213-295` |
| **Rechazo (`insufficient_funds` o `card_declined`)** | Pago propio en estado `"procesando"`, `{ "resultado": "insufficient_funds" }` o `{ "resultado": "card_declined" }` | Ejecuta `procesar_webhook(session, {"type": "payment_intent.payment_failed", "data": {"object": {"id": payment_intent_id}}})` (libera reserva, restaura carrito a `"activo"`, marca pago `"rechazado"`). Devuelve **`HTTP 200`**: `{"recibido": true, "procesado": true, "estado": "rechazado"}`. | `KAN-33` §1 · `service.py:297-324` |

### 2. Frontend — Stubs Sandbox Demo interactivos (`frontend/src/stripe-stubs/`)

- **Prioridad absoluta de pruebas (`__hu07Stripe`):**
  - En `loadStripe(publishableKey)`: si `(globalThis as any).__hu07Stripe` está definido, retorna `Promise.resolve(__hu07Stripe)` inmediatamente (preservando 100 % las pruebas existentes).
- **Detección de modo Sandbox Demo local:**
  - `isSandboxPublishableKey(publishableKey)`: retorna `true` cuando `!publishableKey?.trim() || publishableKey === 'pk_test_placeholder' || publishableKey.includes('REEMPLAZAR')`.
  - Cuando es `true`, `loadStripe(publishableKey)` retorna un cliente sandbox local (`StripeLike`), sin intentar llamar a `window.Stripe(publishableKey)` con una clave placeholder.
  - Cuando es `false` (clave Stripe real sin `REEMPLAZAR` ni `pk_test_placeholder`), conserva la delegación a `window.Stripe(publishableKey)` (o `null` si `window.Stripe` no está cargado).
- **`CardElement` (`frontend/src/stripe-stubs/react-stripe-js.tsx` + `SandboxCardElement.module.css`):**
  - Mantiene un contenedor con `aria-label="Número de tarjeta"` (sin `style={{}}` inline; estilizado con CSS Modules y tokens de `tokens.css`).
  - Renderiza formulario interactivo limpio con:
    - Input **Número de tarjeta** (`id="sandbox-card-number"`, `label` `"Número de tarjeta"`, `autoComplete="off"`, `inputMode="numeric"`).
    - Input **Vencimiento (MM/AA)** (`id="sandbox-card-expiry"`, `label` `"Vencimiento (MM/AA)"`, `autoComplete="off"`, `inputMode="numeric"`).
    - Input **CVC** (`id="sandbox-card-cvc"`, `label` `"CVC"`, `autoComplete="off"`, `inputMode="numeric"`).
    - **3 botones rápidos de prueba** (`type="button"`):
      1. **`"Aprobada (4242...4242)"`** → completa `4242 4242 4242 4242`, `12/28`, `424`.
      2. **`"Saldo insuficiente (4000...9995)"`** → completa `4000 0000 0000 9995`, `12/28`, `995`.
      3. **`"Rechazada (4000...0002)"`** → completa `4000 0000 0000 0002`, `12/28`, `002`.
  - **Cero logging de datos sensibles** (`console.log`/`info`/`warn`/`error` nunca imprimen PAN, vencimiento ni CVC).
- **`confirmCardPayment(clientSecret, data)` en el cliente sandbox:**
  - Extrae `paymentIntentId = clientSecret.split('_secret_')[0]`.
  - Lee los datos de tarjeta del formulario sandbox en memoria del cliente (`data?.payment_method?.card` o estado del `CardElement` montado) y valida en cliente: número (13–19 dígitos sin espacios), vencimiento `MM/AA` (mes `01`–`12`), CVC (3–4 dígitos). Si la validación cliente falla, retorna `{ error: { code: 'incomplete_card', message: 'Complete los datos de la tarjeta de prueba.' } }` **sin llamar a `fetch`**.
  - Mapea estrictamente en el cliente los dígitos del número de tarjeta:
    - `'4242424242424242'` → `resultado = 'succeeded'`
    - `'4000000000009995'` → `resultado = 'insufficient_funds'`
    - cualquier otro número válido → `resultado = 'card_declined'`
  - Envía `POST ${API_BASE_URL}/pagos/${encodeURIComponent(paymentIntentId)}/sandbox-confirmar` con `Authorization: Bearer <localStorage.access_token>` (si existe), `credentials: 'include'` y body **exclusivamente** `JSON.stringify({ resultado })` (**nunca** incluye número de tarjeta, vencimiento ni CVC en la petición HTTP).
  - Mapeo de respuesta hacia `Checkout.tsx`:
    - Si `response.ok` y `resultado === 'succeeded'` → retorna `{ paymentIntent: { id: paymentIntentId, status: 'succeeded' } }`.
    - Si `response.ok` y `resultado === 'insufficient_funds'` → retorna `{ error: { code: 'card_declined', decline_code: 'insufficient_funds', message: 'Saldo insuficiente' } }`.
    - Si `response.ok` y `resultado === 'card_declined'` → retorna `{ error: { code: 'card_declined', decline_code: 'generic_decline', message: 'Tarjeta rechazada' } }`.
    - Si `!response.ok` → retorna `{ error: { code: 'api_error', decline_code: 'generic_decline', message: detail || 'No se pudo confirmar el pago sandbox.' } }`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Endpoint backend | `POST /api/v1/pagos/{payment_intent_id}/sandbox-confirmar` | `KAN-33` §1 |
| Valores `resultado` | `"succeeded"`, `"insufficient_funds"`, `"card_declined"` (único campo permitido en body) | `KAN-33` §1 |
| Respuesta backend `200` | `{ "recibido": true, "procesado": bool, "estado": str }` | `KAN-33` §1 |
| Prefijo sandbox obligatorio | `pi_test_` | `KAN-33` §1 |
| Contenedor y campos `CardElement` | `aria-label="Número de tarjeta"`, `#sandbox-card-number`, `#sandbox-card-expiry`, `#sandbox-card-cvc` | `KAN-33` §2 |
| 3 botones rápidos de prueba | `"Aprobada (4242...4242)"`, `"Saldo insuficiente (4000...9995)"`, `"Rechazada (4000...0002)"` | `KAN-33` §2 |
| Tarjetas mapeadas en cliente | `4242424242424242` → `succeeded`, `4000000000009995` → `insufficient_funds`, otras → `card_declined` | `KAN-33` §2 |

---

## Pruebas que deben quedar 100 % en verde

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan33_pagos_sandbox.py tests/test_config.py -v --color=no
.\.venv\Scripts\python.exe -m bandit -r src -ll -q
cd ..\frontend
npm test
npm run build
```

*(Base a preservar: **29 archivos / 224 tests Vitest PASS** + nuevos tests `frontend/tests/Kan33SandboxPago.test.tsx` + nuevos tests `backend/tests/test_kan33_pagos_sandbox.py` + `bandit` EXIT 0 + `npm run build` EXIT 0.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `backend/tests/test_kan33_pagos_sandbox.py`, `frontend/tests/Kan33SandboxPago.test.tsx`, `informes/TESTER-KAN-33.md` | `AGENTS.md` |
| **DEV** | `backend/src/modules/pagos/{router,schemas,service}.py`, `frontend/src/stripe-stubs/{stripe-js.ts,react-stripe-js.tsx,SandboxCardElement.module.css}`, `informes/DEV-KAN-33.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-33.md`, `informes/VEREDICTO-KAN-33.md` | `AGENTS.md` |

> **Exclusiones estrictas:** No tocar `Checkout.tsx` salvo que sea estrictamente necesario (en principio NO requiere cambios), no tocar tests existentes, ni `ControlCambios/`, `accesos_user.txt` ni `SECURITY-REPORT.md`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial `KAN-33` Modo Sandbox Demo local PCI-safe | Decisión humana Opción 2 (2026-12-14) | Usuario humano (2026-12-14) |
