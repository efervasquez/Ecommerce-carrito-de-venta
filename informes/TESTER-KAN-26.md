# Informe de Entrega — TESTER (KAN-26 / UX-T08)

**Unidad:** `KAN-26` (`UX-T08`) — Fase 3B (Could): Rediseño Backoffice Inventario (`HU-10`), Reportería CQRS (`HU-11` con barras SVG/CSS puro) y `/salud`  
**Documento base:** `contratos/CONTRATO-KAN-26.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature solo Frontend (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-26-fase3b-inventario-reportes`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan26InventarioReportesSalud.test.tsx` — 10 tests)

| Sección del contrato (`CONTRATO-KAN-26.md` v1.0) | Prueba | Estado de entrega |
|---|---|---|
| **§1 `BackofficeInventario` — Filtro rápido `"Solo stock bajo (< 6)"`** | `1. Inventario contingencia (/backoffice/inventario)` › `filtro rápido "Solo stock bajo (< 6)" filtra stock_disponible < 6 y restaura al desactivar` | Escrita y validada (**PASS**) |
| **§1 `BackofficeInventario` — Lectura inicial de `?q=` desde URL** | `1. Inventario contingencia (/backoffice/inventario)` › `lee ?q= desde URL al montar y precarga la búsqueda inicial` | Escrita y validada (**PASS**) |
| **§2 `ProductoForm` — Preview en vivo de `imagen_url` (`referrerPolicy="no-referrer"`, `https://`/`data:image/`, bloqueo `http://`/`javascript:`)** | `2. Formulario de producto — ProductoForm.tsx` › `vista previa en vivo de imagen_url con referrerPolicy="no-referrer" para https:// y data:image/, bloqueando http:// y javascript:` | Escrita y validada (**PASS**) |
| **§2 `ProductoForm` — Sin campo de ajuste de stock en modo edición (`§3.2 #8`)** | `2. Formulario de producto — ProductoForm.tsx` › `en modo edición NO renderiza campo de ajuste de stock (§3.2 #8 diferido)` | Escrita y validada (**PASS**) |
| **§3 `BackofficeReportes` — Atajos `"Hoy"`, `"Últimos 7 días"` y `"Mes actual"` + `"Solo lectura · CQRS"`** | `3. Reportería CQRS (/backoffice/reportes)` › `atajos "Hoy", "Últimos 7 días" y "Mes actual" actualizan fechas y consultan GET ventas; incluye etiqueta Solo lectura CQRS` | **PASS** |
| **§3 `BackofficeReportes` — Barras proporcionales SVG/CSS puro (`aria-hidden="true"`) junto a tablas semánticas** | `3. Reportería CQRS (/backoffice/reportes)` › `renderiza barras proporcionales SVG/CSS puro (aria-hidden="true") en Balance de pedidos y Mayor rotación junto a tablas semánticas` | **PASS** *(corregida en Arbitraje Vuelta 1)* |
| **§3 `BackofficeReportes` — Enlace rápido `/backoffice/inventario?q=...` solo para `admin` y oculto para `supervisor`** | `3. Reportería CQRS (/backoffice/reportes)` › `enlace rápido /backoffice/inventario?q=... visible SOLO para rol admin y OCULTO para rol supervisor` | **PASS** |
| **§3 `ADR-0020` — Cero librerías BI (`recharts`, `chart.js`, `d3`, `apexcharts`) en `package.json`** | `3. Reportería CQRS (/backoffice/reportes)` › `frontend/package.json no incorpora librerías BI (recharts, chart.js, d3, apexcharts)` | **PASS** |
| **§4 `HealthStatus` — Conserva `data-testid` obligatorios y renderiza sin estilos inline** | `4. Estado del sistema (/salud)` › `conserva todos los data-testid obligatorios y renderiza sin estilos inline` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — Cero `const styles`, CSS Modules, cero `import * lucide-react` en los 4 archivos** | `5. Arquitectura UI ADR-0021...` › `elimina const styles inline, usa CSS Modules (*.module.css) y cero import * lucide-react` | **PASS** |

### No-regresión de pruebas existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/InventarioContingencia.test.tsx` | 5 | **PASS** |
| `frontend/tests/ReportesBackoffice.test.tsx` | 4 | **PASS** |
| `frontend/tests/HealthStatus.test.tsx` | 4 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-26` + suites base `HU-10`, `HU-11` y `/salud`:

```powershell
cd frontend
npx vitest run tests/Kan26InventarioReportesSalud.test.tsx tests/InventarioContingencia.test.tsx tests/ReportesBackoffice.test.tsx tests/HealthStatus.test.tsx
```

Suite completa del proyecto (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
```

---

## 3. Evidencia de ejecución

### 3.1 Corrida inicial en paralelo con DEV (commit `31ca8da`)

```text
Test Files  1 failed | 3 passed (4)
     Tests  5 failed | 18 passed (23)
  Duration  5.62s
```

### 3.2 Arbitraje — Vuelta 1 (corrección de prueba y corrida 100 % en verde)

- **Hallazgo arbitrado por LEAD:** En `frontend/tests/Kan26InventarioReportesSalud.test.tsx:424` (grupo 3, `BackofficeReportes`), `screen.getByText('Unidades vendidas')` lanzó `getMultipleElementsFoundError` porque la spec exige simultáneamente el KPI `"Unidades vendidas"` en *Ventas y facturación* y el encabezado de columna `<th>Unidades vendidas</th>` en *Mayor rotación*.
- **Corrección aplicada (solo en la prueba, sin tocar código del DEV):** reemplazada por `screen.getByRole('columnheader', { name: 'Unidades vendidas' })`.
- **Evidencia en verde:**

```text
cd frontend
npx vitest run tests/Kan26InventarioReportesSalud.test.tsx tests/InventarioContingencia.test.tsx tests/ReportesBackoffice.test.tsx tests/HealthStatus.test.tsx

 ✓ tests/HealthStatus.test.tsx (4 tests) 622ms
 ✓ tests/ReportesBackoffice.test.tsx (4 tests) 922ms
 ✓ tests/InventarioContingencia.test.tsx (5 tests) 1064ms
 ✓ tests/Kan26InventarioReportesSalud.test.tsx (10 tests) 1109ms

 Test Files  4 passed (4)
      Tests  23 passed (23)
   Duration  4.14s
```

---

## 4. `NO VERIFICADO`

- Renderizado visual de barras proporcionales SVG/CSS, resaltado visual de celdas `< 6` y layout responsive `375px`/`1440px` en navegador real (`jsdom` no computa estilos CSS Modules).
- Corrida completa de la suite total y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan26InventarioReportesSalud.test.tsx`
  - `informes/TESTER-KAN-26.md`
- No se modificaron `InventarioContingencia.test.tsx`, `ReportesBackoffice.test.tsx`, `HealthStatus.test.tsx`, `frontend/src/**`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
