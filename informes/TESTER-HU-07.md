# Informe de Entrega — TESTER (HU-07)

**Unidad:** HU-07 — Pasarela de pagos Stripe Sandbox (`KAN-16`, FEATURE)
**Documento base:** `contratos/CONTRATO-HU-07.md` (v1, aprobado 2026-11-25)
**Rama:** `feat/hu-07-pasarela-pagos`
**Commit previo de pruebas:** `dc945c6` (`[TESTER] Pruebas caja negra HU-07 checkout, entrega, webhook y pagos`)
**Autor:** Agente TESTER

## 1. Cobertura

Pruebas de caja negra escritas contra la interfaz observable definida en `contratos/CONTRATO-HU-07.md` (v1), sin inspeccionar la implementación:

- Inicio de checkout guest (reserva 24h sin `payment_intent_id`/`client_secret`, límite por reserva activa e IP rate limit 429) y checkout autenticado (creación de PaymentIntent en moneda `PEN`, prórroga de reserva, validación de carrito vacío y dirección ajena, sin datos de tarjeta en respuesta).
- Protección por sesión (HTTP 401 en `/api/v1/zonas`, `/api/v1/direcciones`, `/api/v1/pagos/{id}`, `/api/v1/pedidos/{numero}`).
- Captura de entrega: listado de zonas activas, creación y listado de direcciones, validación de campos obligatorios (422) y zona inexistente/inactiva (409 `"Zona no disponible"`).
- Webhook `POST /api/v1/pagos/webhook`: éxito `payment_intent.succeeded` (crea `Pedido` `Registrado` con `BL-<secuencia>`, vacía carrito, convierte reserva en descuento definitivo de stock), idempotencia ante evento duplicado, y rechazo por firma inválida o ausente (400).
- Webhook `payment_intent.payment_failed`: no crea pedido, conserva ítems en el carrito y libera la reserva de inmediato.
- Polling de estado de pago (`GET /api/v1/pagos/{payment_intent_id}`: `procesando`, `confirmado`, `rechazado`, 404 para ajeno) y consulta de pedido (`GET /api/v1/pedidos/{numero_pedido}`: propio 200, ajeno/inexistente 404).
- Pantalla `/checkout`: captura de entrega, botón `Pagar ahora`, estado `Procesando pago...` con confirmación `#BL-10045` y `S/ 24.00`, y mensajes exactos de rechazo por fondos insuficientes y otra causa conservando el carrito.

## 2. Matriz Backend (`backend/tests/test_hu07_pagos_pedidos.py`)

| Caso del contrato | Prueba | Resultado |
|---|---|---|
| Guest con carrito y sin reserva activa | `TestCheckout::test_guest_reserva_sin_payment_intent` | PASSED |
| Checkout autenticado (camino feliz, sin datos de tarjeta) | `TestCheckout::test_autenticado_devuelve_payment_intent` | PASSED |
| Carrito vacío (`"El carrito está vacío"`) | `TestCheckout::test_carrito_vacio_retorna_409` | PASSED |
| Endpoint sin sesión (`GET /api/v1/zonas`) | `TestCheckout::test_endpoint_de_pago_sin_sesion_retorna_401[/api/v1/zonas]` | PASSED |
| Endpoint sin sesión (`GET /api/v1/direcciones`) | `TestCheckout::test_endpoint_de_pago_sin_sesion_retorna_401[/api/v1/direcciones]` | PASSED |
| Endpoint sin sesión (`GET /api/v1/pagos/pi_desconocido`) | `TestCheckout::test_endpoint_de_pago_sin_sesion_retorna_401[/api/v1/pagos/pi_desconocido]` | PASSED |
| Endpoint sin sesión (`GET /api/v1/pedidos/BL-1`) | `TestCheckout::test_endpoint_de_pago_sin_sesion_retorna_401[/api/v1/pedidos/BL-1]` | PASSED |
| Más de 3 inicios de checkout/min/IP | `TestCheckout::test_rate_limit_checkout_por_ip_retorna_429` | PASSED |
| Guest con checkout/reserva activa | `TestCheckout::test_guest_con_checkout_activo_retorna_409` | PASSED |
| `metodo_entrega = "delivery"` con dirección ajena | `TestCheckout::test_direccion_ajena_es_rechazada` | PASSED |
| Zonas activas (`GET /api/v1/zonas`) | `TestEntrega::test_zonas_activas` | PASSED |
| Crear y listar direcciones (`POST`/`GET /api/v1/direcciones`) | `TestEntrega::test_crear_y_listar_direcciones` | PASSED |
| Dirección con campos obligatorios faltantes | `TestEntrega::test_direccion_incompleta_retorna_422` | PASSED |
| Zona inexistente/inactiva (`"Zona no disponible"`) | `TestEntrega::test_zona_inexistente_retorna_409` | PASSED |
| `payment_intent.succeeded` crea `Pedido`, vacía carrito y descuenta stock | `TestWebhookExito::test_succeeded_crea_pedido_vacia_carrito_y_descuenta_stock` | PASSED |
| `payment_intent.succeeded` duplicado (idempotencia) | `TestWebhookExito::test_succeeded_duplicado_no_crea_segundo_pedido` | PASSED |
| Webhook con `Stripe-Signature` inválida | `TestWebhookExito::test_firma_invalida_retorna_400` | PASSED |
| Webhook sin cabecera `Stripe-Signature` | `TestWebhookExito::test_firma_ausente_retorna_400` | PASSED |
| `payment_intent.payment_failed` conserva carrito y libera reserva | `TestWebhookRechazo::test_payment_failed_no_crea_pedido_y_conserva_carrito` | PASSED |
| Estado de pago `procesando` tras checkout | `TestEstadoPago::test_pago_procesando_tras_checkout` | PASSED |
| Estado de pago `rechazado` tras webhook | `TestEstadoPago::test_pago_rechazado_tras_webhook` | PASSED |
| `payment_intent_id` de otro usuario | `TestEstadoPago::test_pago_ajeno_retorna_404` | PASSED |
| Consulta de pedido propio (200) y ajeno (404) | `TestPedido::test_pedido_propio_y_ajeno` | PASSED |
| Pedido inexistente (`BL-999999`) | `TestPedido::test_pedido_inexistente_retorna_404` | PASSED |
| Inconsistencia física (`incidencia_stock`) | `TestNoVerificado::test_incidencia_stock` | SKIPPED (`NO VERIFICADO`) |
| Stock insuficiente al reservar en checkout | `TestNoVerificado::test_checkout_stock_insuficiente_no_contacta_stripe` | SKIPPED (`NO VERIFICADO`) |

