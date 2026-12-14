# Informe de Entrega — TESTER (KAN-25 / UX-T07)

**Unidad:** `KAN-25` (`UX-T07`) — Fase 3A (Must): Rediseño Despacho Logístico (`HU-08`) Backend + Frontend (`GET /api/v1/despacho/motorizados`, responsable en historial, dropdowns motorizados/zonas, stepper 4 estados y pestaña `Excepciones técnicas`)  
**Documento base:** `contratos/CONTRATO-KAN-25.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature Backend + Frontend (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-25-fase3a-despacho-hu08`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz Backend (`backend/tests/test_kan25_despacho.py` — 6 tests)

| Sección del contrato (`CONTRATO-KAN-25.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§1 `GET /api/v1/despacho/motorizados` — Sin token / token inválido → `401`** | `TestKan25MotorizadosRBAC::test_sin_token_y_token_invalido_retornan_401` | **PASS** |
| **§1 `GET /api/v1/despacho/motorizados` — Rol `cliente` → `403`** | `TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[cliente]` | **PASS** |
| **§1 `GET /api/v1/despacho/motorizados` — Rol `motorizado` → `403`** | `TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[motorizado]` | **PASS** |
| **§1 `GET /api/v1/despacho/motorizados` — Rol `supervisor` → `403`** | `TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[supervisor]` | **PASS** |
| **§1 `GET /api/v1/despacho/motorizados` — Solo `admin` → `200 OK`, únicamente motorizados activos ordenados por `(email ASC, id ASC)`, exactamente `{id, email, rol}` sin `password_hash`, sin inactivos/suspendidos ni otros roles** | `TestKan25MotorizadosRBAC::test_admin_retorna_200_solo_motorizados_activos_ordenados_y_sin_campos_sensibles` | **PASS** |
| **§2 `GET /api/v1/despacho/pedidos/{numero}/historial` — `usuario_email` y `usuario_rol` cuando existe `usuario_id`, y `null` cuando `usuario_id` es `None` (verificado con `admin` y `motorizado`)** | `TestKan25HistorialResponsable::test_historial_incluye_usuario_email_y_usuario_rol_o_null_si_es_sistema` | **PASS** |

---

## 2. Matriz Frontend (`frontend/tests/Kan25Despacho.test.tsx` — 9 tests)

| Sección del contrato (`CONTRATO-KAN-25.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§3 `BackofficeDespacho` — `#estado` solo `"Todos"` + 4 estados obligatorios SIN `incidencia_stock`** | `1. Buzón de despacho (/backoffice/despacho)` › `#estado contiene exclusivamente Todos + 4 estados obligatorios SIN incidencia_stock` | **PASS** |
| **§3 `BackofficeDespacho` — Pestaña `"Excepciones técnicas (Incidencia de stock)"` con contador, aislamiento de `incidencia_stock` y sin botones de transición logística** | `1. Buzón de despacho (/backoffice/despacho)` › `pestaña "Excepciones técnicas (Incidencia de stock)" aísla incidencia_stock con contador y sin botones de transición logística` | **PASS** |
| **§3 `BackofficeDespacho` — `#motorizado` es `<select>` poblado por `GET /api/v1/despacho/motorizados` mostrando `email`** | `1. Buzón de despacho (/backoffice/despacho)` › `#motorizado es <select> poblado por GET /api/v1/despacho/motorizados mostrando email` | **PASS** |
| **§3 `BackofficeDespacho` — Historial con stepper de 4 estados + responsable (`email` o `"Sistema"`)** | `1. Buzón de despacho (/backoffice/despacho)` › `historial en BackofficeDespacho muestra stepper de 4 estados y responsable (email o "Sistema")` | **PASS** |
| **§4 `Despacho` — `#zona` es `<select>` poblado por `GET /api/v1/zonas` mostrando `"nombre - distrito"`** | `2. Hoja de ruta motorizado (/despacho)` › `#zona es <select> poblado por GET /api/v1/zonas mostrando "nombre - distrito"` | **PASS** |
| **§4 `Despacho` — Historial con stepper de 4 estados + responsable (`email` o `"Sistema"`)** | `2. Hoja de ruta motorizado (/despacho)` › `historial en Despacho muestra stepper de 4 estados y responsable (email o "Sistema")` | **PASS** |
| **§4 `Despacho` — Preservación del flag `VITE_ENABLE_RECLAMOS` sobre `<InspeccionCampo />`** | `2. Hoja de ruta motorizado (/despacho)` › `preserva feature flag VITE_ENABLE_RECLAMOS sobre <InspeccionCampo />` | **PASS** |
| **Interfaz servicio `frontend/src/services/despacho.ts` — exportación `getMotorizados`** | `3. Servicio despacho.ts y arquitectura UI ADR-0021` › `services/despacho.ts exporta getMotorizados` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — Cero `const styles`, CSS Modules, cero `import * lucide-react`** | `3. Servicio despacho.ts y arquitectura UI ADR-0021` › `elimina const styles inline, usa CSS Modules (*.module.css) y cero import * lucide-react en BackofficeDespacho y Despacho` | **PASS** |

### No-regresión de pruebas Frontend `HU-08` existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/BackofficeDespacho.test.tsx` | 4 | **PASS** |
| `frontend/tests/Despacho.test.tsx` | 4 | **PASS** |

---

## 3. Cómo se corren las pruebas

Backend:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan25_despacho.py -v --color=no
```

Frontend focalizado (`KAN-25` + `HU-08`):

```powershell
cd frontend
npx vitest run tests/Kan25Despacho.test.tsx tests/BackofficeDespacho.test.tsx tests/Despacho.test.tsx
```

Suite completa (para `veredicto` del LEAD):

```powershell
cd frontend && npm test && npm run build
cd backend && .\.venv\Scripts\python.exe -m pytest tests/test_hu08_despacho.py tests/test_kan25_despacho.py -q --color=no
```

---

## 4. Evidencia de ejecución

### Backend

```text
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan25_despacho.py -v --color=no

tests\test_kan25_despacho.py::TestKan25MotorizadosRBAC::test_sin_token_y_token_invalido_retornan_401 PASSED
tests\test_kan25_despacho.py::TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[cliente] PASSED
tests\test_kan25_despacho.py::TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[motorizado] PASSED
tests\test_kan25_despacho.py::TestKan25MotorizadosRBAC::test_roles_no_admin_retornan_403[supervisor] PASSED
tests\test_kan25_despacho.py::TestKan25MotorizadosRBAC::test_admin_retorna_200_solo_motorizados_activos_ordenados_y_sin_campos_sensibles PASSED
tests\test_kan25_despacho.py::TestKan25HistorialResponsable::test_historial_incluye_usuario_email_y_usuario_rol_o_null_si_es_sistema PASSED

============================== 6 passed in 9.72s ==============================
```

### Frontend

```text
cd frontend
npx vitest run tests/Kan25Despacho.test.tsx tests/BackofficeDespacho.test.tsx tests/Despacho.test.tsx

 ✓ tests/BackofficeDespacho.test.tsx (4 tests) 874ms
 ✓ tests/Despacho.test.tsx (4 tests) 997ms
 ✓ tests/Kan25Despacho.test.tsx (9 tests) 2371ms

 Test Files  3 passed (3)
      Tests  17 passed (17)
   Duration  5.01s
```

---

## 5. `NO VERIFICADO`

- `backend/tests/test_hu08_despacho.py` requiere RabbitMQ local (`127.0.0.1:5672` estaba detenido durante esta corrida; `test_kan25_despacho.py` se diseñó con aislamiento directo sobre MySQL `test_botica` + login real para correr de forma autónoma); su ejecución completa, la cobertura `>= 85%` de `src/modules/despacho`, Bandit SAST y `npm run build` corresponden al LEAD en `veredicto`.
- Ergonomía visual mobile-first (`375px`, área táctil `>= 44px`) en navegador real (`jsdom` no computa estilos CSS Modules).

---

## 6. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `backend/tests/test_kan25_despacho.py`
  - `frontend/tests/Kan25Despacho.test.tsx`
  - `informes/TESTER-KAN-25.md`
- No se modificaron `test_hu08_despacho.py`, `BackofficeDespacho.test.tsx`, `Despacho.test.tsx`, `backend/src/**`, `frontend/src/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
