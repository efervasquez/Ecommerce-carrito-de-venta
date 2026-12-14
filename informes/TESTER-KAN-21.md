# Informe de Entrega — TESTER (KAN-21 / UX-T03)

**Unidad:** `KAN-21` (`UX-T03`) — Fase 1B: Rediseño Catálogo Fuzzy Search (`HU-03` con `measureElement`) y Detalle de Producto (`HU-04`)  
**Documento base:** `contratos/CONTRATO-KAN-21.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-21-fase1b-catalogo-detalle`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan21CatalogoDetalle.test.tsx` — 10 tests)

| Sección del contrato (`CONTRATO-KAN-21.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§1 Catálogo — `measureElement` dinámico, `data-index`, sin `height: virtualItem.size`, sin paginación** | `1. Catálogo (/catalogo) — Catalogo.tsx` › `configura measureElement dinámico con data-index y sin height fijo virtualItem.size en Catalogo.tsx` | **PASS** |
| **§1 Catálogo — Skeleton cards (`aria-hidden="true"`) junto a `"Cargando catálogo..."`** | `1. Catálogo (/catalogo) — Catalogo.tsx` › `durante la carga inicial muestra skeleton cards (aria-hidden="true") junto a "Cargando catálogo..."` | **PASS** |
| **§1 Catálogo — Botón `"Limpiar búsqueda"` (`aria-label`)** | `1. Catálogo (/catalogo) — Catalogo.tsx` › `botón "Limpiar búsqueda" (aria-label) limpia el filtro y recarga el catálogo completo` | **PASS** |
| **§1 Catálogo — Precio regular tachado + precio descontado al centavo (`9.60` para `12` con `20%`)** | `1. Catálogo (/catalogo) — Catalogo.tsx` › `muestra precio regular tachado (12.00) y precio descontado calculado al centavo (9.60) para 20%, y precio normal sin descuento` | **PASS** |
| **§1 Catálogo — Coexistencia simultánea de badges (`PA-UX-02`) + placeholder local** | `1. Catálogo (/catalogo) — Catalogo.tsx` › `coexistencia simultánea de badges (PA-UX-02): stock < 6 + Precios bajos + Oferta + Requiere receta y placeholder local sin placehold.co` | **PASS** |
| **§2 Detalle — Breadcrumb `nav[aria-label="Ruta de navegación"]` + `"Volver al catálogo"`** | `2. Detalle de producto (/catalogo/productos/:id) — DetalleProducto.tsx` › `muestra breadcrumb nav[aria-label="Ruta de navegación"] con link Catálogo y preserva enlace "Volver al catálogo"` | **PASS** |
| **§2 Detalle — Botones `"Disminuir cantidad"` y `"Aumentar cantidad"` sincronizados con `spinbutton`** | `2. Detalle de producto (/catalogo/productos/:id) — DetalleProducto.tsx` › `sincroniza botones "Disminuir cantidad" y "Aumentar cantidad" con el spinbutton respetando min 1 y max stock` | **PASS** |
| **§2 Detalle — Ayuda visual `3 unidades por SKU` (`RF-03.6`) y validación `> stock`** | `2. Detalle de producto (/catalogo/productos/:id) — DetalleProducto.tsx` › `muestra ayuda visual de límite 3 unidades por SKU (RF-03.6) sin bloquear compra válida y bloquea cantidad > stock` | **PASS** |
| **§2 Detalle — `metodos_entrega.join(', ')`, precio descontado y bloques clínicos siempre desplegados sin tabs (`RNF-02`)** | `2. Detalle de producto (/catalogo/productos/:id) — DetalleProducto.tsx` › `preserva metodos_entrega.join(", "), precio final descontado y bloques clínicos siempre desplegados sin tabs` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — CSS Modules, cero `const styles`, cero `placehold.co`, cero `import * lucide-react`** | `3. Arquitectura UI ADR-0021 en Catalogo.tsx y DetalleProducto.tsx` › `elimina const styles inline, usa CSS Modules (*.module.css), cero placehold.co y cero import * de lucide-react` | **PASS** |

### No-regresión de pruebas existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Catalogo.test.tsx` | 7 | **PASS** |
| `frontend/tests/DetalleProducto.test.tsx` | 6 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-21` + suites existentes de Catálogo y Detalle:

```powershell
cd frontend
npx vitest run tests/Kan21CatalogoDetalle.test.tsx tests/Catalogo.test.tsx tests/DetalleProducto.test.tsx
```

Suite completa del proyecto (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
```

---

## 3. Evidencia de ejecución

```text
cd frontend
npx vitest run tests/Kan21CatalogoDetalle.test.tsx tests/Catalogo.test.tsx tests/DetalleProducto.test.tsx

 ✓ tests/Catalogo.test.tsx (7 tests) 931ms
 ✓ tests/DetalleProducto.test.tsx (6 tests) 1024ms
 ✓ tests/Kan21CatalogoDetalle.test.tsx (10 tests) 1381ms

 Test Files  3 passed (3)
      Tests  23 passed (23)
   Duration  4.35s
```

---

## 4. `NO VERIFICADO`

- Comportamiento visual de `object-fit: contain`, zoom `200%` (`WCAG 1.4.10`) y layout 2 columnas (`1440px`) vs 1 columna (`375px`) en navegador real (`jsdom` no calcula estilos CSS computados de CSS Modules).
- Corrida completa de la suite total y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan21CatalogoDetalle.test.tsx`
  - `informes/TESTER-KAN-21.md`
- No se modificaron `Catalogo.test.tsx`, `DetalleProducto.test.tsx`, `frontend/src/**`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
