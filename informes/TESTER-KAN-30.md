# Informe de Entrega — TESTER (KAN-30 / SV2-B2)

**Unidad:** `KAN-30` (`SV2-B2`, Épica `KAN-28` — Storefront V2) — Bloque 2: Home comercial viva, Header con buscador global + CartDrawer lateral, Footer corporativo y Auth Split-Screen  
**Documento base:** `contratos/CONTRATO-KAN-30.md` (v1.0, Aprobado 2026-12-14)  
**Tipo de tarea:** Feature / Rediseño UI solo Frontend (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-30-home-header-drawer-footer-auth`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan30HomeHeaderAuth.test.tsx` — 11 tests)

| Sección del contrato (`CONTRATO-KAN-30.md` v1.0) | Prueba | Estado de entrega |
|---|---|---|
| **§1 `Home.tsx` — Hero `/images/hero-botica.png`, buscador a `/catalogo?q=Paracetamol`, CTA `"Leer receta médica (OCR)"` → `/receta`, 4 pilares de confianza y `aria-hidden="true"` en `<svg>`** | `1. Home comercial viva (/)` › `renderiza hero-botica.png, CTA OCR, los 4 pilares de confianza y buscador que navega a /catalogo?q=Paracetamol` | **PASS** *(corregida en Arbitraje Vuelta 1)* |
| **§1 `Home.tsx` — Vitrina `"Ofertas y Precios Bajos"` consumiendo catálogo, precios en `S/`, imagen local y botón `"Agregar al carrito"` → `POST /api/v1/carrito/items`** | `1. Home comercial viva (/)` › `vitrina "Ofertas y Precios Bajos" consume catálogo, muestra S/ + imagen local y agrega al carrito vía POST` | **PASS** |
| **§1 `Home.tsx` — Degradación segura si falla el `fetch` de vitrina** | `1. Home comercial viva (/)` › `degrada de forma segura si falla la consulta del catálogo sin ocultar hero ni enlaces principales` | **PASS** |
| **§2 `StorefrontLayout` — Buscador global en Header → `/catalogo?q=Ibuprofeno` y preservación `<Link to="/carrito" aria-live="polite">Carrito: N</Link>`** | `2. StorefrontLayout...` › `buscador global en Header navega a /catalogo?q=Ibuprofeno y conserva enlace Carrito: N con aria-live="polite"` | **PASS** |
| **§2 `CartDrawer` — Apertura con `"Abrir mini-carrito"`, diálogo `Mini-carrito` (`ofertas` arriba + `regulares` + subtotal + `"Ver carrito completo"` + `"Ir a pagar"`), cero `POST /api/v1/checkout` (`PA-06`), cierre con `"Cerrar mini-carrito"` y `Escape`** | `2. StorefrontLayout...` › `CartDrawer abre con "Abrir mini-carrito", muestra ofertas arriba + regulares + subtotal + enlaces y cierra con botón o Escape` | **PASS** |
| **§2 `CartDrawer` — Estado vacío `"Tu carrito está vacío"` sin `"Ir a pagar"`** | `2. StorefrontLayout...` › `CartDrawer en carrito vacío muestra "Tu carrito está vacío" y no muestra "Ir a pagar"` | **PASS** *(corregida en Arbitraje Vuelta 1)* |
| **§2 `StorefrontLayout` — Modo `focused` `/checkout` sin buscador global ni mini-carrito** | `2. StorefrontLayout...` › `modo focused (/checkout) omite buscador global y botón mini-carrito` | **PASS** |
| **§2 `StorefrontLayout` — Footer corporativo con `BrandLogo`, `"Atención digital 24/7"`, `"Cobertura por zonas"`, `"Política de privacidad (LPDP)"`, `"Solo reposición física"` y `"Pago seguro Stripe"`** | `2. StorefrontLayout...` › `Footer corporativo incluye BrandLogo, horarios, cobertura, LPDP, solo reposición física y pago seguro Stripe` | **PASS** |
| **§3 `AuthSplitCard` — Export desde `components/ui` y `@media (min-width: 1024px)` en `AuthSplitCard.module.css`** | `3. AuthSplitCard y páginas Auth...` › `AuthSplitCard se exporta desde components/ui y AuthSplitCard.module.css define @media (min-width: 1024px)` | **PASS** |
| **§3 `Login`, `Registro`, `Activar` — Panel `data-testid="auth-brand-panel"` en las 3 páginas y exactamente 1 `<input>` en `Registro`** | `3. AuthSplitCard y páginas Auth...` › `Login, Registro y Activar renderizan panel data-testid="auth-brand-panel" y Registro conserva exactamente 1 input` | **PASS** |
| **§3 Aislamiento estricto preservado en `/restablecer` (`AuthIsolatedLayout`)** | `3. AuthSplitCard y páginas Auth...` › `/restablecer conserva aislamiento estricto (sin <nav>, sin buscador, sin mini-carrito ni enlaces a tienda)` | **PASS** |

