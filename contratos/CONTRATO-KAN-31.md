# CONTRATO — KAN-31 [SV2-B3] Bloque 3: Catálogo en grilla responsive 3–4 columnas, filtros rápidos, ordenamiento, Toasts flotantes y estados vacíos (`EmptyState`)

**Tipo:** Feature / Rediseño UI (Solo Frontend)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, pre-aprobación humana Épica `KAN-28` Storefront V2 sobre `ADR-0010`, `ADR-0021` y `PA-UX-02`)  
**Origen:** Jira `KAN-31` (`SV2-B3`, Épica `KAN-28`) · `adrs/0010-catalogo-fuzzy-search.md` · `adrs/0021-arquitectura-ui-design-system.md` · `AGENTS.md`  
**Rama:** `feat/kan-31-catalogo-grilla-filtros-toasts` (encadenada sobre `feat/kan-30-home-header-drawer-footer-auth` `5c1f26e`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-31` (`SV2-B3`, Épica `KAN-28`) | Define Bloque 3: Catálogo en grilla responsive (`1/2/3/4` columnas) virtualizada por filas con `@tanstack/react-virtual` (`measureElement`), lectura de `?q=`, chips de filtro rápido, ordenamiento, eliminación del contador duplicado dentro de `StorefrontLayout`, sistema global de Toasts flotantes y componente `EmptyState` ilustrado. |
| `frontend/src/pages/{Catalogo,DetalleProducto,Home,Carrito,Confirmacion,Despacho,BackofficeDespacho}.tsx`, `frontend/src/layouts/ShellContext.tsx` y `frontend/src/App.tsx` | Estado actual y hook `useInsideShell()` ya disponible para distinguir montaje dentro de `StorefrontLayout` vs montaje aislado en pruebas. |
| `frontend/tests/{Catalogo,Kan21CatalogoDetalle,DetalleProducto,Carrito,Kan22CarritoCheckout,Despacho,BackofficeDespacho,Kan25Despacho}.test.tsx` | Contratos de regresión vigentes (incluido `#catalog-search` como único `role="textbox"`, `measureElement` + `data-index` + `getItemKey` sin `height: virtualItem.size`, y unicidad textual de badges `"Precios bajos"` y `"Requiere receta"` en las tarjetas). |

---

## Interfaz observable

- **Rutas SPA afectadas:** `/catalogo` (con soporte `?q=`), `/catalogo/productos/:id`, `/`, `/carrito`, `/pedidos/:numero`, `/despacho`, `/backoffice/despacho`.
- **Nuevos artefactos públicos:**
  - `frontend/src/store/useToastStore.ts` (`useToastStore`)
  - `frontend/src/components/ui/ToastViewport.tsx` + `ToastViewport.module.css` (exportado desde `src/components/ui/index.ts`, montado en `App.tsx`)
  - `frontend/src/components/ui/EmptyState.tsx` + `EmptyState.module.css` (exportado desde `src/components/ui/index.ts`)
- **Backend y dependencias:** Cero cambios en `backend/**` y cero paquetes npm nuevos.

---

## Comportamiento observable

### 1. Catálogo en grilla responsive, `?q=`, filtros rápidos y ordenamiento (`Catalogo.tsx` + `Catalogo.module.css`)

- **Soporte `?q=` en URL:**
  - Al montar en `/catalogo?q=Amoxicilina` (o al cambiar `?q=` desde Home/Header), precarga `#catalog-search` con `"Amoxicilina"` y consulta `GET /api/v1/catalogo/buscar?q=Amoxicilina&limit=8`.
  - Mantiene `#catalog-search` con `type="text"` (único `role="textbox"` en `Catalogo.tsx`, preservando `Catalogo.test.tsx:200`), botón `"Buscar"` y botón `"Limpiar búsqueda"` (`type="button"`, `aria-label="Limpiar búsqueda"`), que además limpia `?q=` y restablece el filtro rápido a `"Todos"`.
- **Grilla multi-columna responsive virtualizada por filas (`@tanstack/react-virtual` + `measureElement`):**
  - Determina el número de columnas según el ancho (`window.innerWidth` / contenedor): `1` (`< 640px`), `2` (`640px–1023px`), `3` (`1024px–1359px`), `4` (`>= 1360px`).
  - Agrupa los productos filtrados/ordenados en filas de `columns` ítems y virtualiza las filas con `useVirtualizer`, manteniendo **`virtualizer.measureElement`**, **`data-index={virtualItem.index}`**, **`getItemKey`** y **SIN** `height: virtualItem.size` (`Kan21CatalogoDetalle.test.tsx:236-243`), además de `data-cols={columns}` en el contenedor de grilla de cada fila.
  - Preserva el scroll infinito continuo con `next_cursor` (sin paginación `ADR-0010`), coexistencia simultánea de badges (`PA-UX-02`), precio regular tachado `<del>` + precio descontado, y fallback `PRODUCT_PLACEHOLDER_URL`.
- **Chips de filtro rápido en cliente (`role="group" aria-label="Filtros rápidos"`):**
  - 5 botones `type="button"` con `aria-pressed={activo}` y `data-filter`:
    1. `"Todos"` (`data-filter="todos"`, activo por defecto)
    2. `"En oferta"` (`data-filter="oferta"` — muestra solo `descuento_porcentaje > 0`)
    3. `"Solo precios bajos"` (`data-filter="precios_bajos"`, `aria-label="Filtrar por Precios bajos"` — muestra solo `precios_bajos === true`) *(texto distinto de la cadena exacta `"Precios bajos"` para preservar `getByText('Precios bajos')` de `Catalogo.test.tsx:222` y `Kan21CatalogoDetalle.test.tsx:369`)*
    4. `"Venta libre"` (`data-filter="venta_libre"` — muestra solo `!requiere_receta`)
    5. `"Con prescripción (Rx)"` (`data-filter="receta"`, `aria-label="Filtrar por Requiere receta"` — muestra solo `requiere_receta === true`) *(texto sin la subcadena `"receta"` para preservar `getByText(/requiere receta|receta/i)` de `Catalogo.test.tsx:223` y `getByText('Requiere receta')` de `Kan21CatalogoDetalle.test.tsx:371`)*
- **Selector de ordenamiento (`#catalog-sort`):**
  - `<label htmlFor="catalog-sort">Ordenar por</label>` + `<select id="catalog-sort">` con 3 opciones exactas:
    - `value="relevancia"` → `"Relevancia"` (orden devuelto por la API)
    - `value="precio_asc"` → `"Menor precio"` (orden ascendente por precio final efectivo `precio_regular * (1 - descuento_porcentaje / 100)`)
    - `value="descuento_desc"` → `"Mayor descuento"` (orden descendente por `descuento_porcentaje`)
- **Sin contador duplicado en `StorefrontLayout`:**
  - Usa `useInsideShell()` (`frontend/src/layouts/ShellContext.tsx`): cuando `insideShell === true`, **NO** renderiza el enlace local `Carrito: {cartCount}` en la cabecera de `Catalogo`; cuando `insideShell === false` (montaje aislado en pruebas unitarias como `Catalogo.test.tsx`), **SÍ** lo renderiza.

### 2. Sistema global de Toasts flotantes (`useToastStore` + `ToastViewport`)

- **Store (`frontend/src/store/useToastStore.ts`):**
  - Exporta `useToastStore`, `ToastItem`, `ToastVariant` (`'success' | 'error' | 'info'`).
  - Métodos: `addToast({ message, variant = 'success', durationMs = 4000 })`, `removeToast(id)`, `clearToasts()`.
- **Componente (`frontend/src/components/ui/ToastViewport.tsx` + `ToastViewport.module.css`):**
  - Exportado desde `frontend/src/components/ui/index.ts` y montado en `frontend/src/App.tsx`.
  - Contenedor flotante `data-testid="toast-viewport"` (CSS Modules, cero `style={{}}` inline).
  - Cada toast se renderiza con `role={toast.variant === 'error' ? 'alert' : 'status'}`, `aria-live="polite"`, texto `toast.message` y botón `type="button"` `aria-label="Cerrar notificación"` que elimina ese toast.
- **Disparadores integrados (conservando mensajes inline existentes para montajes aislados):**
  - `Catalogo.tsx`: al agregar al carrito → `addToast({ message: 'Producto agregado al carrito.', variant: 'success' })` (y `variant: 'error'` en error).
  - `DetalleProducto.tsx`: al agregar al carrito → `addToast({ message: 'Producto agregado al carrito.', variant: 'success' })`.
  - `Home.tsx`: al agregar producto desde la vitrina `"Ofertas y Precios Bajos"` → `addToast({ message: 'Producto agregado al carrito.', variant: 'success' })`.
  - `Confirmacion.tsx`: al copiar `#pedido` exitosamente → `addToast({ message: 'Número de pedido copiado', variant: 'success' })`.

### 3. Estados vacíos ilustrados (`EmptyState`)

- **Componente (`frontend/src/components/ui/EmptyState.tsx` + `EmptyState.module.css`):**
  - Exportado desde `frontend/src/components/ui/index.ts` (`EmptyState`, `EmptyStateProps`).
  - Props: `title: string`, `description?: string`, `icon?: React.ReactNode`, `action?: React.ReactNode`, `role?: 'status'`, `className?: string`.
  - Renderiza bloque `data-testid="empty-state"` con ilustración/ícono clínico (`aria-hidden="true"`), título, descripción opcional y CTA opcional; CSS Modules sin `style={{}}` inline.
- **Integración:**
  - `Catalogo.tsx`: estado sin productos (por búsqueda o por filtro rápido) usa `<EmptyState title="No se encontraron productos." ... action={<Button variant="secondary" onClick={clearSearch}>Ver todo el catálogo</Button>} />`.
  - `Carrito.tsx`: cuando el carrito está completamente vacío (`items_oferta.length === 0 && items_regulares.length === 0`), muestra `<EmptyState title="Tu carrito está vacío" ... action={<Link to="/catalogo">Explorar catálogo</Link>} />` conservando los encabezados/mensajes requeridos por `Carrito.test.tsx` y `Kan22CarritoCheckout.test.tsx`.
  - `Despacho.tsx` y `BackofficeDespacho.tsx`: usan `<EmptyState />` en listas vacías preservando textualmente `"No hay pedidos pendientes en la zona."`, `"No hay pedidos para el filtro seleccionado."` y `"No hay pedidos con incidencia de stock."`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Chips de filtro rápido | `data-filter`: `todos`, `oferta`, `precios_bajos`, `venta_libre`, `receta`; textos `"Todos"`, `"En oferta"`, `"Solo precios bajos"`, `"Venta libre"`, `"Con prescripción (Rx)"` con `aria-pressed` | Jira `KAN-31` §1 · `Catalogo.test.tsx` |
| Selector de ordenamiento | `#catalog-sort` (`Ordenar por`), valores `relevancia` (`"Relevancia"`), `precio_asc` (`"Menor precio"`), `descuento_desc` (`"Mayor descuento"`) | Jira `KAN-31` §1 |
| Toasts globales | `useToastStore` en `src/store/useToastStore.ts`; `ToastViewport` exportado en `src/components/ui/index.ts`, `data-testid="toast-viewport"`, botón `aria-label="Cerrar notificación"` | Jira `KAN-31` §2 |
| Estado vacío | `EmptyState` exportado en `src/components/ui/index.ts`, `data-testid="empty-state"` | Jira `KAN-31` §3 |

---

## Pruebas existentes que deben seguir 100 % en verde

```powershell
cd frontend
npm test
npm run build
```

*(Base a preservar: **28 archivos / 215 tests PASS** + nuevas pruebas `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`, `informes/TESTER-KAN-31.md` | `AGENTS.md` |
| **DEV** | `frontend/src/store/useToastStore.ts`, `frontend/src/components/ui/{ToastViewport,EmptyState}.{tsx,module.css}`, `frontend/src/components/ui/index.ts`, `frontend/src/App.tsx`, `frontend/src/pages/{Catalogo,DetalleProducto,Home,Carrito,Confirmacion,Despacho,BackofficeDespacho}.{tsx,module.css}`, `informes/DEV-KAN-31.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-31.md`, `informes/VEREDICTO-KAN-31.md` | `AGENTS.md` |

> **Exclusiones estrictas:** No tocar `backend/**`, tests existentes, `accesos_user.txt` ni `SECURITY-REPORT.md`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial `KAN-31` (`SV2-B3` Bloque 3) | Pre-aprobación humana Épica `KAN-28` (2026-12-14) sobre `ADR-0010`, `ADR-0021` y `PA-UX-02` | Usuario humano (2026-12-14) |
