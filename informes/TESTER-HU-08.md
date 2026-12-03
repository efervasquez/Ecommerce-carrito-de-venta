# Informe de Entrega — TESTER (HU-08)

**Unidad:** HU-08 — Buzón de despacho y ciclo de vida de pedidos (`KAN-17`, FEATURE)
**Documento base:** `contratos/CONTRATO-HU-08.md` (v2, aprobado 2026-11-27)
**Rama:** `feat/hu-08-despacho`
**Commits previos de pruebas:**
- `956c9ec` (`[TESTER] Pruebas caja negra HU-08 buzon de despacho y ciclo de vida`)
- `f07944d` (`[TESTER] Estabiliza harness HU-08: activacion HU-01 y estado por prueba`)

**Autor:** Agente TESTER

## 1. Cobertura

Pruebas de caja negra escritas contra la interfaz observable definida en `contratos/CONTRATO-HU-08.md` (v2), sin inspeccionar el código de producción:

- RBAC y sesión: HTTP 401 sin sesión y HTTP 403 para rol `cliente` en los 7 endpoints de `/api/v1/despacho/...`; acceso `admin` al buzón y consolidación por zona; HTTP 403 si un `motorizado` intenta asignar lotes (`POST /api/v1/despacho/asignaciones`).
- Buzón y consolidación por zona: listado con los campos obligatorios (`numero`, `estado`, `zona_id`, `distrito`, `metodo_entrega`, `motorizado_id`, `monto`, `creado_en`), filtro por `estado` y `zona_id`, y conteos por zona (`pedidos_registrados`, `pedidos_preparando`, `pedidos_en_camino`, `pedidos_entregados`).
- Asignación a motorizado (admin): transición de lote a `Preparando producto` con `motorizado_id`, atomicidad ante estados mezclados (HTTP 409 sin asignación parcial), y rechazo de `motorizado_id` inválido (HTTP 404/422).
- Auto-asignación FIFO (motorizado): orden cronológico en `GET /api/v1/despacho/pedidos/pendientes`, rechazo 409 al intentar saltarse la fila y asignación del más antiguo a `Preparando producto`.
- Ciclo de vida de 4 estados: recorrido `Registrado` → `Preparando producto` → `En camino` → `Entregado` y rechazo HTTP 409 con el mensaje exacto ante salto inválido manteniendo el estado.
- Auditoría (`GET /api/v1/despacho/pedidos/{numero}/historial`): secuencia cronológica con `estado_anterior`, `estado_nuevo`, `usuario_id` y `timestamp`; HTTP 404 para pedido inexistente.
- Frontend: `/backoffice/despacho` (buzón agrupado por zona, conteos, filtro por estado y asignación de lote) y `/despacho` (pendientes FIFO, auto-asignación, avance `En camino` → `Entregado` y mensaje exacto de transición inválida 409).

## 2. Matriz Backend (`backend/tests/test_hu08_despacho.py`)

