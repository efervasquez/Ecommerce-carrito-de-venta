# Informe de Entrega — TESTER (HU-06)

**Unidad:** HU-06 — Automatización OCR de recetas médicas y bloqueo de checkout W-03 (FEATURE)
**Documento base:** `contratos/CONTRATO-HU-06.md` (v1, aprobado 2026-11-27) y `contratos/CONTRATO-HU-07.md` (v2, bloqueo W-03)
**Rama:** `feat/hu-06-ocr`
**Autor:** Agente TESTER
**Ronda:** Vuelta 1 (`ab0928c`, `fb9602a`) + regularización de informe de entrega (`informes/TESTER-HU-06.md`)

## 1. Cobertura

Pruebas de caja negra alineadas a `CONTRATO-HU-06.md` v1 y `CONTRATO-HU-07.md` v2 (bloqueo W-03):

- **Autenticación y aislamiento de jobs:** `POST /api/v1/ocr/recetas` y `GET /api/v1/ocr/jobs/{job_id}` exigen sesión (`401`), y un job ajeno o inexistente responde `404` de dominio.
- **Subida de receta:** validación de formato JPG/PNG/PDF (`422`), límite de tamaño > 10 MB (`413`) y respuesta `202` con `{ job_id, estado: "procesando", poll_interval_ms: 1500 }`.
- **Polling y estados terminales:** `completado` (inserta ítems y asocia `receta_id` al carrito), `requiere_validacion` (expone `items_sugeridos` y `confianza` sin insertar en carrito), `sin_stock` (descarta inserción parcial PA-03 y emite mensaje exacto con `faltantes`) y `error` (mensaje técnico sin inserción).
- **Validación asistida (fallback):** `POST /api/v1/ocr/jobs/{job_id}/confirmar` con stock válido (`200`), en `sin_stock` o job ya `completado` (`409`), y sobre job ajeno (`404`).
- **Bloqueo de checkout W-03 (ex-HU-07):** `POST /api/v1/checkout` bloquea con `409` y mensaje exacto cuando hay productos `requiere_receta` sin receta validada, y continúa el flujo normal de HU-07 (`200`, `payment_intent_id`, `moneda: "PEN"`) una vez validada la receta.
- **Frontend (`Leer receta`):** presencia del botón, subida y polling hasta `completado` sin redirección a `/login`, apertura de validación asistida en `requiere_validacion`, alerta de faltantes sin redirigir en `sin_stock` y mensaje de reintento en `error`.

## 2. Matriz Backend (`backend/tests/test_hu06_ocr_recetas.py`)

| Caso del contrato | Prueba exacta | Resultado |
|---|---|---|
| Subir receta sin sesión → 401 | `TestAutenticacion::test_subir_receta_sin_sesion_retorna_401` | PASS |
| Consultar job sin sesión → 401 | `TestAutenticacion::test_consultar_job_sin_sesion_retorna_401` | PASS |
| Job inexistente → 404 | `TestAutenticacion::test_job_inexistente_retorna_404` | PASS |
| Job ajeno → 404 | `TestAutenticacion::test_job_ajeno_retorna_404` | PASS |
| Subida válida → 202 + `poll_interval_ms: 1500` | `TestSubida::test_subida_valida_retorna_202_con_polling` | PASS |
| Formato inválido → 422 + mensaje exacto | `TestSubida::test_formato_invalido_retorna_422` | PASS |
| Tamaño > 10 MB → 413 + mensaje exacto | `TestSubida::test_tamano_excedido_retorna_413` | PASS |
| Polling `completado` inserta ítems y asocia `receta_id` | `TestPolling::test_completado_inserta_items_y_asocia_receta` | PASS |
| Polling `requiere_validacion` expone sugeridos sin insertar | `TestPolling::test_requiere_validacion_expone_sugeridos_sin_insertar` | PASS |
| Polling `sin_stock` sin inserción parcial y mensaje exacto | `TestPolling::test_sin_stock_no_inserta_parcial_y_mensaje_exacto` | PASS |
| Polling `error` técnico sin inserción y mensaje exacto | `TestPolling::test_estado_error` | PASS |
| Confirmar `requiere_validacion` válido → 200 e inserta | `TestConfirmar::test_confirmar_valido_completa_e_inserta` | PASS |
| Confirmar job en `sin_stock` → 409 sin inserción | `TestConfirmar::test_confirmar_job_sin_stock_retorna_409` | PASS |
| Confirmar job ya `completado` → 409 | `TestConfirmar::test_confirmar_job_ya_completado_retorna_409` | PASS |
| Confirmar job ajeno → 404 | `TestConfirmar::test_confirmar_job_ajeno_retorna_404` | PASS |
| Checkout con `requiere_receta` sin receta validada → 409 (W-03) | `TestCheckoutReceta::test_checkout_bloquea_producto_requiere_receta` | PASS |
| Checkout con receta validada → 200 continúa HU-07 (W-03) | `TestCheckoutReceta::test_checkout_con_receta_validada_continua_hu07` | PASS |
| Eliminación del documento original tras procesar (LPDP) | `TestPrivacidad::test_documento_original_eliminado` | SKIP: `NO VERIFICADO` (no observable por API pública) |

## 3. Matriz Frontend (`frontend/tests/Receta.test.tsx`)