## 3. Matriz Frontend (`frontend/tests/Checkout.test.tsx`)

| Caso del contrato | Prueba (`HU-07 /checkout — pago con Stripe Elements`) | Resultado |
|---|---|---|
| Captura de entrega y botón `Pagar ahora` | `muestra la captura de entrega y el botón Pagar ahora` | PASS |
| Confirmación con `Procesando pago...`, `#BL-10045` y `S/ 24.00` | `pago exitoso: Procesando pago... y confirmación con número BL y monto` | PASS |
| Rechazo por fondos insuficientes y carrito intacto | `rechazo por fondos insuficientes: mensaje exacto y carrito intacto` | PASS |
| Rechazo por otra causa y permanencia en `/checkout` | `rechazo por otra causa: mensaje exacto y permanece en checkout` | PASS |

## 4. Evidencia de Ejecución

### Backend (`C:\Temp2\wt-hu-07-pagos\backend`)

```text
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_hu07_pagos_pedidos.py -v --color=no
collected 26 items
24 passed, 2 skipped in 131.65s (0:02:11)
Exit code: 0
```

### Frontend — archivo HU-07 (`C:\Temp2\wt-hu-07-pagos\frontend`)

```text
npx vitest run tests/Checkout.test.tsx
Test Files  1 passed (1)
Tests       4 passed (4)
Duration    4.14s
Exit code: 0
```

### Frontend — suite completa (`C:\Temp2\wt-hu-07-pagos\frontend`)

```text
npx vitest run
Test Files  11 passed (11)
Tests       41 passed (41)
Duration    14.26s
Exit code: 0
```

## 5. Casos `NO VERIFICADO`

1. **`TestNoVerificado::test_incidencia_stock` (SKIPPED):**
   - Motivo: según `contratos/CONTRATO-HU-07.md` (decisión aprobada #11), provocar una inconsistencia física al momento de confirmar el pago para obtener estado `incidencia_stock` no es observable ni reproducible en caja negra desde la API HTTP sin manipular el estado interno de inventario entre fases; queda marcado para verificación mediante prueba de integración en el veredicto.
2. **`TestNoVerificado::test_checkout_stock_insuficiente_no_contacta_stripe` (SKIPPED):**
   - Motivo: agotar la disponibilidad de un producto después de agregarlo al carrito y antes de iniciar `POST /api/v1/checkout` requiere manipular el inventario interno fuera de la interfaz observable; HU-05 ya cubre el rechazo 409 de stock insuficiente al agregar/modificar ítems.

## 6. Alcance y Rutas

- Pruebas escritas exclusivamente como caja negra contra `contratos/CONTRATO-HU-07.md` (v1), sin leer ni modificar código de producción (`backend/src/**`, `frontend/src/**`).
- El frontend mockea `@stripe/stripe-js`, `@stripe/react-stripe-js` y `fetch` para verificar el comportamiento observable de `/checkout`.
- Archivos de entrega del TESTER en esta rama:
  - `backend/tests/test_hu07_pagos_pedidos.py` (commit `dc945c6`)
  - `frontend/tests/Checkout.test.tsx` (commit `dc945c6`)
  - `informes/TESTER-HU-07.md`
