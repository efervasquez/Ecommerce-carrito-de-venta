# Informe de Entrega DEV — KAN-29 (SV2-B1 Bloque 1: Assets reales de marca y catálogo)

- **Unidad:** `KAN-29` (`SV2-B1`, Épica `KAN-28` — Storefront V2)
- **Contrato:** `contratos/CONTRATO-KAN-29.md` v1.0 (Aprobado: `DP-1` Opción A `.png`, `DP-2`, `DP-3` Opción A + aplicación MySQL local, `DP-4`)
- **Rama:** `feat/kan-29-assets-marca-catalogo`
- **Rol:** `DEV` (caja negra estricta — sin lectura ni ejecución de `frontend/tests/Kan29AssetsMarca.test.tsx`)

---

## 1. Resumen de entregables implementados

### 1.1 Assets PNG reales de catálogo y portada (`frontend/public/images/`)
Generados mediante el subagente `image-generator` (fotografía de estudio farmacéutico sobre fondo clínico claro, sin marcas registradas comerciales reales ni texto ilegible) y convertidos/optimizados a PNG válidos (`\x89PNG\r\n\x1a\n` verificado en `frontend/dist/images/`):

| Archivo | Dimensiones | Tamaño | Uso |
|---|---:|---:|---|
| `frontend/public/images/productos/ibuprofeno-400mg.png` | `640×480` (4:3) | 195.6 KB (200,333 B) | Producto ID 1 |
| `frontend/public/images/productos/paracetamol-500mg.png` | `640×480` (4:3) | 186.7 KB (191,158 B) | Producto ID 2 |
| `frontend/public/images/productos/amoxicilina-500mg.png` | `640×480` (4:3) | 186.1 KB (190,523 B) | Producto ID 3 |
| `frontend/public/images/productos/loratadina-10mg.png` | `640×480` (4:3) | 193.7 KB (198,359 B) | Producto ID 4 |
| `frontend/public/images/productos/omeprazol-20mg.png` | `640×480` (4:3) | 190.0 KB (194,585 B) | Producto ID 5 |
| `frontend/public/images/productos/vitamina-c-500mg.png` | `640×480` (4:3) | 191.4 KB (196,020 B) | Producto ID 6 |
| `frontend/public/images/productos/salbutamol-inhalador.png` | `640×480` (4:3) | 172.6 KB (176,785 B) | Producto ID 7 |
| `frontend/public/images/productos/clotrimazol-crema.png` | `640×480` (4:3) | 186.3 KB (190,759 B) | Producto ID 8 |
| `frontend/public/images/hero-botica.png` | `1280×720` (16:9) | 446.4 KB (457,146 B) | Imagen hero clínica para portada |

### 1.2 Seed de catálogo y sincronización MySQL (`infra/`)
- **`infra/catalogo-seed.json`**: Reemplazadas las 8 URLs `https://placehold.co/...` por `/images/productos/{slug}.png` preservando intactos los 8 registros y todos sus campos comerciales/clínicos. Verificada integridad referencial `seed ↔ frontend/public` (8/8 archivos existentes) y `0` ocurrencias de `placehold.co`.
- **`infra/update-seed-imagenes.sql`**: Creado script SQL idempotente (sin tocar Alembic) que actualiza `productos.imagen_url` para IDs `1..8` únicamente cuando `imagen_url` es `NULL`, vacío o `LIKE 'https://placehold.co/%'` (`DP-3` Opción A).
- **Aplicación en MySQL local (`DP-3`)**: Ejecutado leyendo credenciales desde `backend/.env` sin exponer secretos en logs ni commits.
  - Resultado: **7 de 8 filas actualizadas** (`id` 1, 2, 3, 4, 6, 7 y 8 ahora apuntan a `/images/productos/{slug}.png`).
  - **Observación sobre `id = 5` (`Omeprazol 20mg`)**: En la instancia MySQL local esa fila tenía previamente una URL externa personalizada (`https://inkafarma.pe/producto/omeprazol-ptg-20mg-capsula/425383`, distinta de `placehold.co`), por lo que la cláusula idempotente `WHERE` de `DP-3` intencionalmente **no** la sobrescribió. Si el usuario/LEAD desea forzar también el reemplazo de esa URL personalizada en su BD local, bastará ejecutar un `UPDATE productos SET imagen_url = '/images/productos/omeprazol-20mg.png' WHERE id = 5;`.

