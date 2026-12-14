# CONTRATO — KAN-29 [SV2-B1] Bloque 1: Assets reales de marca y catálogo (8 imágenes de productos self-hosted, hero clínica, `BrandLogo` SVG, `favicon.svg` y seed sin `placehold.co`)

**Tipo:** Feature / Refactor UI (Assets estáticos + Identidad visual + Seed)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-14, Gate Humano explícito: `DP-1` Opción A `.png`, `DP-2`, `DP-3` Opción A `infra/update-seed-imagenes.sql` + aplicación sobre MySQL local, `DP-4` `<link rel="icon">`)  
**Origen:** Jira `KAN-29` (`SV2-B1`, Épica `KAN-28` — Storefront V2) · `adrs/0021-arquitectura-ui-design-system.md` (Aceptado) · `adrs/0019-seguridad-perimetral-iis.md` (Aceptado) · `AGENTS.md`  
**Rama:** `feat/kan-29-assets-marca-catalogo` desde `main` (`0a2a88b`)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-29` (`SV2-B1`, Épica `KAN-28`) | Define el alcance de Bloque 1: 8 imágenes locales de productos en `frontend/public/images/productos/`, 1 imagen hero clínica `frontend/public/images/hero-botica.*`, actualización de `infra/catalogo-seed.json` sin `placehold.co`, componente `BrandLogo` SVG propio y actualización de `favicon.svg` + los 3 layouts (`StorefrontLayout`, `BackofficeLayout`, `AuthIsolatedLayout`). |
| `adrs/0021-arquitectura-ui-design-system.md` (Aceptado) | Fija CSS Modules (`*.module.css`), tokens WCAG AA (`--color-brand-primary: #0F766E`), cero CDNs externos, cero `placehold.co`, cero `import *` desde `lucide-react` y presupuesto ligero para `RNF-01`. |
| `adrs/0019-seguridad-perimetral-iis.md` y `frontend/web.config:33` | La CSP vigente (`img-src 'self' data: https:`) permite servir imágenes desde `/images/...` (`'self'`) sin relajar directivas ni requerir salida a internet en red LAN. |
| `infra/catalogo-seed.json` (`L1-146`), `infra/seed-meilisearch.ps1` (`L5`), `backend/src/modules/catalogo/repository.py` (`L166-169`) y `backend/alembic/versions/0007_create_productos_contingencia.py` (`L80`) | Evidencian que `infra/catalogo-seed.json` es la fuente única de las 8 URLs `https://placehold.co/640x480?text=...` leídas por el fallback CQRS de catálogo, por `seed-meilisearch.ps1` y por la migración inicial de `productos`. |
| `frontend/src/components/ui/index.ts`, `frontend/src/styles/tokens.css` (`L5-9`), `frontend/public/favicon.svg`, `frontend/index.html` y `frontend/src/layouts/{StorefrontLayout,BackofficeLayout,AuthIsolatedLayout}.tsx` | Estado actual del barrel UI, paleta de marca (`#0F766E`), favicon antiguo (`#2563eb`, aún no enlazado en `index.html`) y marcas `<Plus /> Botica la Luz` en los 3 shells. |
| `frontend/tests/Kan19Fase0.test.tsx` (`L800, 904, 917, 1156, 1257`) | Contratos de accesibilidad/regresión vigentes que exigen que los enlaces de marca mantengan nombre accesible `/botica la luz/i` y que `AuthIsolatedLayout` muestre `"Botica la Luz"` sin `<nav>` ni enlaces hacia tienda. |

---

## Interfaz observable

- **Assets estáticos públicos (servidos en raíz `/images/...` y `/favicon.svg` por Vite e IIS 10):**
  - 8 imágenes de productos en `frontend/public/images/productos/`
  - 1 imagen hero clínica en `frontend/public/images/`
  - `frontend/public/favicon.svg` enlazado desde `frontend/index.html`
