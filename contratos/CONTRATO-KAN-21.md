# CONTRATO — KAN-21 [UX-T03] Fase 1B: Rediseño Catálogo Fuzzy Search (`HU-03` con `measureElement`) y Detalle de Producto (`HU-04`)

**Tipo:** Feature (Rediseño UI + virtualización dinámica `measureElement` + mejoras UI `§3.1 #4 y #5` + `PA-UX-02`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-21` (`UX-T03`, Épica `KAN-18`) · `docs/ux/wireframes/HU-03.md` · `docs/ux/wireframes/HU-04.md` · `ADR-0010` · `ADR-0021` · `docs/pm/EVALUACION-UX-ALCANCE.md` · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-21` (`UX-T03`, Fase 1B) | Rediseño responsive (`375px`/`1440px`) de `/catalogo` y `/catalogo/productos/:id`, `measureElement` dinámico en `@tanstack/react-virtual`, botón Limpiar búsqueda (`X`), skeleton cards, precio descontado + regular tachado, badges simultáneos `stock < 6` + `"Precios bajos"` (`PA-UX-02`), breadcrumb `Catálogo / Producto`, botones `-`/`+` junto al `spinbutton` y ayuda visual `3 u./SKU`. |
| `docs/ux/wireframes/HU-03.md` y `HU-04.md` | Estructura visual responsive (`object-fit: contain`, lista vertical única sin paginación, bloques clínicos siempre desplegados sin pestañas) y selectores ARIA/texto a preservar. |
| `adrs/0010-estado-frontend.md` y `adrs/0021-arquitectura-ui-design-system.md` (Aceptados) | Virtual scrolling continuo con `measureElement` dinámico (`ref={virtualizer.measureElement}` + `data-index`), retiro de `height: virtualItem.size`, CSS Modules, primitivas UI, `lucide-react` nominal, `PRODUCT_PLACEHOLDER_URL`. |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (§1.5) | Requisitos contractuales de `measureElement`, `useEffect` observando `lastVisibleIndex` para `fetchNextPage()` y compatibilidad con `mockVirtualizerMeasurements()` en `Catalogo.test.tsx:135-169`. |
| `frontend/src/pages/{Catalogo,DetalleProducto}.tsx` y `frontend/tests/{Catalogo,DetalleProducto}.test.tsx` | Estado actual y 13 pruebas existentes (7 + 6) que deben seguir 100% en verde. |

---

## Interfaz observable

- **Rutas SPA (sin cambios):** `/catalogo` (`Catalogo.tsx`) y `/catalogo/productos/:id` (`DetalleProducto.tsx`).
- **Backend:** Cero cambios. Consume `GET /api/v1/catalogo/buscar`, `GET /api/v1/catalogo/productos/:id`, `GET /api/v1/carrito` y `POST /api/v1/carrito/items`.

---

## Comportamiento observable

### 1. Catálogo (`/catalogo`) — `Catalogo.tsx`
- Estilizado con CSS Modules (`Catalogo.module.css`) y primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `PRODUCT_PLACEHOLDER_URL`), eliminando `const styles` inline y usando `<PageMain>`. Cero `placehold.co`, cero `import *` de `lucide-react`.
- **Virtualización dinámica `measureElement` (`ADR-0021` §5):**
  - `useVirtualizer` configura `estimateSize` como estimado inicial (sin fijar `height: virtualItem.size` en el estilo inline del ítem), `overscan: 3`, `getItemKey: (index) => products[index]?.id ?? index`.
  - Cada ítem virtualizado posicionado aplica `ref={virtualizer.measureElement}` y `data-index={virtualItem.index}` (`position: absolute`, `transform: translateY(...)`, `width: 100%`) sin `height` fijo.
  - `useEffect` de carga incremental observa `lastVisibleIndex` (`virtualItems[virtualItems.length - 1]?.index`) para invocar `fetchNextPage()` cuando corresponde; **sin paginación** (cero textos `Página 1`, `Página 2`, `Siguiente`, `Anterior`).