### 1.3 Identidad visual: `BrandLogo`, `favicon.svg`, `index.html` y 3 App Shells
- **`frontend/src/components/ui/BrandLogo.tsx` + `BrandLogo.module.css`**:
  - Isotipo SVG propio de **Botica la Luz** (cruz clínica redondeada + destello/rayo de luz) estilizado con CSS Modules y tokens del design system (`--color-brand-primary`, `--color-text-inverse`, `--color-brand-accent`, `--color-brand-primary-subtle`), cero `style={{}}` inline.
  - API pública exacta (`DP-2`): `size?: 'sm' | 'md' | 'lg'` (default `'md'`), `showWordmark?: boolean` (default `true`), `variant?: 'default' | 'inverse'` (default `'default'`), `subtitle?: string`, `className?: string`.
  - Semántica ARIA (`DP-2`): con `showWordmark={true}` el `<svg>` lleva `aria-hidden="true"` y muestra `"Botica la Luz"`; con `showWordmark={false}` el `<svg>` expone `role="img"` y `aria-label="Botica la Luz"` sin texto visible duplicado.
- **`frontend/src/components/ui/index.ts`**: Reexportados `BrandLogo`, `BrandLogoProps`, `BrandLogoSize` y `BrandLogoVariant`.
- **Integración en layouts (retirando el `<Plus />` genérico de `lucide-react`)**:
  - `frontend/src/layouts/StorefrontLayout.tsx`: `<BrandLogo />` en cabecera estándar (dentro de `<Link to="/">` conservando nombre accesible `/botica la luz/i`), cabecera enfocada de `/checkout` y cabecera del drawer móvil; intactos badge de carrito, navegación y feature flag `VITE_ENABLE_RECLAMOS`.
  - `frontend/src/layouts/BackofficeLayout.tsx`: `<BrandLogo subtitle="Backoffice" />` en sidebar desktop y drawer móvil; intacto RBAC (`admin`, `supervisor`, `motorizado`) y `/salud` standalone.
  - `frontend/src/layouts/AuthIsolatedLayout.tsx`: `<BrandLogo size="md" />` en `<header>`, preservando estrictamente cero `<nav>` y cero enlaces hacia la tienda.
- **`frontend/public/favicon.svg` + `frontend/index.html` (`DP-4`)**:
  - `favicon.svg` actualizado con el mismo isotipo clínico en `#0F766E` (cero `#2563eb`).
  - Añadido `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` en `<head>` de `frontend/index.html`.

---

## 2. Verificaciones ejecutadas

1. **Build de producción (`tsc && vite build`)**:
   - Comando: `Set-Location frontend; npm run build`
   - Resultado: **EXIT 0** (sin errores TypeScript ni advertencias de Vite; 0 dependencias npm nuevas).
2. **Validación de artefactos generados en `frontend/dist/`**:
   - Los 9 archivos `.png` presentes en `frontend/dist/images/productos/*.png` y `frontend/dist/images/hero-botica.png`, todos verificados con cabecera mágica PNG `89 50 4E 47 0D 0A 1A 0A` y tamaño `> 170 KB`.
   - `frontend/dist/favicon.svg` presente (`562 bytes`).
3. **Invariantes estáticas**:
   - `infra/catalogo-seed.json`: JSON válido, 8 productos, `0` ocurrencias de `placehold.co`, 8/8 rutas existen en `frontend/public/`.
   - `frontend/public/favicon.svg`: `0` ocurrencias de `#2563eb`.
   - `frontend/src/components/ui/BrandLogo.tsx`: `0` ocurrencias de `style={{`.
4. **Cumplimiento de caja negra y propiedad de rutas**:
   - No se leyó, modificó ni ejecutó `frontend/tests/Kan29AssetsMarca.test.tsx` ni ningún archivo bajo `frontend/tests/**`.
   - No se tocaron ni añadieron a Git `SECURITY-REPORT.md`, `accesos_user.txt`, `contratos/**`, `docs/**` ni `adrs/**`.
