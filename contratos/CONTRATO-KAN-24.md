# CONTRATO — KAN-24 [UX-T06] Fase 2B: Rediseño Automatización OCR (`HU-06`) + selector buscable en Validación asistida

**Tipo:** Feature (Rediseño UI + `§3.2 #4` / `PA-UX-01` selector buscable + `DT-06` `FileReader.readAsDataURL()` + blindaje `PA-03` + mejoras `§3.1 #7`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-24` (`UX-T06`, Épica `KAN-18`) · `docs/ux/wireframes/HU-06.md` · `docs/pm/EVALUACION-UX-ALCANCE.md` (`PA-UX-01`) · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #3`, `§3.1`, `DT-06`) · `ADR-0008` · `ADR-0019` · `ADR-0021`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-24` (`UX-T06`, Fase 2B) | Rediseñar `/receta` (`OcrReceta.tsx`) y bloque `LeerReceta` en `/carrito`; vista previa con `FileReader.readAsDataURL()` (`DT-06`, sin `blob:`), metadato PDF, tips breves de foto legible, botón `Cancelar` en modal, selector buscable por nombre consumiendo búsqueda difusa del catálogo (`PA-UX-01`), preservando estrictamente `PA-03` (cero inserción parcial). |
| `docs/ux/wireframes/HU-06.md` | Pantallas `HU-06-S1`..`S3`, dropzone móvil `375px` / desktop `1440px`, nota LPDP y selectores ARIA preservados. |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #3`, `§3.1`, `DT-06`) | Combobox accesible (`role="combobox"`, `aria-expanded`, `aria-controls`, `role="listbox"`, `role="option"`), debounce `250-300 ms` + min 2 chars consumiendo `buscarCatalogo`, corrección del bug en `confirmar()` (`navigate('/carrito')` solo si `estado.estado === 'completado'`), prohibición de `URL.createObjectURL` (`blob:`). |
| `frontend/src/components/LeerReceta.tsx`, `frontend/src/pages/OcrReceta.tsx`, `frontend/src/services/catalog.ts` y `frontend/tests/Receta.test.tsx` | Estado actual y 5 pruebas existentes que deben seguir 100% en verde (incluyendo tolerancia defensiva cuando `buscarCatalogo` devuelve `{}`). |

---

## Interfaz observable

- **Rutas y componentes:** `/receta` (`OcrReceta.tsx`), componente `LeerReceta` (`frontend/src/components/LeerReceta.tsx`, embebido también en `/carrito`).
- **Backend:** Cero cambios. Consume `POST /api/v1/ocr/recetas`, `GET /api/v1/ocr/jobs/{id}`, `POST /api/v1/ocr/jobs/{id}/confirmar` y `GET /api/v1/catalogo/buscar?q=...&limit=8`.

---

## Comportamiento observable

### 1. Panel `LeerReceta` y página `/receta` (`OcrReceta.tsx`)
- Estilizados con CSS Modules (`LeerReceta.module.css`, `OcrReceta.module.css`) y primitivas UI (`Card`, `Button`, `AlertBanner`, `ModalDialog`, `Badge`), eliminando estilos inline y usando `<PageMain>` en `OcrReceta.tsx` e íconos nominales de `lucide-react` con `aria-hidden="true"`.
- Conserva `<section aria-label="Leer receta">`, `<h2>Leer receta</h2>`, `<input type="file" accept=".jpg,.jpeg,.png,.pdf" aria-label="Archivo de receta">`, botón `"Leer receta"` (deshabilitado mientras `procesando`), mensaje `"Inicia sesión para leer tu receta médica."` + `<Link to="/login">Iniciar sesión</Link>` cuando `!token`.
- **Tips de foto legible (`§3.1 #7`):** muestra recomendaciones breves de captura (buena iluminación, receta completa sin recortes, formatos `JPG, PNG, PDF`) y nota de privacidad LPDP.
- **Previsualización local CSP-compliant (`DT-06`, `ADR-0021` §6):**
  - Al seleccionar una imagen (`image/jpeg`, `image/png` u otra `image/*`): lee el archivo con **`FileReader.readAsDataURL()`** y renderiza un `<img>` de previsualización (`src` inicia con `data:image/...`) junto al nombre del archivo. **Prohibido usar `URL.createObjectURL` (`blob:`) en todo `LeerReceta.tsx`.**
  - Al seleccionar un PDF (`application/pdf` o extensión `.pdf`): muestra metadato accesible con ícono + nombre del archivo + tamaño (sin `<img>` roto, sin `<iframe>`, sin `blob:`).

