# Informe DEV — KAN-22 (UX-T04): Fase 1C Rediseño Carrito (`HU-05` CTA unificado `PA-06`) y Checkout Stripe / Confirmación (`HU-07` manejo `429`/`409`)

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-22.md` (v1.0, Aprobado)
- **Wireframes / Evaluación ARCH:** `docs/ux/wireframes/HU-05.md`, `docs/ux/wireframes/HU-07.md`, `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` §2.1 `#2` y `#4`
- **ADRs aplicados:** `ADR-0013` (Stripe), `ADR-0016` (anti-abuso / reserva `PA-06`), `ADR-0021` (CSS Modules, primitivas UI, `lucide-react` nominal)
- **Rama:** `feat/kan-22-fase1c-carrito-checkout`

---

## 1. Resumen de lo implementado

1. **Servicio de pagos (`frontend/src/services/pagos.ts`):**
   - Exportada la clase tipada `PagosApiError extends Error` con propiedades `status: number` y `detail: string`.
   - Agregado `credentials: 'include'` en `fetch` para coherencia con la cookie `guest_session_id` y parseo seguro de respuestas JSON de error.
2. **Carrito (`/carrito`) — `Carrito.tsx` + `Carrito.module.css`:**
   - Eliminado `const styles` inline; migrado a CSS Modules responsive (`66% / 34%` desktop, `1` columna móvil), `<PageMain>`, primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `PRODUCT_PLACEHOLDER_URL`) e íconos nominales de `lucide-react` (`aria-hidden={true}`).
   - Conserva orden prioritario obligatorio (`RF-03.3`): `<section aria-labelledby="ofertas-title">Productos en Oferta</section>` SIEMPRE antes de `<section aria-labelledby="regulares-title">Productos regulares</section>`, mensajes vacíos exactos y `<LeerReceta />`.
   - Moneda unificada en `S/` con `.tabular-nums`, precio regular tachado + badge `{N}% DSCTO` en ofertas.
   - Controles stepper `Disminuir cantidad` y `Aumentar cantidad` junto al `spinbutton` `#cantidad-{id}` respetando `1..stock_disponible`, más botón `"Eliminar"`.
   - **CTA único `"Continuar al pago"` (retirado `"Reservar y continuar"`), respetando `PA-06` y `DT-07.1`:**
     - **Autenticado (`useAuthStore.accessToken` o `localStorage.getItem('access_token')`):** navega directo a `/checkout` **sin** invocar `POST /api/v1/checkout`.
     - **`guest` con `reserva_expira_en === null`:** invoca `POST /api/v1/checkout`, actualiza la query `['carrito']` y redirige a `/login?next=/checkout`; ante error (`409` / `429`), muestra `role="alert"` sin redirigir.
     - **`guest` con `reserva_expira_en !== null`:** redirige directo a `/login?next=/checkout` **sin** re-invocar `POST /api/v1/checkout`.
3. **Checkout (`/checkout`) — `Checkout.tsx` + `Checkout.module.css`:**
   - Eliminado `const styles` inline; layout responsive 2 columnas (`62% / 38%` desktop) / 1 columna móvil con `<PageMain>` y primitivas UI.
   - Muestra **todos** los ítems del carrito (`items_oferta` + `items_regulares`) con `aria-label="producto carrito"` y el nombre exacto de cada producto una sola vez (sin duplicación).
   - Badge `"Modo Pruebas"` evaluado dinámicamente en modo sandbox y oculto si `VITE_STRIPE_MODE === 'live'` o la clave inicia con `pk_live_`.
   - Conserva `<fieldset><legend>Entrega</legend>` con radios exactos `"En botica"` y `"A domicilio"` sin textos adicionales que coincidan con `/entrega|zona|dirección|direccion|retiro|delivery/i` mientras `metodo === 'retiro'`.
   - **Manejo diferenciado `429` y `409`:** ante `PagosApiError` con `status === 429` o `status === 409` muestra `err.detail` en `AlertBanner` (`role="alert"`, distinto de `MSG_OTHER`), preservando `MSG_INSUFFICIENT` y `MSG_OTHER` para rechazos Stripe y fallos `5xx`/red.
4. **Confirmación (`/pedidos/:numero`) — `Confirmacion.tsx` + `Confirmacion.module.css`:**
   - Eliminado `const styles` inline; migrado a CSS Modules, `<PageMain>` y primitivas UI.
   - Código `#${pedido.numero}` en `--font-mono`, monto en `.tabular-nums`, badge `Estado: {pedido.estado}`, `Entrega: {pedido.entrega} ({pedido.metodo_entrega})`, lista `<ul>` de ítems y enlace `<Link to="/catalogo">Seguir comprando</Link>`.
   - Botón `"Copiar #pedido"` (`type="button"`) que invoca `navigator.clipboard?.writeText('#...')` y anuncia confirmación en `role="status"` (`"Número de pedido copiado"`).
   - Cero botones de reembolso, devolución de dinero o cancelación monetaria (`RF-04.2`).

---

## 2. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (sin errores de TypeScript ni nuevas dependencias npm).
- Comprobación estática sobre `Carrito.tsx`, `Checkout.tsx`, `Confirmacion.tsx`:
  - `const styles`: 0 ocurrencias.
  - `"Reservar y continuar"`: 0 ocurrencias.
  - `placehold.co`: 0 ocurrencias.
  - `import *` desde `lucide-react`: 0 ocurrencias.
  - `<main>` crudos: 0 ocurrencias.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`, ni se modificaron `backend/**`, `contratos/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno opcionales:** `VITE_STRIPE_MODE` (`'live'` oculta el badge `"Modo Pruebas"` en `/checkout`; cualquier otro valor o ausencia lo muestra salvo clave `pk_live_*`).
- **Migraciones / Backend:** Ninguna.
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `/carrito` como invitado y como autenticado: verificar sección `Productos en Oferta` arriba, moneda `S/`, steppers `-`/`+` y comportamiento del botón único `"Continuar al pago"`.
  3. Abrir `/checkout`: verificar lista completa de ítems, badge `"Modo Pruebas"`, radios `En botica` / `A domicilio`, `<CardElement />` y alertas `429`/`409`.
  4. Abrir `/pedidos/BL-10045`: verificar `#BL-10045` en fuente monoespaciada, botón `"Copiar #pedido"` y ausencia de botones de reembolso.
