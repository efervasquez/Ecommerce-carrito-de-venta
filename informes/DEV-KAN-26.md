# Informe DEV — KAN-26 (UX-T08): Fase 3B Rediseño Backoffice Inventario (`HU-10`), Reportería CQRS (`HU-11`) y `/salud`

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-26.md` (v1.0, Aprobado)
- **Wireframes:** `docs/ux/wireframes/HU-10.md`, `docs/ux/wireframes/HU-11.md`
- **ADRs aplicados:** `ADR-0020` (reportería CQRS sin BI pesado), `ADR-0021` (CSS Modules, barras SVG/CSS puro sobre tokens WCAG AA, primitivas UI, `lucide-react` nominal)
- **Rama:** `feat/kan-26-fase3b-inventario-reportes`

---

## 1. Resumen de lo implementado

1. **Backoffice Inventario (`/backoffice/inventario`) — `BackofficeInventario.tsx` + `BackofficeInventario.module.css`:**
   - Eliminado `const styles` inline; migrado a CSS Modules, `<PageMain>`, primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `DataTable`) e íconos nominales de `lucide-react` (`aria-hidden={true}`).
   - Precarga del parámetro `?q=` de la URL mediante `useSearchParams()` al inicializar el buscador y la consulta.
   - Agregado checkbox accesible **`"Solo stock bajo (< 6)"`** que filtra la tabla a productos con `stock_disponible < 6` y vuelve a mostrar todos los ítems al desmarcarse.
   - Resaltado visual con `<Badge variant="stock-bajo">` para celdas con `stock_disponible < 6` y cifras en `.tabular-nums`.
   - Conserva todas las exportaciones (`getProductos`, `getProducto`, `crearProducto`, `actualizarProducto`, `ajustarStock`, `METODOS_ENTREGA` y tipos), heading `"Inventario"`, link `"Registrar nuevo producto"`, buscador `#buscar-inventario`, 10 columnas, inputs `aria-label="Stock disponible de {nombre}"`, botones `aria-label="Guardar stock de {nombre}"` (`"Guardar"`), link `"Editar"` y regiones `role="status"`/`role="alert"`.
2. **Formulario integral de producto (`/backoffice/inventario/nuevo` y `/:id/editar`) — `ProductoForm.tsx` + `ProductoForm.module.css`:**
   - Eliminado `const styles` inline; organizado en 3 bloques semánticos (`Identificación y precios`, `Reglas comerciales, receta y entrega`, `Información clínica`) con `<PageMain>` y primitivas UI.
   - Previsualización en vivo de `imagen_url` con `referrerPolicy="no-referrer"` y `alt="Vista previa de imagen del producto"`, restringida a URLs permitidas por CSP (`https://`, `/` relativa simple, `data:image/`; ignora `http://`, `//` y `javascript:`).
   - Conserva todos los `id`/`name`/`<label>` existentes, sin ajuste de stock en modo edición (`§3.2 #8` diferido), botones `"Guardar producto"` / `"Guardar cambios"` y enlace `"Volver al inventario"`.
3. **Reportería CQRS (`/backoffice/reportes`) — `BackofficeReportes.tsx` + `BackofficeReportes.module.css`:**
   - Eliminado `const styles` inline; migrado a CSS Modules, `<PageMain>`, `MetricCard`, `DataTable`, `Card`, `Badge`, `Button`, `AlertBanner` y etiqueta `"Solo lectura · CQRS"` (cero botones de mutación/edición).
   - Agregados atajos rápidos de fecha **`"Hoy"`**, **`"Últimos 7 días"`** y **`"Mes actual"`** que actualizan `#fecha_inicio`, `#fecha_fin` y disparan `GET /api/v1/backoffice/reportes/ventas`.
   - Agregadas barras proporcionales en **SVG puro** (`aria-hidden="true"`, cero librerías BI, usando tokens cromáticos §2.4) en **Balance de pedidos** y **Mayor rotación**, acompañando las métricas y tablas existentes.
   - Enlace rápido hacia `/backoffice/inventario?q={encodeURIComponent(item.nombre)}` en las filas de `Stock bajo (< 6 unidades)` y `Quiebres de stock`, renderizado **únicamente** cuando `useAuthStore.usuario?.rol === 'admin'` (oculto para `supervisor` u otros roles; usa `useInRouterContext()` para SPA `<Link>` seguro).
   - Conserva todas las exportaciones (`getVentas`, `getPedidosBalance`, `getInventarioCritico` y tipos) y textos/encabezados exactos.
4. **Estado del sistema (`/salud`) — `HealthStatus.tsx` + `HealthStatus.module.css`:**
   - Eliminados todos los estilos inline; migrado a CSS Modules, `<PageMain>`, `Card`, `Badge`, `Button` y `AlertBanner`.
   - Conserva intactos todos los `data-testid` (`health-status-container`, `health-loading`, `health-error`, `health-data`, `global-status`, `mysql-status`, `rabbitmq-status`, `health-refresh`) y textos exactos.

---

## 2. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (sin errores de TypeScript ni nuevas dependencias npm; chunks lazy separados para `BackofficeInventario`, `ProductoForm`, `BackofficeReportes` y `HealthStatus`).
- Verificación estática sobre los 4 archivos modificados:
  - `const styles` / `style={{`: 0 ocurrencias.
  - `import *` desde `lucide-react`: 0 ocurrencias.
  - Librerías BI (`recharts`, `chart.js`, `echarts`): 0 ocurrencias.
  - `<main>` crudos: 0 ocurrencias.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`, ni se tocaron `backend/**`, `contratos/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones / Backend:** Ninguna.
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `/backoffice/inventario` y `/backoffice/inventario?q=Amoxicilina`: probar precarga de `?q=`, checkbox `"Solo stock bajo (< 6)"`, resaltado `< 6` y ajuste de stock.
  3. Abrir `/backoffice/inventario/nuevo`: probar los 3 bloques y preview en vivo de `imagen_url` con URL `https://` vs `http://` / `javascript:`.
  4. Abrir `/backoffice/reportes` como `admin` y como `supervisor`: probar atajos `"Hoy"` / `"Últimos 7 días"` / `"Mes actual"`, barras SVG en Balance y Mayor rotación, y presencia del enlace a inventario solo para `admin`.
  5. Abrir `/salud`: verificar tarjeta estilizada, estados MySQL/RabbitMQ y botón `"Actualizar Estado"`.