| Caso del contrato | Prueba | Resultado |
|---|---|---|
| Sin sesión en `GET /api/v1/despacho/pedidos` | `TestRBAC::test_sin_sesion_retorna_401[GET-/api/v1/despacho/pedidos-None]` | PASSED |
| Sin sesión en `GET /api/v1/despacho/zonas` | `TestRBAC::test_sin_sesion_retorna_401[GET-/api/v1/despacho/zonas-None]` | PASSED |
| Sin sesión en `POST /api/v1/despacho/asignaciones` | `TestRBAC::test_sin_sesion_retorna_401[POST-/api/v1/despacho/asignaciones-body2]` | PASSED |
| Sin sesión en `GET /api/v1/despacho/pedidos/pendientes` | `TestRBAC::test_sin_sesion_retorna_401[GET-/api/v1/despacho/pedidos/pendientes-None]` | PASSED |
| Sin sesión en `POST /api/v1/despacho/pedidos/{numero}/auto-asignar` | `TestRBAC::test_sin_sesion_retorna_401[POST-/api/v1/despacho/pedidos/BL-1/auto-asignar-None]` | PASSED |
| Sin sesión en `PATCH /api/v1/despacho/pedidos/{numero}/estado` | `TestRBAC::test_sin_sesion_retorna_401[PATCH-/api/v1/despacho/pedidos/BL-1/estado-body5]` | PASSED |
| Sin sesión en `GET /api/v1/despacho/pedidos/{numero}/historial` | `TestRBAC::test_sin_sesion_retorna_401[GET-/api/v1/despacho/pedidos/BL-1/historial-None]` | PASSED |
| Rol `cliente` en `GET /api/v1/despacho/pedidos` | `TestRBAC::test_rol_cliente_retorna_403[GET-/api/v1/despacho/pedidos-None]` | PASSED |
| Rol `cliente` en `GET /api/v1/despacho/zonas` | `TestRBAC::test_rol_cliente_retorna_403[GET-/api/v1/despacho/zonas-None]` | PASSED |
| Rol `cliente` en `POST /api/v1/despacho/asignaciones` | `TestRBAC::test_rol_cliente_retorna_403[POST-/api/v1/despacho/asignaciones-body2]` | PASSED |
| Rol `cliente` en `GET /api/v1/despacho/pedidos/pendientes` | `TestRBAC::test_rol_cliente_retorna_403[GET-/api/v1/despacho/pedidos/pendientes-None]` | PASSED |
| Rol `cliente` en `POST /api/v1/despacho/pedidos/{numero}/auto-asignar` | `TestRBAC::test_rol_cliente_retorna_403[POST-/api/v1/despacho/pedidos/BL-1/auto-asignar-None]` | PASSED |
| Rol `cliente` en `PATCH /api/v1/despacho/pedidos/{numero}/estado` | `TestRBAC::test_rol_cliente_retorna_403[PATCH-/api/v1/despacho/pedidos/BL-1/estado-body5]` | PASSED |
| Rol `cliente` en `GET /api/v1/despacho/pedidos/{numero}/historial` | `TestRBAC::test_rol_cliente_retorna_403[GET-/api/v1/despacho/pedidos/BL-1/historial-None]` | PASSED |
| Rol `admin` lee buzón y zonas | `TestRBAC::test_admin_puede_leer_buzon_y_zonas` | PASSED |
| Rol `motorizado` no puede asignar lotes (403) | `TestRBAC::test_motorizado_no_puede_asignar_lotes` | PASSED |
| Buzón lista pedidos `Registrado` con campos del contrato | `TestBuzon::test_buzon_lista_pedidos_registrados_con_campos_del_contrato` | PASSED |
| Buzón filtra por `zona_id` | `TestBuzon::test_buzon_filtra_por_zona` | PASSED |
| Consolidación por zona expone conteos por estado | `TestBuzon::test_zonas_expone_conteos_por_estado` | PASSED |
| Asignación válida pasa lote a `Preparando producto` | `TestAsignacion::test_asignacion_valida_pasa_lote_a_preparando` | PASSED |
| Asignación no parcial ante estados mezclados (409) | `TestAsignacion::test_asignacion_no_parcial_con_estados_mezclados` | PASSED |
| Asignación no parcial ante zonas mezcladas (409) | `TestAsignacion::test_asignacion_no_parcial_con_zonas_mezcladas` | SKIPPED (`NO VERIFICADO`: 1 zona en seed) |
| `motorizado_id` inválido retorna 422 o 404 | `TestAsignacion::test_motorizado_id_invalido_retorna_422_o_404` | PASSED |
| Pendientes en orden cronológico (FIFO) | `TestAutoAsignacion::test_pendientes_orden_fifo_por_llegada` | PASSED |
| Auto-asignar toma el más antiguo y rechaza saltarse la fila (409) | `TestAutoAsignacion::test_auto_asignar_toma_el_mas_antiguo_y_rechaza_saltarse_la_fila` | PASSED |
| Recorrido `Preparando producto` → `En camino` → `Entregado` | `TestCicloVida::test_recorrido_preparando_en_camino_entregado` | PASSED |
| Salto inválido retorna 409 con mensaje exacto y conserva estado | `TestCicloVida::test_salto_invalido_retorna_409_con_mensaje_exacto` | PASSED |
| Pedido asignado a otro motorizado retorna 403 | `TestCicloVida::test_pedido_de_otro_motorizado_retorna_403` | SKIPPED (`NO VERIFICADO`: 1 motorizado en seed) |
| Historial registra transiciones, `usuario_id` y `timestamp` | `TestHistorial::test_historial_registra_transiciones_usuario_y_tiempo` | PASSED |
| Historial de pedido inexistente retorna 404 | `TestHistorial::test_historial_pedido_inexistente_retorna_404` | PASSED |
| Pedido `incidencia_stock` fuera del flujo de 4 estados | `TestNoVerificado::test_incidencia_stock_no_transiciona` | SKIPPED (`NO VERIFICADO`: decisión 4) |

## 3. Matriz Frontend

### `frontend/tests/BackofficeDespacho.test.tsx`

| Caso del contrato | Prueba (`HU-08 /backoffice/despacho — buzón y asignación`) | Resultado |
|---|---|---|
| Buzón agrupado por zona con pedidos registrados | `muestra el buzón agrupado por zona con los pedidos registrados` | PASS |
| Conteos por zona devueltos por el buzón | `muestra los conteos por zona devueltos por el buzón` | PASS |
| Filtro de buzón por `estado` | `filtra el buzón por estado` | PASS |
| Asignación de lote seleccionado al motorizado | `asigna el lote seleccionado al motorizado` | PASS |