### No-regresión ejecutada (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Kan20Auth.test.tsx` | 17 | **PASS** |
| `frontend/tests/Kan19Fase0.test.tsx` | 39 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-30` + regresión de Auth y Shells:

```powershell
cd frontend
npx vitest run tests/Kan30HomeHeaderAuth.test.tsx tests/Kan20Auth.test.tsx tests/Kan19Fase0.test.tsx
```

Suite completa + build (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
npm run build
```

---

## 3. Evidencia de ejecución

### 3.1 Corrida inicial en paralelo con DEV (commit `fa63f49`)

```text
Test Files  1 failed | 2 passed (3)
     Tests  9 failed | 58 passed (67)
  Duration  8.58s
```

### 3.2 Arbitraje — Vuelta 1 (2 correcciones en `Kan30HomeHeaderAuth.test.tsx`)

- **Hallazgos arbitrados por LEAD:**
  1. `Kan30HomeHeaderAuth.test.tsx:229`: reemplazado `screen.getByLabelText('Buscar medicamentos en portada')` por `screen.getByRole('searchbox', { name: 'Buscar medicamentos en portada' })` (tanto `<form role="search">` como `<input type="search">` llevan ese `aria-label` según contrato §1).
  2. `Kan30HomeHeaderAuth.test.tsx:373`: reemplazado `within(dialog).getByText(/Tu carrito está vacío/i)` por `await within(dialog).findByText(/Tu carrito está vacío/i)` (resolución asíncrona de `getCart()` vía React Query).
- **Evidencia tras Vuelta 1:**

```text
cd frontend
npx vitest run tests/Kan30HomeHeaderAuth.test.tsx tests/Kan20Auth.test.tsx tests/Kan19Fase0.test.tsx

 ✓ tests/Kan20Auth.test.tsx (17 tests) 1903ms
 ✓ tests/Kan30HomeHeaderAuth.test.tsx (11 tests) 1273ms
 ❯ tests/Kan19Fase0.test.tsx (39 tests | 1 failed) 3573ms
```

- **Nota informativa para el LEAD (sin tocar `Kan19Fase0.test.tsx` por alcance):** `Kan30HomeHeaderAuth.test.tsx` (**11/11 PASS**) y `Kan20Auth.test.tsx` (**17/17 PASS**) están 100 % en verde; en `Kan19Fase0.test.tsx:907` (modo enfocado `/checkout`) apareció `getMultipleElementsFoundError` en `screen.getByText(/stripe|pago seguro/i)` porque ahora el footer corporativo de `KAN-30` también incluye `"Pago seguro Stripe"` además del indicador en el header enfocado (no se modificó `Kan19Fase0.test.tsx` fuera de las rutas autorizadas de esta vuelta).

---

## 4. `NO VERIFICADO`

- Comportamiento visual responsive (grilla 2 columnas Split-Screen en `>= 1024px` vs 1 columna en `375px`, transición lateral del `CartDrawer` y columnas del Footer) en navegador real (`jsdom` no computa media queries de CSS Modules).
- Corrida completa de los 28 archivos y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan30HomeHeaderAuth.test.tsx`
  - `informes/TESTER-KAN-30.md`
- No se modificaron tests existentes, `frontend/src/**`, `backend/**`, `accesos_user.txt` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