- **Catálogo seed JSON:** `infra/catalogo-seed.json` (consumido por `CatalogReadRepository._load_seed()`, `infra/seed-meilisearch.ps1` y `0007_create_productos_contingencia.py`).
- **Componente UI público:** `BrandLogo` en `frontend/src/components/ui/BrandLogo.tsx`, reexportado desde `frontend/src/components/ui/index.ts`, integrado en `StorefrontLayout.tsx`, `BackofficeLayout.tsx` y `AuthIsolatedLayout.tsx`.

---

## Comportamiento observable

### 1. Assets reales de catálogo y portada (`frontend/public/images/`)

**Entrada**
```text
Sistema de archivos estático bajo frontend/public/images/ (copiado a frontend/dist/images/ en npm run build)
```

**Casos**

| Caso | Entrada / Archivo | Salida esperada | Origen |
|---|---|---|---|
| 8 imágenes de productos | `frontend/public/images/productos/{slug}.png` para los 8 slugs exactos (`ibuprofeno-400mg.png`, `paracetamol-500mg.png`, `amoxicilina-500mg.png`, `loratadina-10mg.png`, `omeprazol-20mg.png`, `vitamina-c-500mg.png`, `salbutamol-inhalador.png`, `clotrimazol-crema.png`) | Existen los 8 archivos `.png` válidos (cabecera mágica PNG `\x89PNG\r\n\x1a\n`, no vacíos `> 1 KB`), con estilo uniforme de empaque farmacéutico de estudio sobre fondo clínico claro y proporción `4:3` (`640x480` o equivalente optimizado). Generados mediante `image-generator`. | Jira `KAN-29` §1 · `DP-1` Opción A |
| 1 imagen hero clínica | `frontend/public/images/hero-botica.png` | Existe el archivo `.png` válido (cabecera mágica PNG, no vacío `> 1 KB`), fotografía/ilustración clínica profesional de botica/salud lista para la portada comercial en `KAN-30`. Generado mediante `image-generator`. | Jira `KAN-29` §2 · `DP-1` Opción A |
| Copia en build de producción | `cd frontend && npm run build` | Vite copia los 9 archivos en `frontend/dist/images/productos/*.png` y `frontend/dist/images/hero-botica.png` (y `frontend/dist/favicon.svg`), verificable tras el build sin errores ni advertencias de assets rotos. | Jira `KAN-29` · `ADR-0021` |
| Cero dependencias externas | Inspección de assets y `frontend/src/**` | Cero URLs `https://placehold.co` ni CDNs externos de imágenes o fuentes. | `ADR-0021` · `ADR-0019` |

---

### 2. Seed de catálogo sin `placehold.co` (`infra/catalogo-seed.json`)

**Entrada**
```text
infra/catalogo-seed.json (leído por CatalogReadRepository._load_seed(), infra/seed-meilisearch.ps1 y 0007_create_productos_contingencia.py)
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| Mapeo exacto de 8 productos | `infra/catalogo-seed.json` (IDs `1..8`) | JSON válido con exactamente los mismos 8 productos y **todos** sus campos clínicos/comerciales preservados (`id`, `nombre`, `componentes`, `precio_regular`, `moneda`, `descuento_porcentaje`, `stock_disponible`, `precios_bajos`, `requiere_receta`, `detalle`, `presentacion`, `metodos_entrega`, `contraindicaciones`, `precauciones_advertencias`, `reacciones_adversas`), actualizando **únicamente** `imagen_url` a `/images/productos/{slug}.png`. | Jira `KAN-29` §3 · `infra/catalogo-seed.json:1-146` · `DP-1` Opción A |
| Integridad referencial seed ↔ `frontend/public/` | Cada `item.imagen_url` de `infra/catalogo-seed.json` | Comienza con `/images/productos/` y termina en `.png`, **no** contiene `placehold.co` ni `http://`/`https://`, y el archivo físico `frontend/public{item.imagen_url}` existe en disco. | Jira `KAN-29` §3 · `ADR-0019` |
| Compatibilidad `CatalogReadRepository` | Fallback seed de `backend/src/modules/catalogo/repository.py` | `CatalogReadRepository()._load_seed()` y `_search_seed("", 0, 20)` devuelven los 8 productos con `imagen_url` local `/images/productos/*.png` sin romper ningún test de catálogo backend. | `backend/src/modules/catalogo/repository.py:143-170` |
| Sincronización MySQL local ya migrado (`DP-3` Opción A Aprobada) | Base MySQL existente donde `0007` ya se ejecutó | Crear script SQL idempotente `infra/update-seed-imagenes.sql` que actualiza `productos.imagen_url` para los IDs `1..8` a `/images/productos/{slug}.png` cuando aún contengan `https://placehold.co/%` (o estén vacíos), sin tocar historial Alembic; el DEV además lo aplica sobre la instancia MySQL local para que las fotos se reflejen en vivo. | `0007_create_productos_contingencia.py:80` · `DP-3` Opción A |

