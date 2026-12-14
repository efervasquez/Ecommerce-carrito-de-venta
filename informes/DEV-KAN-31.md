# Informe de Entrega DEV — KAN-31 (SV2-B3 Bloque 3: Catálogo en grilla responsive 3–4 cols, filtros rápidos, ordenamiento, Toasts flotantes y `EmptyState`)

- **Unidad:** `KAN-31` (`SV2-B3`, Épica `KAN-28` — Storefront V2)
- **Contrato:** `contratos/CONTRATO-KAN-31.md` v1.0 (Aprobado)
- **Rama:** `feat/kan-31-catalogo-grilla-filtros-toasts`
- **Rol:** `DEV` (caja negra estricta — sin lectura ni ejecución de `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`)

---

## 1. Resumen de entregables implementados

### 1.1 Sistema global de Toasts flotantes (`useToastStore` + `ToastViewport`)
- **`frontend/src/store/useToastStore.ts`**: Store Zustand exportando `useToastStore`, `ToastItem`, `ToastVariant` (`'success' | 'error' | 'info'`), `AddToastInput` y acciones `addToast({ message, variant = 'success', durationMs = 4000 })`, `removeToast(id)` y `clearToasts()` con limpieza determinista de timers.
- **`frontend/src/components/ui/ToastViewport.tsx` + `ToastViewport.module.css`**: Exportado desde `frontend/src/components/ui/index.ts` y montado en `frontend/src/App.tsx`. Renderiza `data-testid="toast-viewport"`, cada toast con `role={variant === 'error' ? 'alert' : 'status'}`, `aria-live="polite"`, ícono nominal `lucide-react` (`aria-hidden="true"`) y botón `aria-label="Cerrar notificación"`. Cero `style={{}}` inline.
- **Disparadores integrados (preservando mensajes inline existentes):**
  - `frontend/src/pages/Catalogo.tsx`: `addToast` al agregar al carrito (`success` / `error`).
  - `frontend/src/pages/DetalleProducto.tsx`: `addToast` al agregar al carrito (`success` / `error`).
  - `frontend/src/pages/Home.tsx`: `addToast` al agregar producto desde la vitrina `"Ofertas y Precios Bajos"` (`success` / `error`).
  - `frontend/src/pages/Confirmacion.tsx`: `addToast({ message: 'Número de pedido copiado', variant: 'success' })` al copiar `#pedido`.

### 1.2 Estados vacíos ilustrados (`EmptyState`)
- **`frontend/src/components/ui/EmptyState.tsx` + `EmptyState.module.css`**: Exportado desde `frontend/src/components/ui/index.ts` (`EmptyState`, `EmptyStateProps`), renderizando `data-testid="empty-state"` con ícono `aria-hidden="true"`, `title`, `description`, `action` y `role` opcionales, CSS Modules sin `style={{}}` inline.
- **Integraciones (conservando todos los textos exactos):**
  - `Catalogo.tsx`: estado sin resultados con `role="status"`, título `"No se encontraron productos."` y botón `"Ver todo el catálogo"`.
  - `Carrito.tsx` (+ `Carrito.module.css`): cuando el carrito está vacío (`totalItems === 0`), muestra `<EmptyState title="Tu carrito está vacío" action={<Link to="/catalogo">Explorar catálogo</Link>} />` conservando intactas las secciones `"Productos en Oferta"`, `"Productos regulares"` y el resumen lateral.
  - `Despacho.tsx`: listas vacías con `<EmptyState />` preservando `"No hay pedidos pendientes en la zona."` y `"No tienes pedidos asignados."`.
  - `BackofficeDespacho.tsx`: listas vacías con `<EmptyState />` preservando `"No hay pedidos para el filtro seleccionado."` y `"No hay pedidos con incidencia de stock."`.