| Caso observable del contrato | Prueba exacta | Resultado |
|---|---|---|
| Botón `Leer receta` visible | `HU-06 Lectura de receta (OCR) > muestra el botón Leer receta` | PASS |
| Subida + polling + `completado` regresa al carrito | `HU-06 Lectura de receta (OCR) > sube el archivo, sondea el job y en completado vuelve al carrito` | PASS |
| `requiere_validacion` abre validación asistida con texto sugerido | `HU-06 Lectura de receta (OCR) > requiere_validacion abre la validación asistida` | PASS |
| `sin_stock` muestra alerta con faltante y no redirige | `HU-06 Lectura de receta (OCR) > sin_stock muestra la alerta con el faltante sin redirigir` | PASS |
| `error` muestra mensaje técnico de reintento | `HU-06 Lectura de receta (OCR) > error muestra el mensaje de reintento` | PASS |

## 4. Evidencia de Ejecución

### Backend — HU-06 (`test_hu06_ocr_recetas.py`)

```text
cd C:\Temp2\wt-hu-06-ocr\backend
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_hu06_ocr_recetas.py -v --color=no
17 passed, 1 skipped in 99.10s (0:01:39)
```

### Backend — Regresión HU-05 y HU-07 (`test_hu05_cart_reservations.py`, `test_hu07_pagos_pedidos.py`)

```text
cd C:\Temp2\wt-hu-06-ocr\backend
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_hu05_cart_reservations.py tests\test_hu07_pagos_pedidos.py -v --color=no
38 passed, 5 skipped in 263.44s (0:04:23)
```

Desglose observado:
- `tests/test_hu05_cart_reservations.py`: 14 passed, 3 skipped (los 3 skips corresponden a límite guest >10 productos con seed <11 y TTL fuera de contrato observable, igual que en `TESTER-HU-05.md`).
- `tests/test_hu07_pagos_pedidos.py`: 24 passed, 2 skipped (`TestNoVerificado::test_incidencia_stock` y `TestNoVerificado::test_checkout_stock_insuficiente_no_contacta_stripe`).

### Frontend — HU-06 (`tests/Receta.test.tsx`)

```text
cd C:\Temp2\wt-hu-06-ocr\frontend
npx vitest run tests/Receta.test.tsx
Test Files  1 passed (1)
     Tests  5 passed (5)
Duration    22.63s
```

### Frontend — Suite completa

```text
cd C:\Temp2\wt-hu-06-ocr\frontend
npx vitest run
Test Files  12 passed (12)
     Tests  46 passed (46)
Duration    22.09s
```

## 5. Ajustes de la vuelta 1 (`fb9602a`)

- **Activación de `TestPolling::test_estado_error`:** en el commit inicial (`ab0928c`) este caso permanecía en `SKIP` por falta de marcador determinista de fallo técnico; en `fb9602a` se activó utilizando el marcador `receta_error` en el nombre del archivo para verificar `estado == "error"`, el mensaje `"No se pudo procesar la receta. Intenta nuevamente"` y que no se inserten ítems en el carrito.
- **Corrección de `TestAutenticacion::test_job_inexistente_retorna_404`:** originalmente consultaba `/api/v1/ocr/jobs/job-{uuid}`. En `fb9602a` se subió primero una receta válida para detectar el tipo real de `job_id` devuelto por la API (`int` o `str`) y construir un ID inexistente del mismo tipo (`real_job_id + 1_000_003` o mutación de sufijo), verificando `404` de dominio (`detail != "Not Found"`).

## 6. Casos `NO VERIFICADO`

1. **Eliminación física del documento original (LPDP — `TestPrivacidad::test_documento_original_eliminado`, `SKIP`):** la API pública solo expone los endpoints de subida, polling y confirmación sobre resultados estructurados; no existe superficie observable para comprobar el borrado en disco/almacenamiento temporal del archivo original sin inspeccionar el sistema de archivos interno.
2. **Precisión real de Tesseract OCR y normalización con Meilisearch:** conforme a `CONTRATO-HU-06.md` (decisión 4 y avisos de contexto), Tesseract no está instalado y Meilisearch no se encuentra en ejecución en el entorno de pruebas. La suite backend usa `APP_ENV=test` con el proveedor OCR determinista en proceso activado mediante marcadores en el nombre del archivo (`receta_ok`, `receta_lowconf`, `receta_nostock`, `receta_error`). La calidad de extracción real sobre imágenes/PDF y el matching fuzzy en Meilisearch quedan fuera de verificación en esta entrega.

## 7. Alcance respetado y rutas tocadas

- Se trabajó exclusivamente sobre la especificación (`contratos/CONTRATO-HU-06.md` v1 y `contratos/CONTRATO-HU-07.md` v2) sin leer ni modificar código de producción (`backend/src/**`, `frontend/src/**` salvo exclusión de tests), ni contratos, ni `AGENTS.md`, ni otros informes de VEREDICTO/DEV.
- Archivos creados/modificados por TESTER en `feat/hu-06-ocr`:
  - `backend/tests/test_hu06_ocr_recetas.py` (`ab0928c`, `fb9602a`)
  - `frontend/tests/Receta.test.tsx` (`ab0928c`)
  - `informes/TESTER-HU-06.md` (presente informe)