---

### 3. Identidad de marca: `BrandLogo` SVG, `favicon.svg` e integración en los 3 layouts

**Entrada**
```tsx
import { BrandLogo } from '../components/ui';
// <BrandLogo size?: 'sm' | 'md' | 'lg' showWordmark?: boolean variant?: 'default' | 'inverse' subtitle?: string className?: string />
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| Exportación y firma (`DP-2`) | `import { BrandLogo } from 'frontend/src/components/ui'` | Exporta `BrandLogo` y el tipo `BrandLogoProps` desde `frontend/src/components/ui/BrandLogo.tsx` y `frontend/src/components/ui/index.ts`. | Jira `KAN-29` §4 · `DP-2` |
| Renderizado por defecto (`showWordmark = true`) | `<BrandLogo />` | Renderiza un `<svg>` propio (no un `<Plus />` de `lucide-react`) que compone el isotipo de **Botica la Luz** (cruz clínica + rayo de luz usando `--color-brand-primary` / tokens del design system) con `aria-hidden="true"` + texto visible `"Botica la Luz"`. | Jira `KAN-29` §4 · `tokens.css:5` |
| Modo solo isotipo (`showWordmark = false`) | `<BrandLogo showWordmark={false} />` | Renderiza únicamente el `<svg>` del isotipo con `role="img"` y `aria-label="Botica la Luz"` (accesible sin texto duplicado), sin renderizar el texto visible `"Botica la Luz"`. | `DP-2` (DECISIÓN PROPUESTA) |
| Variantes y tamaños (`DP-2`) | `size="sm" \| "md" \| "lg"`, `variant="default" \| "inverse"`, `subtitle="Backoffice"` | Aplica clases CSS Modules (`BrandLogo.module.css`) sin `style={{}}` inline; si se pasa `subtitle`, muestra el subtítulo junto a la marca. | `ADR-0021` · `DP-2` |
| Integración en `StorefrontLayout.tsx` | Modos `standard`, `focused` (`/checkout`) y drawer móvil | Usa `<BrandLogo />` en la cabecera estándar (dentro de `<Link to="/">`), en la cabecera focused de `/checkout` y en la cabecera del drawer móvil; conserva intactos el enlace accesible `/botica la luz/i`, el badge de carrito, `VITE_ENABLE_RECLAMOS`, links de navegación y botones de sesión. | Jira `KAN-29` §4 · `Kan19Fase0.test.tsx:800,1156,1257` |
| Integración en `BackofficeLayout.tsx` | Sidebar desktop y drawer móvil | Usa `<BrandLogo />` (conservando `"Botica la Luz"` y `"Backoffice"`), manteniendo intacto todo el RBAC (`admin`, `supervisor`, `motorizado`), `/salud` standalone y navegación operativa. | Jira `KAN-29` §4 · `Kan19Fase0.test.tsx:904` |
| Integración en `AuthIsolatedLayout.tsx` | Ruta `/restablecer` | Usa `<BrandLogo />` en `<header>`, preservando estrictamente la ausencia de `<nav>` y la ausencia de cualquier `<a href>` / enlace hacia la tienda, además del texto `"Botica la Luz"`. | Jira `KAN-29` §4 · `Kan19Fase0.test.tsx:912-917` |
| Favicon SVG actualizado + enlace HTML (`DP-4`) | `frontend/public/favicon.svg` y `frontend/index.html` | `favicon.svg` es un SVG válido con el isotipo propio de Botica la Luz en la paleta clínica `#0F766E` (sin el azul antiguo `#2563eb`); `frontend/index.html` incluye `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`. | Jira `KAN-29` §4 · `frontend/index.html:1-14` · `DP-4` |

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Directorio de productos | `frontend/public/images/productos/` | Jira `KAN-29` §1 |
| 8 archivos de productos (IDs `1..8` en `infra/catalogo-seed.json`) | `1: /images/productos/ibuprofeno-400mg.png`, `2: /images/productos/paracetamol-500mg.png`, `3: /images/productos/amoxicilina-500mg.png`, `4: /images/productos/loratadina-10mg.png`, `5: /images/productos/omeprazol-20mg.png`, `6: /images/productos/vitamina-c-500mg.png`, `7: /images/productos/salbutamol-inhalador.png`, `8: /images/productos/clotrimazol-crema.png` | Jira `KAN-29` §1 · `DP-1` Opción A |
| Imagen hero clínica | `frontend/public/images/hero-botica.png` (ruta pública `/images/hero-botica.png`) | Jira `KAN-29` §2 · `DP-1` Opción A |
| Script SQL idempotente MySQL | `infra/update-seed-imagenes.sql` | `DP-3` Opción A (Aprobada) |
| Componente y export UI | `BrandLogo` y `BrandLogoProps` en `frontend/src/components/ui/BrandLogo.tsx` reexportados desde `frontend/src/components/ui/index.ts` | Jira `KAN-29` §4 · `DP-2` |
| Props públicas de `BrandLogo` | `size?: 'sm' \| 'md' \| 'lg'`, `showWordmark?: boolean`, `variant?: 'default' \| 'inverse'`, `subtitle?: string`, `className?: string` | `DP-2` (DECISIÓN PROPUESTA) |
| Texto de marca visible | `"Botica la Luz"` | `Kan19Fase0.test.tsx` · `StorefrontLayout.tsx` |
| Favicon | `frontend/public/favicon.svg` + `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` en `frontend/index.html` | Jira `KAN-29` §4 · `DP-4` |