- **Buscador y botón Limpiar búsqueda (`§3.1 #4`):**
  - Conserva `<form role="search">`, `<label htmlFor="catalog-search">Buscar productos</label>`, `<input id="catalog-search">` (`role="textbox"`), botón `"Buscar"` (envío por Enter o clic).
  - Cuando existe texto en el input o búsqueda activa, muestra botón `type="button"` con `aria-label="Limpiar búsqueda"` que limpia el input y restablece `query` a `""` (recargando catálogo completo).
  - En estado sin resultados (`"No se encontraron productos."`), permite recuperar el catálogo (botón `"Ver todo el catálogo"` o botón limpiar búsqueda).
- **Carga inicial con Skeleton cards (`§3.1 #4`):**
  - Durante `catalogQuery.isLoading`, renderiza tarjetas esqueleto con `aria-hidden="true"` junto al mensaje accesible `<p role="status">Cargando catálogo...</p>`.
- **Tarjeta de producto — precio descontado + coexistencia de badges (`§3.1 #4`, `PA-UX-02`):**
  - Imagen con `src={product.imagen_url ?? PRODUCT_PLACEHOLDER_URL}`, `alt={product.nombre}` y `object-fit: contain` (en CSS Module).
  - Si `product.descuento_porcentaje > 0`: muestra precio regular tachado (`<del>` o elemento tachado con `{product.moneda} {product.precio_regular.toFixed(2)}`) **y** precio final descontado calculado al centavo (`{product.moneda} {(product.precio_regular * (1 - product.descuento_porcentaje / 100)).toFixed(2)}`, con `.tabular-nums`), además del badge `"Oferta -{product.descuento_porcentaje}%"`.
  - Si `product.descuento_porcentaje <= 0`: muestra `{product.moneda} {product.precio_regular.toFixed(2)}` (con `.tabular-nums`).
  - **Coexistencia simultánea (`PA-UX-02`):** si `stock_bajo` (`< 6`) y `precios_bajos` son ambos verdaderos, se muestran **ambos simultáneamente** (junto con `Oferta` y `Requiere receta` si aplican) sin ocultarse mutuamente.
  - Conserva: `<h2><Link to="/catalogo/productos/:id">{product.nombre}</Link></h2>`, `product.componentes`, `"Últimas unidades disponibles (menos de 6 en stock)"`, `"Precios bajos"`, `"Requiere receta"`, botón `"Agregar al carrito"` (`aria-label="Agregar {product.nombre} al carrito"`, deshabilitado si `stock_disponible < 1 || addMutation.isPending`), contador `<Link to="/carrito" aria-live="polite">Carrito: {cartCount}</Link>` (para montaje aislado en `Catalogo.test.tsx`), `"Cargando más productos..."` y `role="alert"` en error.

### 2. Detalle de producto (`/catalogo/productos/:id`) — `DetalleProducto.tsx`
- Estilizado con CSS Modules (`DetalleProducto.module.css`) y primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `PRODUCT_PLACEHOLDER_URL`), eliminando `const styles` inline y usando `<PageMain>`. Layout responsive: 2 columnas en desktop (`1440px`), 1 columna en móvil (`375px`).
- **Breadcrumb visual (`§3.1 #5`):** `<nav aria-label="Ruta de navegación">` con `<Link to="/catalogo">Catálogo</Link>` y nombre del producto (`product.nombre`), **adicional** al enlace preservado `<Link to="/catalogo">Volver al catálogo</Link>`.
- **Bloques comerciales y clínicos (siempre desplegados, sin pestañas ocultas — `RNF-02`):**
  - Conserva `<h1>{product.nombre}</h1>`, `product.componentes`, precio regular `{product.moneda} {product.precio_regular.toFixed(2)}` (y precio final calculado si `descuento_porcentaje > 0`), `"Oferta -{N}%"`, `"Precios bajos"`, `"Necesita receta para la venta"` / `"Producto de venta libre"`, `"Stock disponible:"`, `"Presentación:"`, `"Detalle:"`, `"Modalidades de entrega:"` preservando literalmente `product.metodos_entrega.join(', ')` (`DetalleProducto.test.tsx:146`), `<h2>Contraindicaciones</h2>`, `<h2>Precauciones/Advertencias</h2>` y `<h2>Reacciones adversas</h2>`.
