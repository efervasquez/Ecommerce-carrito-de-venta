# Informe de Entrega — TESTER (KAN-22 / UX-T04)

**Unidad:** `KAN-22` (`UX-T04`) — Fase 1C: Rediseño Carrito (`HU-05` CTA unificado respetando `PA-06`/`DT-07`) y Checkout Stripe / Confirmación (`HU-07` manejo `429`/`409`)  
**Documento base:** `contratos/CONTRATO-KAN-22.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-22-fase1c-carrito-checkout`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan22CarritoCheckout.test.tsx` — 11 tests)

| Sección del contrato (`CONTRATO-KAN-22.md` v1.0) | Prueba | Estado de entrega |
|---|---|---|
| **§1 Carrito — Orden Ofertas → Regulares, moneda `S/`, `% DSCTO`, CTA único sin `"Reservar y continuar"`** | `1. Carrito (/carrito) — Carrito.tsx` › `muestra Ofertas antes que Regulares, moneda unificada S/, % DSCTO y CTA único sin "Reservar y continuar"` | Escrita y validada (**PASS**) |
| **§1 Carrito — Stepper `"Disminuir cantidad"` / `"Aumentar cantidad"` disparando `PATCH`** | `1. Carrito (/carrito) — Carrito.tsx` › `botones stepper "Disminuir cantidad" y "Aumentar cantidad" junto a spinbutton disparan PATCH` | Escrita y validada (**PASS**) |
| **§1 Carrito — CTA `"Continuar al pago"` autenticado → `/checkout` SIN `POST /api/v1/checkout` (`PA-06`)** | `1. Carrito (/carrito) — Carrito.tsx` › `CTA "Continuar al pago" con usuario autenticado navega directo a /checkout SIN llamar POST /api/v1/checkout (PA-06)` | Escrita y validada (**PASS**) |
| **§1 Carrito — CTA `"Continuar al pago"` `guest` sin reserva → `POST /api/v1/checkout` + `/login?next=/checkout`** | `1. Carrito (/carrito) — Carrito.tsx` › `CTA "Continuar al pago" con guest sin reserva llama POST /api/v1/checkout y redirige a /login?next=/checkout` | Escrita y validada (**PASS**) |
| **§1 Carrito — CTA `"Continuar al pago"` `guest` con reserva activa → `/login?next=/checkout` SIN re-invocar `POST /api/v1/checkout`** | `1. Carrito (/carrito) — Carrito.tsx` › `CTA "Continuar al pago" con guest y reserva ya activa redirige a /login?next=/checkout SIN re-invocar POST /api/v1/checkout` | Escrita y validada (**PASS**) |
| **§1 Carrito — CTA `"Continuar al pago"` `guest` ante `409` o `429` → `role="alert"` sin redirigir** | `1. Carrito (/carrito) — Carrito.tsx` › `CTA "Continuar al pago" con guest ante error 409 o 429 muestra role="alert" sin redirigir` | Escrita y validada (**PASS**) |
| **§2 `services/pagos.ts` — `PagosApiError` (`status`, `detail`)** | `2. Pagos (services/pagos.ts) y Checkout (/checkout) — Checkout.tsx` › `services/pagos.ts exporta PagosApiError con status y detail` | Escrita y validada (**PASS**) |
| **§2 Checkout — Lista completa de múltiples ítems sin duplicar texto exacto + badge `"Modo Pruebas"` según `VITE_STRIPE_MODE`** | `2. Pagos (services/pagos.ts) y Checkout (/checkout) — Checkout.tsx` › `muestra lista completa de múltiples ítems sin duplicar nombres exactos y condiciona badge "Modo Pruebas" a VITE_STRIPE_MODE` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§2 Checkout — Manejo diferenciado `HTTP 429` y `HTTP 409` mostrando `detail` (NO `MSG_OTHER`) + `credentials: 'include'`** | `2. Pagos (services/pagos.ts) y Checkout (/checkout) — Checkout.tsx` › `maneja HTTP 429 y HTTP 409 en Checkout mostrando detail (NO MSG_OTHER) y enviando credentials: "include"` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 Confirmación — Botón `"Copiar #pedido"` con portapapeles + `role="status"` y cero botones de reembolso (`RF-04.2`)** | `3. Confirmación (/pedidos/:numero) — Confirmacion.tsx` › `muestra el pedido, botón "Copiar #pedido" copia al portapapeles con confirmación role="status" y cero botones de reembolso` | Escrita (pendiente cierre DEV en `veredicto`) |
| **Arquitectura UI (`ADR-0021`) — CSS Modules, cero `const styles`, cero `placehold.co`, cero `import * lucide-react`** | `4. Arquitectura UI ADR-0021 en Carrito, Checkout y Confirmacion` › `elimina const styles inline, usa CSS Modules (*.module.css), cero placehold.co y cero import * lucide-react` | Escrita (pendiente cierre DEV en `veredicto`) |

### No-regresión de pruebas existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Carrito.test.tsx` | 5 | **PASS** |
| `frontend/tests/Checkout.test.tsx` | 4 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-22` + suites base de Carrito y Checkout:

```powershell
cd frontend
npx vitest run tests/Kan22CarritoCheckout.test.tsx tests/Carrito.test.tsx tests/Checkout.test.tsx
```

Suite completa del proyecto (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
```

---

## 3. Evidencia de compilación y ejecución en paralelo con DEV

```text
cd frontend
npx vitest run tests/Kan22CarritoCheckout.test.tsx tests/Carrito.test.tsx tests/Checkout.test.tsx

 ✓ tests/Checkout.test.tsx (4 tests) 968ms
 ✓ tests/Carrito.test.tsx (5 tests) 994ms
 ❯ tests/Kan22CarritoCheckout.test.tsx (11 tests | 4 failed) 1716ms

 Test Files  1 failed | 2 passed (3)
      Tests  4 failed | 16 passed (20)
   Duration  4.32s
```

> **Nota (`PLAYBOOK-TESTER.md`):** Los 11 tests compilan y recolectan sin errores de sintaxis ni entorno. Las 4 fallas actuales corresponden a partes de `Checkout.tsx` y `Confirmacion.tsx` aún en desarrollo en paralelo por el DEV y **no se interpretan ni reportan como hallazgo**; se evalúan en `veredicto` tras la entrega del DEV.

---

## 4. `NO VERIFICADO`

- Layout visual responsive de 2 columnas (`66%/34%` en Carrito, `62%/38%` en Checkout a `1440px`) vs 1 columna (`375px`) y tipografía `--font-mono` / `.tabular-nums` en navegador real (`jsdom` no computa estilos CSS Modules).
- Corrida completa de la suite total y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan22CarritoCheckout.test.tsx`
  - `informes/TESTER-KAN-22.md`
- No se modificaron `Carrito.test.tsx`, `Checkout.test.tsx`, `frontend/src/**`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
