# VEREDICTO — KAN-31 [SV2-B3] Bloque 3: Catálogo en grilla responsive 3–4 columnas, filtros rápidos, ordenamiento, Toasts flotantes y `EmptyState`

**Unidad de trabajo:** `KAN-31` (`SV2-B3`, Épica `KAN-28` — Storefront V2)  
**Tipo:** Feature / Rediseño UI (Solo Frontend)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-31.md` (`v1.0`, Aprobado bajo pre-aprobación humana Épica `KAN-28`, 2026-12-14)  
**Rama:** `feat/kan-31-catalogo-grilla-filtros-toasts` (encadenada sobre `feat/kan-30-home-header-drawer-footer-auth` `5c1f26e`)  
**Veredicto final:** **🟢 APROBADO** *(1 vuelta de arbitraje resuelta)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 9e9ffff..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `cd1752c` | `[TESTER]` | TESTER | `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`, `informes/TESTER-KAN-31.md` | ✅ Sí |
| `e5d3865` | `[DEV]` | DEV | `frontend/src/App.tsx`, `frontend/src/store/useToastStore.ts`, `frontend/src/components/ui/{EmptyState,ToastViewport}.{tsx,module.css}`, `frontend/src/components/ui/index.ts`, `frontend/src/pages/{Catalogo,Carrito}.{tsx,module.css}`, `frontend/src/pages/{BackofficeDespacho,Confirmacion,Despacho,DetalleProducto,Home}.tsx`, `informes/DEV-KAN-31.md` | ✅ Sí |
| `46d48e5` | `[DEV]` | DEV | `frontend/src/pages/Catalogo.tsx`, `informes/DEV-KAN-31.md` *(Arbitraje Vuelta 1)* | ✅ Sí |
| `9759495` | `[TESTER]` | TESTER | `frontend/tests/Kan31CatalogoGrillaToasts.test.tsx`, `informes/TESTER-KAN-31.md` *(Arbitraje Vuelta 1)* | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero cambios en `backend/**`, tests existentes, `accesos_user.txt` ni `SECURITY-REPORT.md`.

---

## 2. Arbitraje ejecutado (Vuelta 1)

- **Rojo 1 (`Kan19Fase0.test.tsx` + 3 uncaught `TypeError` — Se apartó el código `DEV`):** `Catalogo.tsx:119,170` asumía que cada página de `/api/v1/catalogo` incluía `page.items` como array; ante mocks `{}` de `Kan19Fase0.test.tsx`, `pages.flatMap((page) => page.items)` devolvía `[undefined]` y `getItemKey` lanzaba `TypeError: Cannot read properties of undefined (reading 'id')`. Corregido en `46d48e5` saneando defensivamente `page?.items` y `product?.id`.
- **Rojo 2 (`Kan31CatalogoGrillaToasts.test.tsx:664-667` — Se apartó la prueba `TESTER`):** `findAllByTestId('empty-state')` resolvía inmediatamente al montar el primer `EmptyState` de `Despacho` (`miosQuery`) antes de que terminara `pendientesQuery`. Corregido en `9759495` envolviendo la aserción en `await waitFor(...)`.
- **Resultado tras Vuelta 1:** **29/29 archivos, 224/224 tests PASS**, 0 errores, `npm run build` **EXIT 0**.

---

## 3. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-31.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| §1 `Catalogo.tsx`: `?q=` sincronizado con `useSearchParams`, grilla responsive `1/2/3/4` cols virtualizada por filas (`measureElement`, `data-index`, `getItemKey`, sin `height: virtualItem.size`, `data-cols`), scroll infinito `next_cursor`, 5 chips de filtro rápido (`aria-pressed`), `#catalog-sort` (`relevancia`, `precio_asc`, `descuento_desc`) y sin contador `Carrito: N` duplicado en `StorefrontLayout` | `Kan31CatalogoGrillaToasts.test.tsx` §1 (5/5 PASS) + `Catalogo.test.tsx` (7/7 PASS) + `Kan21CatalogoDetalle.test.tsx` (10/10 PASS) | 🟢 |
| §2 `useToastStore` + `ToastViewport` en `App.tsx` (`data-testid="toast-viewport"`, `role="status"`/`"alert"`, botón `"Cerrar notificación"`) + disparadores en `Catalogo`, `DetalleProducto`, `Home` y `Confirmacion` | `Kan31CatalogoGrillaToasts.test.tsx` §2 (2/2 PASS) + `DetalleProducto`/`Kan22CarritoCheckout`/`Kan30HomeHeaderAuth` (100% PASS) | 🟢 |
| §3 `EmptyState` exportado desde `components/ui` (`data-testid="empty-state"`) integrado en `Catalogo`, `Carrito`, `Despacho` y `BackofficeDespacho` preservando textos exactos | `Kan31CatalogoGrillaToasts.test.tsx` §3 (2/2 PASS) + `Carrito`/`Despacho`/`BackofficeDespacho`/`Kan25Despacho` (100% PASS) | 🟢 |
| Suite completa Frontend + Build de producción | `cd frontend && npm test` (**29/29 archivos, 224/224 tests PASS**) + `npm run build` (**EXIT 0**, `8.36s`) | 🟢 |

---

## 4. `NO VERIFICADO`

- Comportamiento visual de la grilla `1/2/3/4` columnas, posición de `ToastViewport` y ausencia de overflow horizontal en navegador real (`375x812` y `1440x900`) — se verificará inmediatamente en `KAN-32` (suite Playwright E2E visual).
