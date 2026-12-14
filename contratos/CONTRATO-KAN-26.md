# CONTRATO — KAN-26 [UX-T08] Fase 3B (Could): Rediseño Backoffice Inventario (`HU-10`) y Reportería CQRS (`HU-11` + `/salud` con barras SVG/CSS)

**Tipo:** Feature (Rediseño UI solo Frontend + mejoras UI `§3.1 #11 y #12` + `ADR-0020` / `ADR-0021`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-26` (`UX-T08`, Épica `KAN-18`) · `docs/ux/wireframes/HU-10.md` · `docs/ux/wireframes/HU-11.md` · `ADR-0020` · `ADR-0021` · `docs/pm/EVALUACION-UX-ALCANCE.md` · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-26` (`UX-T08`, Fase 3B Could) | Rediseñar `/backoffice/inventario`, `ProductoForm`, `/backoffice/reportes` y `/salud`; `HU-10` preview en vivo de `imagen_url` con `referrerPolicy="no-referrer"` + filtro rápido `"Solo stock bajo (< 6)"`; `HU-11` atajos de fechas (`Hoy`, `Últimos 7 días`, `Mes actual`), barras proporcionales en **SVG/CSS puro** (0 KB BI) y enlace rápido a inventario solo para `admin` (CQRS solo lectura). |
| `docs/ux/wireframes/HU-10.md` y `HU-11.md` | 3 bloques semánticos en `ProductoForm`, resaltado stock `< 6`, 3 paneles de inventario crítico, solo lectura CQRS y contratos ARIA/tests. |
| `adrs/0020-reporteria-backoffice.md` y `adrs/0021-arquitectura-ui-design-system.md` (Aceptados) | Prohibida librería de charting (`recharts`, `chart.js`); barras proporcionales en SVG/CSS puro sobre tokens WCAG AA; CSS Modules; `lucide-react` nominal. |
| `frontend/src/pages/{BackofficeInventario,ProductoForm,BackofficeReportes}.tsx`, `frontend/src/components/HealthStatus.tsx` y `frontend/tests/{InventarioContingencia,ReportesBackoffice,HealthStatus}.test.tsx` | Estado actual y 13 pruebas existentes (5 + 4 + 4) que deben seguir 100% en verde. |

---

## Interfaz observable

- **Rutas SPA:** `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reportes`, `/salud`.
- **Backend y dependencias:** Cero cambios en `backend/**` y cero paquetes npm nuevos (sin `recharts`/`chart.js`).

---

## Comportamiento observable

### 1. Inventario contingencia (`/backoffice/inventario`) — `BackofficeInventario.tsx`
- CSS Modules (`BackofficeInventario.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `DataTable`), cero `const styles` inline, `<PageMain>`, `lucide-react` nominal con `aria-hidden="true"`.
- **Filtro rápido `"Solo stock bajo (< 6)"` (`§3.1 #11`):** control accesible (checkbox con `<label>` `"Solo stock bajo (< 6)"`) que, al activarse, filtra la tabla mostrando únicamente productos con `stock_disponible < 6`; al desactivarse vuelve a mostrar todos los ítems. Las celdas de stock `< 6` muestran resaltado visual de alerta.
- **Soporte `?q=` en URL:** si se navega a `/backoffice/inventario?q=Amoxicilina`, precarga la búsqueda inicial con ese término.
- Conserva todas las exportaciones actuales (`getProductos`, `getProducto`, `crearProducto`, `actualizarProducto`, `ajustarStock`, `METODOS_ENTREGA` y tipos), heading `"Inventario"`, link `"Registrar nuevo producto"`, buscador `#buscar-inventario` (`name="q"`), botón `"Buscar"`, tabla de 10 columnas, input `aria-label="Stock disponible de {nombre}"`, botón `aria-label="Guardar stock de {nombre}"` (`"Guardar"`), link `"Editar"`, `role="status"` y `role="alert"`.

### 2. Formulario integral de producto (`/backoffice/inventario/nuevo` y `/:id/editar`) — `ProductoForm.tsx`
- CSS Modules (`ProductoForm.module.css`) + primitivas UI (`Card`, `Button`, `AlertBanner`), cero `const styles` inline, `<PageMain>`, agrupado en 3 bloques semánticos (`Identificación y precios`, `Reglas comerciales, receta y entrega`, `Información clínica`).
- **Previsualización en vivo de `imagen_url` (`§3.1 #11`, `EVALUACION-ARCH-REDISENO-UX.md:279`):** cuando `imagen_url` contiene una URL permitida por CSP (`https://...`, `/...` o `data:image/...`; bloquea `http://` inseguro o `javascript:`), renderiza un `<img>` de previsualización con **`referrerPolicy="no-referrer"`** y `alt="Vista previa de imagen del producto"`.
- Conserva todos los `id`/`name`/`<label>` existentes (`nombre`, `componentes`, `precio_regular`, `moneda`, `descuento_porcentaje`, `presentacion`, `detalle`, `imagen_url`, `stock_disponible` solo en alta, `metodos_entrega` `Delivery`/`Retiro en botica`, `precios_bajos`, `requiere_receta`, `contraindicaciones`, `precauciones_advertencias`, `reacciones_adversas`), botones `"Guardar producto"` / `"Guardar cambios"` y link `"Volver al inventario"`. *(Sin edición de stock en modo edición — `§3.2 #8` diferido.)*

### 3. Reportería CQRS (`/backoffice/reportes`) — `BackofficeReportes.tsx`
- CSS Modules (`BackofficeReportes.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `DataTable`, `MetricCard`), cero `const styles` inline, `<PageMain>`, etiqueta `"Solo lectura · CQRS"`, sin ningún botón de mutación/edición (`CA-5`).
- **Atajos rápidos de fechas (`§3.1 #12`):** botones `type="button"` **`"Hoy"`**, **`"Últimos 7 días"`** y **`"Mes actual"`** junto a `#fecha_inicio`, `#fecha_fin` y `"Consultar"`; al pulsar un atajo, actualiza los inputs de fecha y consulta `GET /api/v1/backoffice/reportes/ventas` con el nuevo rango.
- **Barras proporcionales en SVG/CSS puro (`ADR-0020`, `ADR-0021` §3):**
  - En **Balance de pedidos**: visualización proporcional en `<svg>` o barras CSS puras (`aria-hidden="true"`, usando tokens de los 4 estados) acompañando las 4 métricas + `"Total de pedidos"`.
  - En **Mayor rotación**: barras proporcionales horizontales en SVG/CSS puro (`aria-hidden="true"`) acompañando la tabla semántica `<table>` (`Producto`, `Unidades vendidas`).
- **Enlace rápido a inventario solo para `admin` (`§3.1 #12`):** en filas de `Stock bajo (< 6 unidades)` y `Quiebres de stock`, cuando `usuario?.rol === 'admin'` muestra un enlace SPA hacia `/backoffice/inventario?q={encodeURIComponent(item.nombre)}`; cuando `usuario?.rol === 'supervisor'` (u otro rol distinto de `admin`), **NO** renderiza ese enlace.
- Conserva todas las exportaciones (`getVentas`, `getPedidosBalance`, `getInventarioCritico` y tipos) y textos/encabezados exactos verificados por `ReportesBackoffice.test.tsx`.

### 4. Estado del sistema (`/salud`) — `HealthStatus.tsx`
- CSS Modules (`HealthStatus.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`), cero estilos inline, `<PageMain>` (garantizando `<= 1` `<main>` y `0` `<main>` anidados tanto en standalone como dentro de `BackofficeLayout`).
- Conserva todos los `data-testid` y textos exactos (`health-status-container`, `health-loading`, `health-error`, `health-data`, `global-status`, `mysql-status`, `rabbitmq-status`, `health-refresh`, `"Botica la Luz — Estado del Sistema"`, `"Operativo"`/`"Degradado"`, `"Disponible"`/`"No disponible"`, `"Actualizar Estado"`).

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Controles nuevos `HU-10` | Checkbox `"Solo stock bajo (< 6)"`; preview `<img>` con `referrerPolicy="no-referrer"` | `KAN-26`, `EVALUACION-ARCH-REDISENO-UX.md:279` |
| Controles nuevos `HU-11` | Botones `"Hoy"`, `"Últimos 7 días"`, `"Mes actual"`; enlace `/backoffice/inventario?q=...` solo para `admin`; barras SVG/CSS puro (cero `recharts`/`chart.js`) | `KAN-26`, `ADR-0020`, `ADR-0021` §3 |
| Preservados `HU-10`, `HU-11`, `/salud` | Todos los `data-testid`, encabezados, labels y exportaciones de `BackofficeInventario.tsx`, `ProductoForm.tsx`, `BackofficeReportes.tsx` y `HealthStatus.tsx` | `InventarioContingencia.test.tsx`, `ReportesBackoffice.test.tsx`, `HealthStatus.test.tsx` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: 25 archivos / 182 tests + nuevas pruebas `frontend/tests/Kan26InventarioReportesSalud.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan26InventarioReportesSalud.test.tsx`, `informes/TESTER-KAN-26.md` | `AGENTS.md` |
| **DEV** | `frontend/src/pages/{BackofficeInventario,ProductoForm,BackofficeReportes}.{tsx,module.css}`, `frontend/src/components/HealthStatus.{tsx,module.css}`, `informes/DEV-KAN-26.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-26.md`, `informes/VEREDICTO-KAN-26.md` | `AGENTS.md` |

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial Fase 3B (`KAN-26` / `UX-T08`) | Pre-aprobación humana (13/12/2026) sobre `ADR-0020`, `ADR-0021` y evaluaciones PM/ARCH | Usuario humano (pre-aprobado 13/12/2026) |