---

## Pruebas existentes que deben seguir 100 % en verde

```powershell
cd frontend
npm test
npm run build
```

*(Base a preservar: **26 archivos / 192 tests PASS** + nuevas pruebas `frontend/tests/Kan29AssetsMarca.test.tsx` + `npm run build` EXIT 0 con los assets copiados en `frontend/dist/images/` y `frontend/dist/favicon.svg`.)*

Si aplica verificación rápida del fallback seed en backend (sin tocar código backend):
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_config.py -v --color=no
```

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan29AssetsMarca.test.tsx`, `informes/TESTER-KAN-29.md` | `AGENTS.md` |
| **DEV** | `frontend/public/images/productos/*.png`, `frontend/public/images/hero-botica.png`, `frontend/public/favicon.svg`, `frontend/index.html`, `frontend/src/components/ui/BrandLogo.tsx`, `frontend/src/components/ui/BrandLogo.module.css`, `frontend/src/components/ui/index.ts`, `frontend/src/layouts/StorefrontLayout.{tsx,module.css}`, `frontend/src/layouts/BackofficeLayout.{tsx,module.css}`, `frontend/src/layouts/AuthIsolatedLayout.{tsx,module.css}`, `infra/catalogo-seed.json`, `infra/update-seed-imagenes.sql`, `informes/DEV-KAN-29.md` | `AGENTS.md` + Jira `KAN-29` + `DP-1..DP-4` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-29.md`, `informes/VEREDICTO-KAN-29.md` | `AGENTS.md` |

> **Exclusiones estrictas:** Ningún rol debe modificar ni añadir a Git los archivos untracked locales `accesos_user.txt` ni `SECURITY-REPORT.md`, ni modificar tests existentes (`frontend/tests/*.test.tsx` previos), ni añadir dependencias npm nuevas.

---

## Avisos de contexto

- **Sin bloqueos en `backend/src/modules/catalogo/`:** `CatalogReadRepository._load_seed()` lee `infra/catalogo-seed.json` directamente sin validar esquema HTTP, y `ProductoCreateInput`/`ProductoDetalle` en `backend/src/modules/inventario/schemas.py` aceptan `imagen_url: Optional[str]` (cualquier ruta relativa `/images/productos/...`).
- **Compatibilidad con `ProductoForm.tsx` (`HU-10`):** el preview en vivo implementado en `KAN-26` ya autoriza rutas relativas iniciadas por `/` (además de `https://` y `data:image/`).
- **Nota sobre `PRODUCT_PLACEHOLDER_URL` (`frontend/src/components/ui/placeholder.ts`):** se conserva intacto como fallback defensivo cuando un producto futuro o en pruebas no tenga `imagen_url` o falle la carga de imagen (`Kan19Fase0.test.tsx:494`).

---

## Decisiones propuestas (no venían cerradas en la tarea)

| # | Decisión propuesta | Por qué hace falta | Estado |
|---|---|---|---|
| **DP-1** | **Extensión exacta y formato de las 9 imágenes (`frontend/public/images/`):** **Opción A (`.png`)** generadas con `image-generator` y optimizadas (proporción `4:3` productos, formato hero para `hero-botica.png`), MIME nativo IIS 10 sin tocar `frontend/web.config`. | Jira `KAN-29` indica `.*`; fijado `.png` para caja negra determinista entre TESTER y DEV. | **Aprobada — Opción A (`.png`)** (2026-12-14, Usuario humano) |
| **DP-2** | **API pública exacta de `BrandLogo` (`frontend/src/components/ui/BrandLogo.tsx`):** `size?: 'sm' \| 'md' \| 'lg'` (default `'md'`), `showWordmark?: boolean` (default `true`), `variant?: 'default' \| 'inverse'` (default `'default'`), `subtitle?: string`, `className?: string`. Con `showWordmark={true}` el `<svg>` lleva `aria-hidden="true"`; con `showWordmark={false}` lleva `role="img"` y `aria-label="Botica la Luz"`. | Fijar interfaz y semántica ARIA preservando `Kan19Fase0.test.tsx`. | **Aprobada** (2026-12-14, Usuario humano) |
| **DP-3** | **Sincronización de `imagen_url` en bases MySQL locales ya migradas:** **Opción A** — actualizar `infra/catalogo-seed.json` + crear script SQL idempotente `infra/update-seed-imagenes.sql` (sin tocar Alembic) y aplicarlo sobre la instancia MySQL local para reflejar las fotos en vivo. | Sincronizar BD MySQL ya sembrada por `0007`. | **Aprobada — Opción A + aplicación MySQL local** (2026-12-14, Usuario humano) |
| **DP-4** | **Enlazar `/favicon.svg` en `frontend/index.html`:** añadir `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` dentro de `<head>`. | Habilitar carga del nuevo isotipo SVG en navegadores. | **Aprobada** (2026-12-14, Usuario humano) |

---

## Fuera del contrato (decide el DEV)

- Prompts exactos enviados al subagente `image-generator`, herramientas de redimensionado/optimización de las imágenes y composición estética interna (respetando fondo clínico claro, consistencia visual de estudio farmacéutico y ausencia de texto ilegible/marcas comerciales reales de terceros).
- Geometría exacta de los `<path>` del SVG en `BrandLogo.tsx` y `favicon.svg` (siempre que represente cruz clínica + rayo de luz usando los tokens de marca `#0F766E` / `--color-brand-primary`).
- Nombres internos de clases CSS Modules en `BrandLogo.module.css` y ajustes menores de espaciado/alineación en los CSS Modules de los 3 layouts.
- Rediseño del contenido de `Home.tsx`, buscador global en header, Cart Drawer o Footer corporativo (quedan fuera de `KAN-29`, corresponden a `KAN-30`).

---

## Preguntas abiertas para el humano (Gate Humano)

*Resueltas en Gate Humano (2026-12-14): todas aprobadas (`DP-1` Opción A `.png`, `DP-2`, `DP-3` Opción A + aplicación MySQL local, `DP-4`).*

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Redacción inicial del contrato para `KAN-29` (`SV2-B1` Bloque 1) y aprobación de `DP-1`..`DP-4` | Gate Humano aprobado (Épica `KAN-28` Storefront V2) | Usuario humano (2026-12-14) |
