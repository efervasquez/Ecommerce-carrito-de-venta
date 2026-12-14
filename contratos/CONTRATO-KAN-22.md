# CONTRATO — KAN-22 [UX-T04] Fase 1C: Rediseño Carrito (`HU-05` CTA unificado respetando `PA-06`) y Checkout Stripe / Confirmación (`HU-07` manejo `429`)

**Tipo:** Feature (Rediseño UI + `§3.2 #3` CTA unificado `PA-06`/`DT-07` + `§3.2 #5` manejo `429`/`409` + mejoras `§3.1 #6 y #8`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-22` (`UX-T04`, Épica `KAN-18`) · `docs/ux/wireframes/HU-05.md` · `docs/ux/wireframes/HU-07.md` · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #2 y #4`, `DT-07`) · `ADR-0013` · `ADR-0016` · `ADR-0021`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-22` (`UX-T04`, Fase 1C) | Rediseño `/carrito`, `/checkout` y `/pedidos/:numero`; botones `-`/`+`, unificación moneda `S/`, CTA unificado respetando `PA-06`/`DT-07`, lista completa de ítems en `/checkout`, badge `"Modo Pruebas"` condicionado a sandbox, botón `"Copiar #pedido"`, manejo diferenciado de `HTTP 429` (y `409`). |
| `docs/ux/wireframes/HU-05.md` y `HU-07.md` | Layout responsive 2 columnas (`66%/34%` en carrito, `62%/38%` en checkout) en `1440px` y 1 columna en `375px`; ofertas siempre arriba; cero botones de reembolso (`RF-04.2`). |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #2`, `§2.1 #4`, `DT-07.1`) | Salvaguarda crítica `PA-06`: el CTA unificado NO invoca `POST /api/v1/checkout` cuando el usuario está autenticado; para `guest` sin reserva sí invoca `POST /api/v1/checkout` y redirige a `/login?next=/checkout`. En `services/pagos.ts`: `PagosApiError` con `status` y `detail` + `credentials: 'include'`. |
| `frontend/src/pages/{Carrito,Checkout,Confirmacion}.tsx`, `frontend/src/services/pagos.ts` y `frontend/tests/{Carrito,Checkout}.test.tsx` | Estado actual y 9 pruebas existentes (5 + 4) que deben seguir 100% en verde. |

---

## Interfaz observable

- **Rutas SPA:** `/carrito` (`Carrito.tsx`), `/checkout` (`Checkout.tsx`), `/pedidos/:numero` (`Confirmacion.tsx`).
- **Servicio pagos (`frontend/src/services/pagos.ts`):** exporta `PagosApiError` (`status: number`, `detail: string`) e incluye `credentials: 'include'` en `fetch`.
- **Variable opcional de entorno:** `VITE_STRIPE_MODE` (`'live'` oculta badge `"Modo Pruebas"`; ausente o distinto de `'live'` con clave de pruebas muestra `"Modo Pruebas"`).
- **Backend:** Cero cambios.

---

## Comportamiento observable

