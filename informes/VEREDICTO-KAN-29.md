# VEREDICTO — KAN-29 [SV2-B1] Bloque 1: Assets reales de marca y catálogo

**Unidad de trabajo:** `KAN-29` (`SV2-B1`, Épica `KAN-28` — Storefront V2)  
**Tipo:** Feature / Refactor UI (Assets estáticos + Identidad visual + Seed)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-29.md` (`v1.0`, Aprobado en Gate Humano 2026-12-14: `DP-1` Opción A `.png`, `DP-2`, `DP-3` Opción A + aplicación MySQL local, `DP-4`)  
**Rama:** `feat/kan-29-assets-marca-catalogo` (desde `main` `0a2a88b`)  
**Veredicto final:** **🟢 APROBADO** *(0 vueltas de arbitraje)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log be02e5b..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `20ab27d` | `[TESTER]` | TESTER | `frontend/tests/Kan29AssetsMarca.test.tsx`, `informes/TESTER-KAN-29.md` | ✅ Sí |
| `1706683` | `[DEV]` | DEV | `frontend/public/images/productos/*.png` (8), `frontend/public/images/hero-botica.png`, `frontend/public/favicon.svg`, `frontend/index.html`, `frontend/src/components/ui/BrandLogo.{tsx,module.css}`, `frontend/src/components/ui/index.ts`, `frontend/src/layouts/{StorefrontLayout,BackofficeLayout,AuthIsolatedLayout}.tsx`, `infra/catalogo-seed.json`, `infra/update-seed-imagenes.sql`, `informes/DEV-KAN-29.md` | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. `accesos_user.txt` y `SECURITY-REPORT.md` intactos y fuera de Git; cero dependencias npm nuevas; cero modificaciones en tests existentes ni en `backend/src/**`.

---

## 2. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-29.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| §1 Assets PNG reales (`DP-1` Opción A): 8 productos (`640×480`, `4:3`, `172–195 KB`) en `frontend/public/images/productos/*.png` + `hero-botica.png` (`1280×720`, `446 KB`) con cabecera mágica PNG válida y acabado clínico de estudio | `Kan29AssetsMarca.test.tsx` §1 (2/2 PASS) + verificación visual de `hero-botica.png` e `ibuprofeno-400mg.png` por LEAD + 9 archivos copiados en `frontend/dist/images/` | 🟢 |
| §2 `infra/catalogo-seed.json` sin `placehold.co`, 8 productos con campos intactos, integridad referencial `seed ↔ frontend/public/` y `infra/update-seed-imagenes.sql` idempotente (`DP-3` Opción A) | `Kan29AssetsMarca.test.tsx` §2 (2/2 PASS) + revisión directa de `infra/update-seed-imagenes.sql` + aplicación en MySQL local reportada en `DEV-KAN-29.md` (7/8 filas con `placehold.co` actualizadas; `id=5` conservó URL personalizada previa no-`placehold.co` según cláusula idempotente) | 🟢 |
| §3 `BrandLogo` (`DP-2`): exportado desde `src/components/ui/index.ts`, SVG propio (no `<Plus />` de `lucide-react`) `aria-hidden="true"` con `showWordmark=true`, `role="img" aria-label="Botica la Luz"` con `showWordmark=false`, props `size`/`variant`/`subtitle`/`className`, CSS Modules sin `style={{}}` | `Kan29AssetsMarca.test.tsx` §3 (3/3 PASS) | 🟢 |
| §3 Integración en `StorefrontLayout` (`standard`, `focused` `/checkout`, drawer móvil), `BackofficeLayout` (`RBAC` + `"Backoffice"`) y `AuthIsolatedLayout` (`/restablecer` sin `<nav>` ni enlaces) | `Kan29AssetsMarca.test.tsx` §4 (3/3 PASS) + `Kan19Fase0.test.tsx` (39/39 PASS) | 🟢 |
| §3 `frontend/public/favicon.svg` (`#0F766E`, sin `#2563eb`) + `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` en `frontend/index.html` (`DP-4`) | `Kan29AssetsMarca.test.tsx` §5 (2/2 PASS) + `dist/favicon.svg` presente (`True`) | 🟢 |
| Suite completa Frontend + Build de producción + Backend `test_config.py` | `cd frontend && npm test` (**27/27 archivos, 204/204 tests PASS**), `npm run build` (**EXIT 0**, `8.80s`), `backend pytest tests/test_config.py` (**3/3 PASS**) | 🟢 |

---

## 3. Notas operativas y `NO VERIFICADO`

- **Nota MySQL local (`id = 5` Omeprazol 20mg):** En la BD local del host esa fila tenía una URL externa distinta de `placehold.co`, por lo que el `WHERE` idempotente de `infra/update-seed-imagenes.sql` no la sobrescribió (comportamiento exacto de `DP-3`). Si se desea sustituirla localmente por `/images/productos/omeprazol-20mg.png`, basta ejecutar `UPDATE productos SET imagen_url = '/images/productos/omeprazol-20mg.png' WHERE id = 5;`.
- **`NO VERIFICADO`:** Renderizado visual en navegador real (`375px` y `1440px`) de las 9 imágenes y el favicon — quedará verificado automáticamente en `KAN-32` (suite Playwright E2E visual).
