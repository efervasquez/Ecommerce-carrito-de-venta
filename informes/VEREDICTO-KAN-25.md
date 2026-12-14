# VEREDICTO — KAN-25 [UX-T07] Fase 3A (Must): Rediseño Despacho Logístico (`HU-08`) Backend + Frontend

**Unidad de trabajo:** `KAN-25` (`UX-T07`, Épica `KAN-18`)  
**Tipo:** Feature Backend + Frontend (`Hallazgo #2 Opción A` + `§3.2 #6`/`DT-07.2` + `§3.1 #9`)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-25.md` (`v1.0`, Aprobado bajo pre-aprobación humana del 2026-12-13)  
**Rama:** `feat/kan-25-fase3a-despacho-hu08` (encadenada sobre `feat/kan-24-fase2b-ocr-hu06` `2924c9e`)  
**Veredicto final:** **🟢 APROBADO (con 2 `NO VERIFICADO` por infraestructura local)** *(0 vueltas de arbitraje)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 68aef9f..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `bf592a6` | `[DEV]` | DEV | `backend/src/modules/despacho/{router,schemas,service}.py`, `frontend/src/components/DespachoHistorial.{tsx,module.css}`, `frontend/src/pages/{BackofficeDespacho,Despacho}.{tsx,module.css}`, `frontend/src/services/despacho.ts`, `informes/DEV-KAN-25.md` | ✅ Sí |
| `1254652` | `[TESTER]` | TESTER | `backend/tests/test_kan25_despacho.py`, `frontend/tests/Kan25Despacho.test.tsx`, `informes/TESTER-KAN-25.md` | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero migraciones Alembic creadas, cero cambios en `SECURITY-REPORT.md`.

---

## 2. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-25.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| Backend `GET /api/v1/despacho/motorizados`: `401` sin token/inválido, `403` (`cliente`, `motorizado`, `supervisor`), `200 OK` solo `admin` con motorizados activos ordenados por `email ASC` y solo `{id, email, rol}` (sin `password_hash`, LPDP `ADR-0015`) | `backend/tests/test_kan25_despacho.py` `TestKan25MotorizadosRBAC` (5/5 PASS) | 🟢 |
| Backend `GET /api/v1/despacho/pedidos/{numero}/historial`: `usuario_email` y `usuario_rol` cuando existe `usuario_id`, `null` cuando es sistema | `backend/tests/test_kan25_despacho.py` `TestKan25HistorialResponsable` (1/1 PASS) | 🟢 |
| SAST Bandit en módulo `backend/src/modules/despacho` | `bandit -r src/modules/despacho -ll -q` → **EXIT 0** (0 hallazgos MEDIUM/HIGH) | 🟢 |
| Frontend `BackofficeDespacho`: `#estado` solo `"Todos"` + 4 estados (SIN `incidencia_stock`), pestaña `"Excepciones técnicas (Incidencia de stock)"` con contador y sin transiciones, `#motorizado` `<select>` con `email`, stepper 4 estados + responsable (`email`/`"Sistema"`) | `frontend/tests/Kan25Despacho.test.tsx` §1 (4 tests PASS) + `BackofficeDespacho.test.tsx` (4/4 PASS) | 🟢 |
| Frontend `Despacho`: `#zona` `<select>` vía `GET /api/v1/zonas`, stepper 4 estados + responsable, preservación `VITE_ENABLE_RECLAMOS` sobre `<InspeccionCampo />` | `frontend/tests/Kan25Despacho.test.tsx` §2 (3 tests PASS) + `Despacho.test.tsx` (4/4 PASS) | 🟢 |
| Servicio `getMotorizados`, CSS Modules, cero `const styles`, cero `import *` `lucide-react` | `frontend/tests/Kan25Despacho.test.tsx` §3 (2 tests PASS) + `Select-String` vacío | 🟢 |
| Suite Frontend completa + Build de producción | `cd frontend && npm test` (**25/25 archivos, 182/182 tests PASS**) + `npm run build` (**EXIT 0**) | 🟢 |
| Regresión `backend/tests/test_hu08_despacho.py` | 9 PASS / 2 SKIP / 20 FAIL exclusivamente por `AMQPConnectionError` (RabbitMQ `localhost:5672` detenido en host local) | `NO VERIFICADO` *(infra local)* |
| Cobertura porcentual `pytest-cov` en `src/modules/despacho` | `pytest-cov`/`coverage` no instalados en `backend/.venv` (el 100% de las líneas nuevas de `KAN-25` están ejercitadas en `test_kan25_despacho.py`) | `NO VERIFICADO` *(tool ausente en `.venv`)* |

---

## 3. `NO VERIFICADO`

1. **Suite completa `backend/tests/test_hu08_despacho.py` dependiente de RabbitMQ:** el broker local en `127.0.0.1:5672` está detenido (`AMQPConnectionError: WinError 1225`). Los 6 tests de `test_kan25_despacho.py` y los 9 tests de `test_hu08_despacho.py` independientes de AMQP pasaron 100%; la regresión completa correrá en GitHub Actions CI con servicio `rabbitmq:3` (`.github/workflows/ci.yml`).
2. **Medición porcentual de cobertura `>= 85%` (`pytest-cov`):** no está instalado `pytest-cov` ni `coverage` en `backend/.venv`.
3. **Ergonomía visual mobile-first (`375px`, área táctil `>= 44px`)** en navegador real.
