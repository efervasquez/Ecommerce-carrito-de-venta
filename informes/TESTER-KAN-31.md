# Informe de Entrega — TESTER (KAN-31 / SV2-B3)

**Unidad:** `KAN-31` (`SV2-B3`, Épica `KAN-28` — Storefront V2) — Bloque 3: Catálogo en grilla responsive 3–4 columnas, filtros rápidos, ordenamiento, Toasts flotantes y estados vacíos (`EmptyState`)  
**Documento base:** `contratos/CONTRATO-KAN-31.md` (v1.0, Aprobado 2026-12-14)  
**Tipo de tarea:** Feature / Rediseño UI solo Frontend (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-31-catalogo-grilla-filtros-toasts`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan31CatalogoGrillaToasts.test.tsx` — 9 tests)

| Sección del contrato (`CONTRATO-KAN-31.md` v1.0) | Prueba | Estado de entrega |
|---|---|---|
| **§1 `Catalogo.tsx` — Lectura de `?q=Amoxicilina` desde URL precargando `#catalog-search` y disparando `GET` catálogo** | `1. Catálogo en grilla responsive...` › `lee ?q=Amoxicilina desde URL precargando #catalog-search y disparando GET catálogo con q=Amoxicilina` | **PASS** |
| **§1 `Catalogo.tsx` — Virtualización por filas (`measureElement`, `data-index`, `getItemKey`, sin `height: virtualItem.size`, `data-cols` responsive `4` en `1440px` y `1` en `500px`)** | `1. Catálogo en grilla responsive...` › `virtualiza por filas con measureElement, data-index, getItemKey, sin height: virtualItem.size y con data-cols responsive` | **PASS** |
| **§1 `Catalogo.tsx` — Chips de filtro rápido (`todos`, `oferta`, `precios_bajos`, `venta_libre`, `receta` con `aria-pressed`)** | `1. Catálogo en grilla responsive...` › `chips de filtro rápido (todos, oferta, precios_bajos, venta_libre, receta con aria-pressed) filtran correctamente` | **PASS** |
| **§1 `Catalogo.tsx` — Selector `#catalog-sort` (`relevancia`, `precio_asc`, `descuento_desc`)** | `1. Catálogo en grilla responsive...` › `selector #catalog-sort (relevancia, precio_asc, descuento_desc) reordena por precio efectivo y por descuento` | **PASS** |
| **§1 `Catalogo.tsx` — Sin contador `Carrito: N` duplicado dentro de `StorefrontLayout` (`useInsideShell()`), presente en montaje aislado** | `1. Catálogo en grilla responsive...` › `omite contador Carrito: N local dentro de StorefrontLayout pero lo mantiene en montaje aislado` | **PASS** |
| **§2 `useToastStore` + `ToastViewport` (`data-testid="toast-viewport"`, `role="status"`/`"alert"`, botón `"Cerrar notificación"`, sin estilos inline)** | `2. Sistema global de Toasts flotantes...` › `useToastStore (addToast, removeToast, clearToasts) y ToastViewport (role status/alert y Cerrar notificación)` | **PASS** |
| **§2 Disparadores de toast en `Catalogo`, `DetalleProducto`, `Home` y `Confirmacion`** | `2. Sistema global de Toasts flotantes...` › `agregar al carrito en Catalogo, DetalleProducto y Home y copiar #pedido en Confirmacion disparan toast en useToastStore` | **PASS** |
| **§3 `EmptyState` exportado desde `components/ui` (`data-testid="empty-state"`, sin estilos inline)** | `3. Componente EmptyState...` › `EmptyState se exporta desde components/ui y renderiza data-testid="empty-state" sin estilos inline` | **PASS** |
| **§3 Integración de `EmptyState` en `Catalogo`, `Carrito`, `Despacho` y `BackofficeDespacho` preservando textos exactos** | `3. Componente EmptyState...` › `Catalogo sin resultados, Carrito vacío, Despacho y BackofficeDespacho sin pedidos renderizan EmptyState preservando textos exactos` | **PASS** *(corregida en Arbitraje Vuelta 1)* |