- **Controles de cantidad `-` / `+` + ayuda límite `3 u./SKU` (`§3.1 #5`, `RF-03.6`):**
  - Conserva `<label htmlFor="cantidad">Cantidad</label>` e `<input id="cantidad" name="cantidad" type="number" min="1" max={product.stock_disponible} step="1" />` (`role="spinbutton"`).
  - Flanqueado por botones `type="button"`:
    - `aria-label="Disminuir cantidad"` (`-`): decrementa en 1 hasta mínimo `1` (deshabilitado si valor actual `<= 1` o `stock_disponible < 1`).
    - `aria-label="Aumentar cantidad"` (`+`): incrementa en 1 hasta `product.stock_disponible` (deshabilitado si valor actual `>= product.stock_disponible` o `stock_disponible < 1`).
  - Texto de ayuda visible mencionando el límite de **3 unidades por SKU** (`3 u./SKU` o `3 unidades por SKU` / producto) para anticipar `RF-03.6` (sin bloquear compras autenticadas en cliente).
  - Conserva validación cliente `cantidad > stock` (`role="alert"` `"La cantidad supera el stock disponible."` sin llamar `POST /api/v1/carrito/items`), `cantidad < 1` / no entero, botón `"Agregar al carrito"` (deshabilitado si `stock_disponible < 1 || addMutation.isPending`), confirmación `aria-live="polite"` `"Producto agregado al carrito."`, y enlace `<Link to="/carrito">Ver carrito ({total})</Link>`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Rutas | `/catalogo`, `/catalogo/productos/:id` | `App.tsx`, `HU-03`, `HU-04` |
| Contenedor virtualizado | `aria-label="Productos del catálogo"`, `data-index={virtualItem.index}` | `Catalogo.test.tsx:237`, `ADR-0021:43` |
| Controles nuevos | `aria-label="Limpiar búsqueda"`, `nav[aria-label="Ruta de navegación"]`, `aria-label="Disminuir cantidad"`, `aria-label="Aumentar cantidad"` | `KAN-21`, `wireframes/HU-03.md`, `HU-04.md` |
| Textos preservados | `"Catálogo"`, `"Buscar productos"`, `"Buscar"`, `"Cargando catálogo..."`, `"Cargando más productos..."`, `"No se encontraron productos."`, `"Últimas unidades disponibles (menos de 6 en stock)"`, `"Precios bajos"`, `"Requiere receta"`, `"Agregar al carrito"`, `"Volver al catálogo"`, `"Necesita receta para la venta"`, `"Producto de venta libre"`, `"Contraindicaciones"`, `"Precauciones/Advertencias"`, `"Reacciones adversas"`, `"La cantidad supera el stock disponible."`, `"Producto agregado al carrito."`, `"Ver carrito ("`, `metodos_entrega.join(', ')` | `Catalogo.test.tsx`, `DetalleProducto.test.tsx` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: 20 archivos / 136 tests + nuevas pruebas `frontend/tests/Kan21CatalogoDetalle.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan21CatalogoDetalle.test.tsx`, `informes/TESTER-KAN-21.md` | `AGENTS.md` |
| **DEV** | `frontend/src/pages/Catalogo.{tsx,module.css}`, `frontend/src/pages/DetalleProducto.{tsx,module.css}`, helpers internos en `frontend/src/**` (sin tests), `informes/DEV-KAN-21.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-21.md`, `informes/VEREDICTO-KAN-21.md` | `AGENTS.md` |

---

## Fuera del contrato (decide el DEV)

- Diseño interno de las skeleton cards, estilos CSS Modules, nombres de clases y helpers de formato numérico.
- Cero dependencias npm nuevas y cero cambios en `backend/**`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 1B (`KAN-21` / `UX-T03`) | Pre-aprobación humana (13/12/2026) sobre `ADR-0021`, `PA-UX-02` y evaluaciones PM/ARCH | Usuario humano (pre-aprobado 13/12/2026) |
