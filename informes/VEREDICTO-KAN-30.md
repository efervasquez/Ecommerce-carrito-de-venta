# VEREDICTO — KAN-30 [SV2-B2] Bloque 2: Home comercial, Header buscador + CartDrawer, Footer y Auth Split-Screen

**Unidad de trabajo:** `KAN-30` (`SV2-B2`, Épica `KAN-28` — Storefront V2)  
**Tipo:** Feature / Rediseño UI (Solo Frontend)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-30.md` (`v1.0`, Aprobado bajo pre-aprobación humana Épica `KAN-28`, 2026-12-14)  
**Rama:** `feat/kan-30-home-header-drawer-footer-auth` (encadenada sobre `feat/kan-29-assets-marca-catalogo` `bbf0d7c`)  
**Veredicto final:** **🟢 APROBADO** *(1 vuelta de arbitraje resuelta)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 62a70d6..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `fa63f49` | `[TESTER]` | TESTER | `frontend/tests/Kan30HomeHeaderAuth.test.tsx`, `informes/TESTER-KAN-30.md` | ✅ Sí |
| `36d57dc` | `[DEV]` | DEV | `frontend/src/components/CartDrawer.{tsx,module.css}`, `frontend/src/components/ui/AuthSplitCard.{tsx,module.css}`, `frontend/src/components/ui/index.ts`, `frontend/src/layouts/StorefrontLayout.{tsx,module.css}`, `frontend/src/pages/{Home,Login,Registro,Activar}.{tsx,module.css}`, `informes/DEV-KAN-30.md` | ✅ Sí |
| `12a9228` | `[DEV]` | DEV | `frontend/src/layouts/StorefrontLayout.tsx`, `informes/DEV-KAN-30.md` *(Arbitraje Vuelta 1)* | ✅ Sí |
| `0dd8cd4` | `[TESTER]` | TESTER | `frontend/tests/Kan30HomeHeaderAuth.test.tsx`, `informes/TESTER-KAN-30.md` *(Arbitraje Vuelta 1)* | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. `AuthIsolatedLayout.tsx`, `Restablecer.tsx`, `backend/**`, tests existentes, `accesos_user.txt` y `SECURITY-REPORT.md` intactos.

---

## 2. Arbitraje ejecutado (Vuelta 1)

- **Rojo 1 (`Kan19Fase0.test.tsx:907` — Se apartó el código `DEV`):** En modo enfocado `/checkout`, el footer corporativo repetía el badge `"Pago seguro Stripe"` además del badge del header enfocado, rompiendo `screen.getByText(/stripe|pago seguro/i)`. Corregido en `12a9228` manteniendo footer compacto en `isFocusedCheckout` y footer comercial completo en modo `standard`.
- **Rojo 2 (`Kan30HomeHeaderAuth.test.tsx:229` — Se apartó la prueba `TESTER`):** `getByLabelText('Buscar medicamentos en portada')` coincidía tanto con `<form role="search" aria-label=...>` como con `<input type="search" aria-label=...>` (ambos exigidos literalmente por `CONTRATO-KAN-30.md` §1). Ajustado en `0dd8cd4` a `getByRole('searchbox', { name: 'Buscar medicamentos en portada' })`.
- **Rojo 3 (`Kan30HomeHeaderAuth.test.tsx:373` — Se apartó la prueba `TESTER`):** Lectura síncrona `getByText(/Tu carrito está vacío/i)` antes de que resolviera `getCart()` de React Query. Ajustado en `0dd8cd4` a `await within(dialog).findByText(/Tu carrito está vacío/i)`.
- **Resultado tras Vuelta 1:** **28/28 archivos, 215/215 tests PASS**, `npm run build` **EXIT 0**.

---

## 3. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-30.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| §1 `Home.tsx`: hero `/images/hero-botica.png`, `<h1>Botica la Luz</h1>`, buscador directo → `/catalogo?q=`, CTA `"Leer receta médica (OCR)"` → `/receta`, 4 pilares de confianza, vitrina `"Ofertas y Precios Bajos"` + `"Agregar al carrito"` + degradación segura, preservación de estado guest/autenticado y `aria-hidden="true"` en `<svg>` | `Kan30HomeHeaderAuth.test.tsx` §1 (3/3 PASS) + `Kan20Auth.test.tsx` (17/17 PASS) | 🟢 |
| §2 `StorefrontLayout` + `CartDrawer`: buscador global en header → `/catalogo?q=`, botón `"Abrir mini-carrito"` → diálogo `Mini-carrito` (ofertas arriba + regulares + subtotal + `"Ver carrito completo"` + `"Ir a pagar"` sin `POST /checkout` `PA-06`, estado vacío, cierre botón/`Escape`), preservación `<Link to="/carrito" aria-live="polite">Carrito: N</Link>` y modo `focused` `/checkout` | `Kan30HomeHeaderAuth.test.tsx` §2 (4/4 PASS) + `Kan19Fase0.test.tsx` (39/39 PASS) | 🟢 |
| §2 Footer corporativo: `BrandLogo`, `"Atención digital 24/7"`, `"Cobertura por zonas"`, enlaces rápidos, `"Política de privacidad (LPDP)"`, `"Solo reposición física"` y `"Pago seguro Stripe"` | `Kan30HomeHeaderAuth.test.tsx` §2 (1/1 PASS) | 🟢 |
| §3 `AuthSplitCard` (`>= 1024px`) en `Login`, `Registro` (exactamente 1 `<input>`, `ADR-0017`) y `Activar`, preservando `AuthIsolatedLayout` estricto en `/restablecer` | `Kan30HomeHeaderAuth.test.tsx` §3 (3/3 PASS) + `Login`/`Registro`/`Activacion`/`HU02Login`/`Restablecer`/`Kan23Recuperacion` (100% PASS) | 🟢 |
| Suite completa Frontend + Build de producción | `cd frontend && npm test` (**28/28 archivos, 215/215 tests PASS**) + `npm run build` (**EXIT 0**, `7.15s`) | 🟢 |

---

## 4. `NO VERIFICADO`

- Renderizado visual responsive en navegador real (`375px` y `1440px`) de la grilla Split-Screen, `CartDrawer` deslizante y columnas del Footer — quedará verificado automáticamente en `KAN-32` (Playwright E2E visual).
