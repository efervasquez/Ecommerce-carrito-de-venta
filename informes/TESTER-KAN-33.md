# Informe de Entrega — TESTER (KAN-33)

**Unidad:** `KAN-33` — Modo Sandbox Demo local para pagos con tarjeta en desarrollo (PCI-safe)  
**Documento base:** `contratos/CONTRATO-KAN-33.md` (v1.0, Aprobado 2026-12-14)  
**Tipo de tarea:** Feature Backend + Frontend (Seguridad / Pagos en desarrollo local)  
**Rama:** `feat/kan-33-sandbox-pago-local`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura

### 1.1 Backend — `backend/tests/test_kan33_pagos_sandbox.py` (`17` casos ejecutados vía `create_app` + `ASGITransport`, sin requerir RabbitMQ)

| Sección del contrato (`CONTRATO-KAN-33.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§1 Sin autenticación / token inválido → `401`** | `TestKan33SandboxSeguridadYValidacion::test_sin_token_y_token_invalido_retornan_401` | **PASS** |
| **§1 Guard 1 — `app_env="production"` → `403` sin mutar pagos** | `TestKan33SandboxSeguridadYValidacion::test_guard_1_app_env_production_retorna_403_sin_mutar_pago` | **PASS** |
| **§1 Guard 2 — clave Stripe real (`sk_test_real*` sin `REEMPLAZAR`) en `development` → `403` sin mutar pagos** | `TestKan33SandboxSeguridadYValidacion::test_guard_2_clave_stripe_real_en_development_retorna_403_sin_mutar_pago` | **PASS** |
| **§1 Prefijo distinto de `pi_test_` (`pi_live_*`, `pi_*`, `custom_*`) → `400`** | `TestKan33SandboxSeguridadYValidacion::test_prefijo_invalido_distinto_de_pi_test_retorna_400` (3 parámetros) | **PASS** |
| **§1 Schema PCI-DSS (`extra="forbid"`): `resultado` inválido o campos extra (`card_number`, `pan`, `cvc`, `exp_month`/`exp_year`) → `422`** | `TestKan33SandboxSeguridadYValidacion::test_resultado_invalido_o_campos_extra_pci_retornan_422` (7 parámetros) | **PASS** |
| **§1 Pago inexistente o perteneciente a otro `usuario_id` → `404`** | `TestKan33SandboxSeguridadYValidacion::test_pago_inexistente_o_de_otro_usuario_retorna_404` | **PASS** |
| **§1 `resultado="succeeded"` → `200` `{recibido: true, procesado: true, estado: "confirmado"}`, pedido `BL-*`, carrito vacío + idempotencia (`procesado: false`)** | `TestKan33SandboxFlujosWebhook::test_succeeded_confirma_pago_crea_pedido_y_es_idempotente` | **PASS** |
| **§1 `resultado="insufficient_funds"` y `"card_declined"` → `200` `{recibido: true, procesado: true, estado: "rechazado"}`, libera reserva y restaura carrito** | `TestKan33SandboxFlujosWebhook::test_rechazo_libera_reserva_restaura_carrito_y_marca_rechazado` (2 parámetros) | **PASS** |

### 1.2 Frontend — `frontend/tests/Kan33SandboxPago.test.tsx` (`5` tests sobre `stripe-js.ts` y `react-stripe-js.tsx`)

| Sección del contrato (`CONTRATO-KAN-33.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§2 Prioridad absoluta de `globalThis.__hu07Stripe` en `loadStripe`** | `1. loadStripe da prioridad absoluta a globalThis.__hu07Stripe sobre sandbox y window.Stripe` | **PASS** |
| **§2 Detección de modo Sandbox (`""`, `pk_test_placeholder`, `*REEMPLAZAR*`) sin llamar `window.Stripe` y delegación real cuando clave no es placeholder** | `2. activa modo sandbox para clave vacía, pk_test_placeholder o REEMPLAZAR y delega a window.Stripe para clave real` | **PASS** |
| **§2 `CardElement` (`aria-label="Número de tarjeta"`, `#sandbox-card-number`, `#sandbox-card-expiry`, `#sandbox-card-cvc`, 3 botones rápidos, cero `style` inline)** | `3. CardElement renderiza contenedor accesible, inputs #sandbox-card-*, 3 botones rápidos y cero style inline` | **PASS** |
| **§2 Validación cliente de campos incompletos/inválidos (`incomplete_card`) sin invocar `fetch`** | `4. valida en cliente campos incompletos/inválidos retornando incomplete_card sin invocar fetch` | **PASS** |
| **§2 Mapeo PCI-safe en `confirmCardPayment`: `Authorization: Bearer`, `credentials: include`, body EXCLUSIVAMENTE `{resultado}`, cero PAN/vencimiento/CVC en body y `console.*`, retornos para `4242...4242`, `4000...9995`, `4000...0002`, otra tarjeta y error HTTP** | `5. confirmCardPayment envía Authorization Bearer y SOLO {resultado} sin filtrar PAN/vencimiento/CVC en body ni console` | **PASS** |

### 1.3 No-regresión ejecutada (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `backend/tests/test_config.py` | 3 | **PASS** |
| `frontend/tests/Checkout.test.tsx` | 4 | **PASS** |
| `frontend/tests/Kan22CarritoCheckout.test.tsx` | 11 | **PASS** |

---

## 2. Cómo se corren las pruebas

### Backend

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan33_pagos_sandbox.py tests/test_config.py -v --color=no
```

### Frontend

```powershell
cd frontend
npx vitest run tests/Kan33SandboxPago.test.tsx tests/Checkout.test.tsx tests/Kan22CarritoCheckout.test.tsx
```

---

## 3. Evidencia de ejecución

### 3.1 Backend (`pytest`)

```text
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan33_pagos_sandbox.py tests/test_config.py -v --color=no

collected 20 items
...
======================== 20 passed in 88.58s (0:01:28) ========================
PYTEST_EXIT=0
```

### 3.2 Frontend (`vitest`)

```text
cd frontend
npx vitest run tests/Kan33SandboxPago.test.tsx tests/Checkout.test.tsx tests/Kan22CarritoCheckout.test.tsx

 ✓ tests/Kan33SandboxPago.test.tsx (5 tests) 571ms
 ✓ tests/Checkout.test.tsx (4 tests) 1737ms
 ✓ tests/Kan22CarritoCheckout.test.tsx (11 tests) 2230ms

 Test Files  3 passed (3)
      Tests  20 passed (20)
   Duration  5.75s
VITEST_EXIT=0
```

---

## 4. `NO VERIFICADO`

- `bandit -r src -ll -q`, corrida completa de los 30 archivos Vitest (`cd frontend && npm test`) y `cd frontend && npm run build`: corresponden al `veredicto` del LEAD.

---

## 5. Alcance y seguridad respetados

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `backend/tests/test_kan33_pagos_sandbox.py`
  - `frontend/tests/Kan33SandboxPago.test.tsx`
  - `informes/TESTER-KAN-33.md`
- No se modificaron archivos del DEV, tests existentes, `ControlCambios/`, `accesos_user.txt` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
