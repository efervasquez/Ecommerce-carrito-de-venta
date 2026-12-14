# Informe de Entrega — TESTER (KAN-29 / SV2-B1)

**Unidad:** `KAN-29` (`SV2-B1`, Épica `KAN-28` — Storefront V2) — Bloque 1: Assets reales de marca y catálogo (8 imágenes PNG de productos, hero clínica, `BrandLogo` SVG, `favicon.svg` y seed sin `placehold.co`)  
**Documento base:** `contratos/CONTRATO-KAN-29.md` (v1.0, Aprobado 2026-12-14 con `DP-1` Opción A `.png`, `DP-2`, `DP-3` Opción A `infra/update-seed-imagenes.sql`, `DP-4`)  
**Tipo de tarea:** Feature / Refactor UI (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-29-assets-marca-catalogo`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan29AssetsMarca.test.tsx` — 12 tests)

| Sección del contrato (`CONTRATO-KAN-29.md` v1.0) | Prueba | Estado de entrega |
|---|---|---|
| **§1 Assets PNG productos (`DP-1`) — 8 archivos válidos (`> 1 KB` + cabecera mágica PNG)** | `1. Assets PNG en frontend/public/images/` › `existen los 8 PNG válidos (> 1 KB y cabecera mágica PNG) en frontend/public/images/productos/` (`ibuprofeno-400mg`, `paracetamol-500mg`, `amoxicilina-500mg`, `loratadina-10mg`, `omeprazol-20mg`, `vitamina-c-500mg`, `salbutamol-inhalador`, `clotrimazol-crema`) | Escrita (pendiente cierre DEV en `veredicto`) |
| **§1 Asset PNG hero (`DP-1`) — `frontend/public/images/hero-botica.png` válido (`> 1 KB` + cabecera PNG)** | `1. Assets PNG en frontend/public/images/` › `existe frontend/public/images/hero-botica.png válido (> 1 KB y cabecera mágica PNG)` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§2 `infra/catalogo-seed.json` — 8 productos intactos, cero `placehold.co`/`http(s)://`, integridad referencial con `frontend/public/`** | `2. infra/catalogo-seed.json e infra/update-seed-imagenes.sql` › `infra/catalogo-seed.json conserva los 8 productos intactos con imagen_url local sin placehold.co ni http(s)://` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§2 `infra/update-seed-imagenes.sql` (`DP-3`) — sentencias `UPDATE` idempotentes para IDs `1..8`** | `2. infra/catalogo-seed.json e infra/update-seed-imagenes.sql` › `infra/update-seed-imagenes.sql existe con sentencias UPDATE idempotentes para los 8 IDs` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 `BrandLogo` (`DP-2`) — export desde `components/ui`, default `showWordmark=true` (`svg` propio `aria-hidden="true"`, no `Plus` lucide + `"Botica la Luz"`, sin estilos inline)** | `3. Componente BrandLogo` › `se exporta desde frontend/src/components/ui y por defecto (showWordmark=true) renderiza SVG propio aria-hidden="true" + "Botica la Luz"` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 `BrandLogo` (`DP-2`) — `showWordmark={false}` (`svg role="img" aria-label="Botica la Luz"`, sin texto duplicado)** | `3. Componente BrandLogo` › `con showWordmark={false} renderiza <svg role="img" aria-label="Botica la Luz"> sin texto duplicado` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 `BrandLogo` (`DP-2`) — `subtitle`, `variant="inverse"`, `size="sm"\|"lg"`, `className`, CSS Modules sin estilos inline** | `3. Componente BrandLogo` › `soporta subtitle, variant="inverse", size="sm"\|"lg" y className con CSS Modules sin estilos inline` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 Integración `StorefrontLayout` (`standard`, drawer móvil y `focused` `/checkout`)** | `4. Integración de BrandLogo...` › `StorefrontLayout (standard, drawer móvil y focused /checkout) usa BrandLogo preservando accesibilidad` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 Integración `BackofficeLayout` (preservando `"Backoffice"` y RBAC)** | `4. Integración de BrandLogo...` › `BackofficeLayout usa BrandLogo preservando texto "Backoffice" y RBAC estricto` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 Integración `AuthIsolatedLayout` (`/restablecer` sin `<nav>` ni enlaces a tienda)** | `4. Integración de BrandLogo...` › `AuthIsolatedLayout (/restablecer) usa BrandLogo preservando aislamiento estricto sin <nav> ni enlaces a tienda` | Escrita (pendiente cierre DEV en `veredicto`) |
| **§3 `frontend/public/favicon.svg` — SVG válido con `#0F766E` y sin `#2563eb`** | `5. frontend/public/favicon.svg y frontend/index.html` › `frontend/public/favicon.svg es SVG válido con color clínico #0F766E y sin #2563eb` | Escrita y validada (**PASS**) |
| **§3 `frontend/index.html` (`DP-4`) — `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` + Stripe único script externo** | `5. frontend/public/favicon.svg y frontend/index.html` › `frontend/index.html enlaza /favicon.svg con type="image/svg+xml" y conserva Stripe como único script externo` | Escrita y validada (**PASS**) |

### No-regresión ejecutada (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Kan19Fase0.test.tsx` | 39 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-29` + regresión de Shells `KAN-19`:

```powershell
cd frontend
npx vitest run tests/Kan29AssetsMarca.test.tsx tests/Kan19Fase0.test.tsx
```

Suite completa + build (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
npm run build
```

---

## 3. Evidencia de compilación y ejecución en paralelo con DEV

```text
cd frontend
npx vitest run tests/Kan29AssetsMarca.test.tsx tests/Kan19Fase0.test.tsx

 ❯ tests/Kan29AssetsMarca.test.tsx (12 tests | 10 failed) 440ms
 ✓ tests/Kan19Fase0.test.tsx (39 tests) 2920ms

 Test Files  1 failed | 1 passed (2)
      Tests  10 failed | 41 passed (51)
   Duration  8.85s
```

> **Nota (`PLAYBOOK-TESTER.md`):** Los 12 tests compilan y recolectan sin errores de sintaxis ni entorno; `Kan19Fase0.test.tsx` pasa `39/39`. Las 10 fallas actuales corresponden a assets PNG, seed/SQL y `BrandLogo` todavía en construcción en paralelo por el DEV y **no se interpretan ni reportan como hallazgo**; se evalúan en `veredicto` tras la entrega del DEV.

---

## 4. `NO VERIFICADO`

- Inspección visual estética de las 9 imágenes generadas (proporción `4:3`, estilo de estudio farmacéutico clínico, ausencia de texto ilegible o marcas de terceros) y verificación de `frontend/dist/images/` + `frontend/dist/favicon.svg` tras `npm run build` corresponden al LEAD en `veredicto`.
- Aplicación efectiva de `infra/update-seed-imagenes.sql` sobre la instancia MySQL local (`DP-3`) y corrida de `backend/tests/test_config.py` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan29AssetsMarca.test.tsx`
  - `informes/TESTER-KAN-29.md`
- No se modificaron tests existentes, `frontend/src/**`, `frontend/public/**`, `infra/**`, `accesos_user.txt` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