### 2. Modal `Validación asistida` — Selector buscable por nombre (`§3.2 #4`, `PA-UX-01`)
- Se despliega cuando el job devuelve `estado === 'requiere_validacion'` mediante diálogo accesible (`role="dialog"`, `aria-modal="true"`, `aria-label="Validación asistida"`) con heading `"Revisa los medicamentos de tu receta"`.
- Por cada ítem sugerido (`item`, `indice`):
  - Muestra el texto detectado (`item.texto`).
  - **Reemplaza el input numérico `ID Producto` por combobox buscable por nombre:**
    - `<input role="combobox" aria-label="Producto {indice}" aria-expanded={...} aria-controls={...} ... />` (tipo texto/búsqueda, NO `type="number"`).
    - Al escribir al menos 2 caracteres (con debounce de `250–300 ms`), invoca `buscarCatalogo(termino, null, 8)` (`GET /api/v1/catalogo/buscar`) tolerando defensivamente respuestas sin `items` (`Array.isArray(res?.items) ? res.items : []`).
    - Muestra las coincidencias en un contenedor `role="listbox"` con opciones `role="option"`. Al elegir una opción, actualiza `item.producto_id = producto.id` y refleja el nombre seleccionado en el input.
  - Conserva `<input aria-label="Cantidad {indice}" type="number" min="1" ... />`.
- **Botón `"Cancelar"` (`§3.1 #7`):** `type="button"`, cierra el modal manteniendo al usuario en la pantalla actual **sin** invocar `POST /api/v1/ocr/jobs/{id}/confirmar` ni alterar el carrito.
- **Botón `"Confirmar receta"`:** deshabilitado si algún ítem tiene `!item.producto_id || item.producto_id <= 0`. Al confirmar:
  - Envía `POST /api/v1/ocr/jobs/{id}/confirmar` con `[{ producto_id, cantidad }]`.
  - **Blindaje estricto `PA-03`:** navega a `/carrito` **únicamente** si `estado.estado === 'completado'`. Si la respuesta (o `OcrApiError` `409`) corresponde a `sin_stock`, cierra el modal, muestra `role="alert"` con el mensaje y la lista `<ul>` de faltantes (`{nombre}: solicitado {solicitado}, disponible {disponible}`), **NO redirige a `/carrito`** y **NO ofrece** ningún botón de inserción parcial.

### 3. Estados transversales preservados (`Receta.test.tsx`)
- `"Procesando receta..."` (`role="status"`), alertas en `role="alert"` (`sin_stock`, error genérico `"No se pudo procesar la receta. Intenta nuevamente"`), sin inserción parcial (`PA-03`).

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Rutas | `/receta`, `/carrito`, `/login` | `App.tsx`, `HU-06` |
| Combobox modal | `role="dialog"` (`aria-label="Validación asistida"`), `role="combobox"` (`aria-label="Producto {indice}"`), `role="listbox"`, `role="option"`, `aria-label="Cantidad {indice}"` | `EVALUACION-ARCH-REDISENO-UX.md:175`, `LeerReceta.tsx` |
| Botones modal | `"Confirmar receta"`, `"Cancelar"` | `LeerReceta.tsx:181`, `KAN-24` |
| Prohibiciones CSP/PA-03 | Cero `URL.createObjectURL` (`blob:`); cero botones de inserción parcial | `ADR-0021` §6 (`DT-06`), `PA-03` |
| Textos preservados | `"Leer receta"`, `"Archivo de receta"`, `"Inicia sesión para leer tu receta médica."`, `"Procesando receta..."`, `"Revisa los medicamentos de tu receta"`, `"No se pudo procesar la receta. Intenta nuevamente"` | `Receta.test.tsx`, `wireframes/HU-06.md` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: 23 archivos / 166 tests + nuevas pruebas `frontend/tests/Kan24OcrReceta.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan24OcrReceta.test.tsx`, `informes/TESTER-KAN-24.md` | `AGENTS.md` |
| **DEV** | `frontend/src/components/LeerReceta.{tsx,module.css}`, `frontend/src/pages/OcrReceta.{tsx,module.css}`, helpers en `frontend/src/**` (sin tests), `informes/DEV-KAN-24.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-24.md`, `informes/VEREDICTO-KAN-24.md` | `AGENTS.md` |

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 2B (`KAN-24` / `UX-T06`) | Pre-aprobación humana (13/12/2026) sobre `PA-UX-01`, `DT-06`, `PA-03`, `ADR-0008`, `ADR-0019` y `ADR-0021` | Usuario humano (pre-aprobado 13/12/2026) |