### `frontend/tests/Despacho.test.tsx`

| Caso del contrato | Prueba (`HU-08 /despacho — pendientes FIFO y ciclo de vida`) | Resultado |
|---|---|---|
| Pendientes de la zona en orden de llegada (FIFO) | `muestra los pendientes de la zona en orden de llegada (FIFO)` | PASS |
| Auto-asignación del pedido más antiguo (`POST auto-asignar`) | `auto-asigna el pedido más antiguo por POST auto-asignar` | PASS |
| Avance `En camino` y luego `Entregado` | `avanza el pedido a En camino y luego a Entregado` | PASS |
| Mensaje exacto de transición inválida (409) | `muestra el mensaje exacto de transición inválida (409)` | PASS |

## 4. Evidencia de Ejecución

### Backend (`C:\Temp2\wt-hu-08-despacho\backend`)

```text
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_hu08_despacho.py -v --color=no
collected 31 items
28 passed, 3 skipped in 247.10s (0:04:07)
Exit code: 0
```

### Frontend — archivos HU-08 (`C:\Temp2\wt-hu-08-despacho\frontend`)

```text
npx vitest run tests/BackofficeDespacho.test.tsx tests/Despacho.test.tsx
Test Files  2 passed (2)
Tests       8 passed (8)
Duration    6.06s
Exit code: 0
```

### Frontend — suite completa (`C:\Temp2\wt-hu-08-despacho\frontend`)

```text
npx vitest run
Test Files  14 passed (14)
Tests       54 passed (54)
Duration    18.29s
Exit code: 0
```

## 5. Nota de vuelta 2 (estabilización del harness y contrato v2)

- **Contrato v2 (2026-11-27):** tras el arbitraje del DEV, el contrato aclaró que `GET /api/v1/despacho/pedidos` cuando lo invoca un `motorizado` devuelve únicamente sus propios pedidos (el buzón completo queda reservado a `admin`).
- **Estabilización en `f07944d` (`[TESTER] Estabiliza harness HU-08: activacion HU-01 y estado por prueba`):**
  - El fixture `make_client` pasó a ser síncrono para instanciar `httpx.AsyncClient` dentro del event loop `session` de cada test (evita errores `Future attached to a different loop` al compartir loop de `tests/pytest.ini`).
  - Se reemplazó el reset parcial de inventario por `reset_shared_state`, limpiando tablas operativas (`pedido_estado_historial`, `auditoria_receta_pendiente`, `pagos`, `pedido_items`, `pedidos`, `recetas`, `carrito_items`, `carritos`, `direcciones`, `inventario_stock`) y conservando `usuarios` y `zonas` del seed.
  - Se alineó la activación de clientes con el patrón de HU-01 (`purge_activation_queue` + `consume_activation_event`).

## 6. Casos `NO VERIFICADO`

1. **`TestNoVerificado::test_incidencia_stock_no_transiciona` (SKIPPED):**
   - Motivo: según `contratos/CONTRATO-HU-08.md` (decisión aprobada #4), provocar `incidencia_stock` requiere una inconsistencia física de stock no observable desde caja negra; ya queda `NO VERIFICADO` desde HU-07.
2. **`TestAsignacion::test_asignacion_no_parcial_con_zonas_mezcladas` (SKIPPED):**
   - Motivo: el seed local activo expone una única zona activa, por lo que no es posible generar dos pedidos en zonas distintas desde la interfaz observable para probar mezcla de zonas.
3. **`TestCicloVida::test_pedido_de_otro_motorizado_retorna_403` (SKIPPED):**
   - Motivo: el seed de usuarios RBAC crea un único usuario `motorizado`, por lo que no es posible producir un pedido en `Preparando producto` asignado a otro motorizado y comprobar el 403 específico entre pares (el 403 por rol `cliente` y por `motorizado` asignando lotes sí queda cubierto en `TestRBAC`).

## 7. Alcance y Rutas

- Pruebas escritas exclusivamente como caja negra contra `contratos/CONTRATO-HU-08.md` (v2), sin leer ni modificar código de producción (`backend/src/**`, `frontend/src/**`).
- El frontend mockea `fetch` y `useAuthStore` para verificar el comportamiento observable de `/backoffice/despacho` y `/despacho`.
- Archivos de entrega del TESTER en esta rama:
  - `backend/tests/test_hu08_despacho.py` (commits `956c9ec`, `f07944d`)
  - `frontend/tests/BackofficeDespacho.test.tsx` (commit `956c9ec`)
  - `frontend/tests/Despacho.test.tsx` (commit `956c9ec`)
  - `informes/TESTER-HU-08.md`