### 1.3 Catálogo en grilla responsive virtualizada, `?q=`, filtros rápidos y ordenamiento (`Catalogo.tsx` + `Catalogo.module.css`)
- **Sincronización `?q=`:** lee y sincroniza `useSearchParams` al montar y al cambiar `?q=`; preserva `#catalog-search` con `type="text"` (único `role="textbox"`), botón `"Buscar"` y botón `"Limpiar búsqueda"` (`aria-label="Limpiar búsqueda"`) que limpia `?q=` y restablece el filtro rápido a `"Todos"`.
- **Grilla responsive virtualizada por filas (`1/2/3/4` cols):** calcula columnas según `window.innerWidth` (`< 640px: 1`, `640–1023px: 2`, `1024–1359px: 3`, `>= 1360px: 4`), agrupa en filas y virtualiza con `useVirtualizer` preservando `ref={virtualizer.measureElement}`, `data-index={virtualItem.index}`, `getItemKey`, `data-cols={columns}`, **sin** `height: virtualItem.size`, y scroll infinito continuo por `next_cursor` sin dispara prematuro a `scrollTop = 0`.
- **5 chips de filtro rápido (`role="group" aria-label="Filtros rápidos"`):** botones `type="button"` con `aria-pressed` y `data-filter`:
  1. `"Todos"` (`todos`)
  2. `"En oferta"` (`oferta`)
  3. `"Solo precios bajos"` (`precios_bajos`, `aria-label="Filtrar por Precios bajos"`)
  4. `"Venta libre"` (`venta_libre`)
  5. `"Con prescripción (Rx)"` (`receta`, `aria-label="Filtrar por Requiere receta"`)
- **Selector `#catalog-sort` (`Ordenar por`):** opciones `relevancia` (`"Relevancia"`), `precio_asc` (`"Menor precio"` por precio final efectivo) y `descuento_desc` (`"Mayor descuento"`).
- **Sin contador duplicado en `StorefrontLayout`:** utiliza `useInsideShell()` para ocultar el enlace local `Carrito: N` cuando `insideShell === true` y conservarlo cuando `insideShell === false`.

---

## 2. Verificaciones ejecutadas

1. **Build de producción (`tsc && vite build`)**:
   - Comando: `Set-Location frontend; npm run build`
   - Resultado: **EXIT 0** (0 errores TypeScript, 0 dependencias npm nuevas).
2. **Invariantes estáticas**:
   - Cero `import *` desde `lucide-react`.
   - Cero `style={{` inline en `ToastViewport.tsx` y `EmptyState.tsx`.
   - Confirmada ausencia de `height: virtualItem.size` y presencia de `#catalog-search` (`type="text"`), `#catalog-sort` y `data-cols={columns}` en `Catalogo.tsx`.
3. **Cumplimiento de caja negra y propiedad de rutas**:
   - No se leyó, modificó ni ejecutó `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx` ni ningún archivo bajo `frontend/tests/**`.
   - No se tocaron `backend/**`, `SECURITY-REPORT.md`, `accesos_user.txt`, `contratos/**`, `docs/**` ni `adrs/**`.

---

## 3. Arbitraje Vuelta 1 (Blindaje defensivo en `Catalogo.tsx` ante respuesta sin `items`)
- **Hallazgo:** Cuando el mock de `/api/v1/catalogo` devuelve `{}` sin propiedad `items` (`Kan19Fase0.test.tsx`), `pages.flatMap((page) => page.items)` producía `[undefined]` y `getItemKey` lanzaba `TypeError: Cannot read properties of undefined (reading 'id')`.
- **Corrección aplicada (`frontend/src/pages/Catalogo.tsx`):**
  - `products` ahora normaliza defensivamente con `(catalogQuery.data?.pages ?? []).flatMap((page) => (Array.isArray(page?.items) ? page.items : [])).filter((product): product is ProductoCatalogo => Boolean(product && typeof product === 'object'))`.
  - `getNextPageParam` usa `lastPage?.has_next`.
  - `getItemKey` usa `rows[index]?.map((product, idx) => product?.id ?? idx).join('-') ?? index`.
- **Verificación post-corrección:** `cd frontend && npm run build` ejecutado nuevamente con **EXIT 0**.