### 1. Carrito (`/carrito`) — `Carrito.tsx`
- CSS Modules (`Carrito.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `PRODUCT_PLACEHOLDER_URL`), cero `const styles` inline, `<PageMain>`.
- **Orden prioritario innegociable (`RF-03.3`):** `<section aria-labelledby="ofertas-title"><h2 id="ofertas-title">Productos en Oferta</h2>` SIEMPRE antes de `<section aria-labelledby="regulares-title"><h2 id="regulares-title">Productos regulares</h2>`.
- **Unificación visual de moneda (`§3.1 #6`):** muestra montos en `S/` (`S/ 27.20`, `S/ 4.80`, `S/ 32.00` en `.tabular-nums`, compatible con `Carrito.test.tsx:90-92`). En ítems con descuento muestra `{item.descuento_porcentaje}% DSCTO`.
- **Stepper `-` / `+` junto al `spinbutton` (`§3.1 #6`):** conserva `<label htmlFor="cantidad-{id}">Cantidad</label>` y `<input id="cantidad-{id}" type="number" min="1" max={item.stock_disponible} />` (`role="spinbutton"`), flanqueado por botones `type="button"` `"Disminuir cantidad"` (`aria-label`) y `"Aumentar cantidad"` (`aria-label`) que invocan `updateCartItem` respetando `1..stock_disponible`, más botón `"Eliminar"`.
- **CTA unificado respetando `PA-06` y `DT-07.1` (`§3.2 #3`):**
  - Un único botón primario en `<aside aria-label="Resumen del carrito">`: **`"Continuar al pago"`** (deshabilitado si carrito vacío o mutación en curso; **no** debe existir botón duplicado `"Reservar y continuar"`).
  - **Caso usuario autenticado (`useAuthStore.accessToken` o `localStorage.getItem('access_token')` presente):** al pulsar `"Continuar al pago"`, navega directamente a **`/checkout`** **SIN** llamar a `POST /api/v1/checkout`.
  - **Caso usuario `guest` (sin token) y `cart.reserva_expira_en === null`:** al pulsar `"Continuar al pago"`, dispara `POST /api/v1/checkout` (`checkoutCart()`), crea reserva 24h (`PA-06`), actualiza `['carrito']` y redirige a **`/login?next=/checkout`**. Si backend responde error (`409` receta/techo guest o `429`), muestra el mensaje en `role="alert"` sin redirigir.
  - **Caso usuario `guest` (sin token) y `cart.reserva_expira_en !== null`:** **NO** vuelve a llamar `POST /api/v1/checkout` (evita `409`) y redirige a **`/login?next=/checkout`**.
- Conserva `<LeerReceta />`, `"Seguir comprando"` (`/catalogo`), mensajes vacíos exactos (`"No hay productos en oferta."`, `"No hay productos regulares."`), `"Reserva expira en ..."` (`role="status"`), `Subtotal:`, `Ahorro total:`, `Total:`.

### 2. Checkout (`/checkout`) — `Checkout.tsx` y `services/pagos.ts`
- `frontend/src/services/pagos.ts` exporta `PagosApiError extends Error` con propiedades `status: number` y `detail: string`, y envía `credentials: 'include'` en `fetch`.
- `Checkout.tsx` + `Checkout.module.css`: CSS Modules + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`), cero `const styles` inline, `<PageMain>`.
- **Resumen completo de ítems (`§3.1 #8`):** muestra **todos** los ítems del carrito (`items_oferta` + `items_regulares`), conservando `aria-label="producto carrito"` y renderizando el nombre exacto de cada ítem **una sola vez** (preserva `screen.getByText('Ibuprofeno 400mg')` en `Checkout.test.tsx:188,218,233`).
- **Badge `"Modo Pruebas"` (`§3.1 #8`):** visible en modo sandbox/test (`VITE_STRIPE_MODE !== 'live'` y clave no `pk_live_*`); oculto cuando `VITE_STRIPE_MODE === 'live'`.
- **Salvaguarda de `Checkout.test.tsx:187`:** conserva `<fieldset><legend>Entrega</legend>` con radios exactos `"En botica"` y `"A domicilio"` **sin añadir** otros nodos de texto visibles que coincidan con `/entrega|zona|dirección|direccion|retiro|delivery/i` mientras `metodo === 'retiro'`.
- **Manejo diferenciado de `HTTP 429` y `HTTP 409` (`§3.2 #5`):**
  - Ante `PagosApiError` con `status === 429`: muestra `role="alert"` con el mensaje del límite temporal (`err.detail`, p. ej. `"Demasiados inicios de checkout. Intente nuevamente."` — **distinto** de `MSG_OTHER`).
  - Ante `PagosApiError` con `status === 409`: muestra `role="alert"` con `err.detail` (receta pendiente, reserva vencida, techo guest IP — **distinto** de `MSG_OTHER`).
  - Mantiene intactos `MSG_INSUFFICIENT` (`"Su pago fue rechazado por saldo insuficiente. Por favor intente con otra tarjeta"`) y `MSG_OTHER` (`"El pago no pudo procesarse. Por favor intente con otra tarjeta"`) para rechazos Stripe (`result?.error`, `estadoPago.estado === 'rechazado'`) y fallos `5xx`/red.
- Conserva `"Finalizar compra"`, `aria-label="total"` (`Total: S/ XX.XX`), `aria-label="Tarjeta"` (`<CardElement />`), `"Procesando pago..."` (`role="status"`), `"Pagar ahora"`, `"Volver al carrito"` (`/carrito`) y confirmación inmediata `"¡Pago confirmado!"` con `#BL-...`, `S/ XX.XX` y `"Ver detalle del pedido"`.

### 3. Confirmación (`/pedidos/:numero`) — `Confirmacion.tsx`
- CSS Modules (`Confirmacion.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`), cero `const styles` inline, `<PageMain>`.
- Conserva `"¡Pago confirmado!"`, `#${pedido.numero}` (en `--font-mono`), `S/ ${pedido.monto.toFixed(2)}` (en `.tabular-nums`), `"Estado: {pedido.estado}"`, `"Entrega: {pedido.entrega} ({pedido.metodo_entrega})"`, lista `<ul>` de ítems y enlace `<Link to="/catalogo">Seguir comprando</Link>`.
- **Botón `"Copiar #pedido"` (`§3.1 #8`):** `type="button"`, copia `#${pedido.numero}` vía `navigator.clipboard?.writeText(...)` y muestra confirmación accesible `role="status"` (p. ej. `"Número de pedido copiado"`).
- **Política cerrada (`RF-04.2`):** cero botones de reembolso, devolución de dinero ni cancelación monetaria.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Export pagos | `PagosApiError` (`status`, `detail`) en `frontend/src/services/pagos.ts` | `EVALUACION-ARCH-REDISENO-UX.md:203` |
| CTA único carrito | `"Continuar al pago"` (botón único; sin `"Reservar y continuar"`) | `EVALUACION-ARCH-REDISENO-UX.md:156`, `KAN-22` |
| Redirección guest carrito | `/login?next=/checkout` | `EVALUACION-ARCH-REDISENO-UX.md:159-160`, `KAN-22` |
| Controles nuevos | `"Modo Pruebas"`, `"Copiar #pedido"`, `aria-label` con `"Disminuir cantidad"` / `"Aumentar cantidad"` en carrito | `KAN-22`, `EVALUACION-UX-ALCANCE.md:38,40` |
| Textos preservados | `"Productos en Oferta"`, `"Productos regulares"`, `"No hay productos en oferta."`, `"No hay productos regulares."`, `"Resumen del carrito"`, `"Finalizar compra"`, `"Entrega"`, `"En botica"`, `"A domicilio"`, `"Pagar ahora"`, `"Procesando pago..."`, `MSG_INSUFFICIENT`, `MSG_OTHER`, `"¡Pago confirmado!"`, `"Ver detalle del pedido"`, `"Seguir comprando"` | `Carrito.test.tsx`, `Checkout.test.tsx`, `Confirmacion.tsx` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: 21 archivos / 146 tests + nuevas pruebas `frontend/tests/Kan22CarritoCheckout.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan22CarritoCheckout.test.tsx`, `informes/TESTER-KAN-22.md` | `AGENTS.md` |
| **DEV** | `frontend/src/services/pagos.ts`, `frontend/src/pages/{Carrito,Checkout,Confirmacion}.{tsx,module.css}`, helpers en `frontend/src/**` (sin tests), `informes/DEV-KAN-22.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-22.md`, `informes/VEREDICTO-KAN-22.md` | `AGENTS.md` |

---

## Fuera del contrato (decide el DEV)

- Fusión (*cart merge*) de carrito `guest` → `autenticado` en backend (explicitamente fuera de alcance en `DT-07.1`).
- Diseño interno de CSS Modules y clases; cero dependencias npm nuevas y cero cambios en `backend/**`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 1C (`KAN-22` / `UX-T04`) | Pre-aprobación humana (13/12/2026) sobre `DT-07.1`, `PA-06`, `ADR-0013`, `ADR-0016` y `ADR-0021` | Usuario humano (pre-aprobado 13/12/2026) |