### No-regresión ejecutada (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Catalogo.test.tsx` | 7 | **PASS** |
| `frontend/tests/Kan21CatalogoDetalle.test.tsx` | 10 | **PASS** |
| `frontend/tests/Carrito.test.tsx` | 5 | **PASS** |
| `frontend/tests/Kan22CarritoCheckout.test.tsx` | 11 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-31` + regresión de Catálogo y Carrito:

```powershell
cd frontend
npx vitest run tests/Kan31CatalogoGrillaToasts.test.tsx tests/Catalogo.test.tsx tests/Kan21CatalogoDetalle.test.tsx tests/Carrito.test.tsx tests/Kan22CarritoCheckout.test.tsx
```

Suite completa + build (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
npm run build
```

---

## 3. Evidencia de compilación y ejecución

### 3.1 Ejecución inicial en paralelo con DEV (previa al cierre DEV)

```text
cd frontend
npx vitest run tests/Kan31CatalogoGrillaToasts.test.tsx tests/Catalogo.test.tsx tests/Kan21CatalogoDetalle.test.tsx tests/Carrito.test.tsx tests/Kan22CarritoCheckout.test.tsx

 ✓ tests/Catalogo.test.tsx (7 tests) 1738ms
 ✓ tests/Carrito.test.tsx (5 tests) 1929ms
 ✓ tests/Kan21CatalogoDetalle.test.tsx (10 tests) 2194ms
 ✓ tests/Kan22CarritoCheckout.test.tsx (11 tests) 2722ms
 ❯ tests/Kan31CatalogoGrillaToasts.test.tsx (9 tests | 7 failed) 3520ms

 Test Files  1 failed | 4 passed (5)
      Tests  7 failed | 35 passed (42)
   Duration  8.48s
```

### 3.2 Arbitraje — Vuelta 1 (corrección de carrera asíncrona y corrida 100 % en verde)

- **Dictamen del LEAD:** Se apartó la prueba por carrera asíncrona en `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx` (bloques `Despacho` y `BackofficeDespacho`). En `Despacho`, `miosQuery` montaba primero el `EmptyState` (`"No tienes pedidos asignados."`) antes de que resolviera `pendientesQuery` (`"No hay pedidos pendientes en la zona."`), haciendo que `await screen.findAllByTestId('empty-state')` resolviera antes de que apareciera el segundo `EmptyState`.
- **Corrección aplicada (solo en `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`):** Se envolvieron las verificaciones de `despEmpties` (`Despacho`) y `boEmpties` (`BackofficeDespacho`) en `await waitFor(() => { ... })` consultando `screen.getAllByTestId('empty-state')` hasta que el texto esperado (`"No hay pedidos pendientes en la zona."` / `"No hay pedidos para los filtros seleccionados."`) esté presente.
- **Resultado verificado en verde (100 %):**

```text
cd frontend
npx vitest run tests/Kan31CatalogoGrillaToasts.test.tsx tests/Catalogo.test.tsx tests/Kan21CatalogoDetalle.test.tsx tests/Carrito.test.tsx tests/Kan22CarritoCheckout.test.tsx

 ✓ tests/Catalogo.test.tsx (7 tests) 1766ms
 ✓ tests/Carrito.test.tsx (5 tests) 2248ms
 ✓ tests/Kan21CatalogoDetalle.test.tsx (10 tests) 2441ms
 ✓ tests/Kan22CarritoCheckout.test.tsx (11 tests) 2959ms
 ✓ tests/Kan31CatalogoGrillaToasts.test.tsx (9 tests) 4657ms

 Test Files  5 passed (5)
      Tests  42 passed (42)
   Duration  13.64s
```

---

## 4. `NO VERIFICADO`

- Comportamiento visual de la grilla CSS multi-columna (`1/2/3/4` columnas con tarjetas uniformes), animación de entrada/salida de `ToastViewport` y estilos responsive en navegador real (`jsdom` no computa estilos CSS Modules).
- Corrida completa de los 29 archivos y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`
  - `informes/TESTER-KAN-31.md`
- No se modificaron tests existentes, `frontend/src/**`, `backend/**`, `accesos_user.txt` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
