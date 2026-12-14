# Informe DEV — KAN-21 (UX-T03): Fase 1B Rediseño Catálogo Fuzzy Search (`HU-03` con `measureElement`) y Detalle de Producto (`HU-04`)

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-21.md` (v1.0, Aprobado)
- **Wireframes / Evaluación ARCH:** `docs/ux/wireframes/HU-03.md`, `docs/ux/wireframes/HU-04.md`, `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` §1.5
- **ADRs aplicados:** `ADR-0010` (scroll infinito), `ADR-0021` (CSS Modules, `measureElement`, primitivas UI, `lucide-react` nominal, `PRODUCT_PLACEHOLDER_URL`)
- **Rama:** `feat/kan-21-fase1b-catalogo-detalle`

---

## 1. Resumen de lo implementado

1. **Catálogo (`/catalogo`) — `Catalogo.tsx` + `Catalogo.module.css`:**
   - Eliminado completamente `const styles` inline; estilizado con CSS Modules responsive (`375px` / `1440px`), `<PageMain>`, primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `PRODUCT_PLACEHOLDER_URL`) e íconos nominales de `lucide-react` (`aria-hidden={true}`).
   - **Virtualización dinámica con `measureElement` (`ADR-0021` §5):**
     - Cada ítem virtualizado aplica `ref={virtualizer.measureElement}` y `data-index={virtualItem.index}` sin fijar `height: virtualItem.size`, manteniendo `overscan: 3`, `getItemKey: (index) => products[index]?.id ?? index` y estimado inicial `300` (previene disparo prematuro de `fetchNextPage()` en `scrollTop = 0` con `mockVirtualizerMeasurements()`).
     - `useEffect` de carga incremental observa `lastVisibleIndex` (`virtualItems[virtualItems.length - 1]?.index`) para disparar `fetchNextPage()`, manteniendo scroll infinito continuo sin paginación.
   - **Buscador y estados:**
     - Agregado botón `type="button"` con `aria-label="Limpiar búsqueda"` cuando existe texto o búsqueda activa, y botón `"Ver todo el catálogo"` en estado vacío (`"No se encontraron productos."`).
     - Agregadas skeleton cards con `aria-hidden="true"` junto al mensaje accesible `<p role="status">Cargando catálogo...</p>`.
   - **Tarjeta de producto:**
     - Imagen con `object-fit: contain` y `PRODUCT_PLACEHOLDER_URL` local.
     - Cuando `descuento_porcentaje > 0`, muestra precio regular tachado (`<del>`) y precio final descontado calculado al centavo con `.tabular-nums`, además del badge `"Oferta -{N}%"`.
     - **Coexistencia simultánea (`PA-UX-02`):** `stock_bajo` (`"Últimas unidades disponibles (menos de 6 en stock)"`), `"Precios bajos"`, `"Oferta -N%"` y `"Requiere receta"` se muestran simultáneamente cuando aplican sin ocultarse mutuamente.
     - Conserva todos los textos/ARIA existentes y el contador `<Link to="/carrito" aria-live="polite">Carrito: {cartCount}</Link>`.

2. **Detalle de producto (`/catalogo/productos/:id`) — `DetalleProducto.tsx` + `DetalleProducto.module.css`:**
   - Eliminado completamente `const styles` inline; layout responsive 2 columnas en desktop (`1440px`, `42% / 58%`) y 1 columna en móvil (`375px`), `<PageMain>`, primitivas UI y `object-fit: contain`.
   - **Breadcrumb + enlace de retorno:** agregado `<nav aria-label="Ruta de navegación">` (`Catálogo / {product.nombre}`) adicional al enlace preservado `<Link to="/catalogo">Volver al catálogo</Link>`.
   - **Controles de cantidad `-` / `+` y ayuda `RF-03.6`:**
     - Conserva `<label htmlFor="cantidad">Cantidad</label>` y `<input id="cantidad" type="number" min="1" max={product.stock_disponible} step="1" />` (`role="spinbutton"`).
     - Flanqueado por botones `type="button"` `aria-label="Disminuir cantidad"` y `aria-label="Aumentar cantidad"` respetando mínimo `1` y máximo `stock_disponible`.
     - Texto de ayuda visible informando el límite de `3 unidades por SKU` para compras como invitado (sin bloquear envíos autenticados).
   - **Bloques comerciales y clínicos (`RNF-02`):**
     - Conserva literalmente `product.metodos_entrega.join(', ')`, precio regular y precio descontado (si aplica) con `.tabular-nums`, badges semánticos (`Necesita receta para la venta` / `Producto de venta libre`, `Oferta`, `Precios bajos`, `stock_bajo`), y los 3 bloques clínicos siempre desplegados sin pestañas (`Contraindicaciones`, `Precauciones/Advertencias`, `Reacciones adversas`).

---

## 2. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (sin errores de TypeScript ni nuevas dependencias npm).
- Verificación estática en `Catalogo.tsx` y `DetalleProducto.tsx`:
  - `const styles`: 0 ocurrencias.
  - `placehold.co`: 0 ocurrencias.
  - `virtualItem.size`: 0 ocurrencias.
  - `import *` desde `lucide-react`: 0 ocurrencias.
  - `<main>` crudos: 0 ocurrencias.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`, ni se tocaron `backend/**`, `contratos/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones / Backend:** Ninguna.
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `/catalogo` en `375px` y `1440px`: verificar búsqueda, botón `Limpiar búsqueda`, skeleton cards, tarjetas con precio descontado + tachado, badges simultáneos (`stock < 6` + `Precios bajos`) y scroll infinito sin solapamiento.
  3. Abrir `/catalogo/productos/:id`: verificar breadcrumb `Catálogo / Producto`, enlace `Volver al catálogo`, botones `-`/`+` junto al input cantidad, texto de límite `3 unidades por SKU`, validación de cantidad > stock y los 3 bloques clínicos desplegados.
