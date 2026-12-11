# Informe de Veredicto — Refactor `KAN-14` Aislamiento de `get_settings()` y ejecución global de `pytest`

**Fecha:** 2026-12-03
**Documento base:** `contratos/CONTRATO-KAN-14.md` v1, aprobado por usuario humano
**Tipo:** Refactor ("Igual y Mejor")
**Rama:** `fix/kan-14-pytest-aislamiento` (base: `feat/hu-11-reporteria-backoffice` `803ba8d`)
**Entregas:** TESTER `922b0f5`; DEV `27372e3`
**Árbitro:** LEAD

---

## 1. Dictamen

**APROBADO.** El caso `NO VERIFICADO` (corrida global completa de 253 ítems reportada por DEV, verificada por muestreo en el veredicto) fue aceptado por el usuario humano (2026-12-03). Igual ✅ / Mejor ✅.

- **Igual (comportamiento observable conservado):** `20 passed` antes (`77.70s`) → `20 passed` después (`3.14s`) en `tests/test_config.py`, `tests/test_health.py`, `tests/test_logging.py` y `tests/test_kan14_settings_caracterizacion.py`.
- **Mejor (mejora medible verificada):**
  - `pytest` desde `backend/` sin `-c` descubre `backend/pytest.ini` con `asyncio: mode=Mode.AUTO`, `asyncio_default_test_loop_scope=session` y `collected 253 items`.
  - `tests/test_config.py` + `tests/test_hu01_auth.py` sin `-c` pasa `24 passed, 3 skipped in 12.89s` sin contaminación a `192.168.1.100`.
  - `tests/test_hu11_reportes_backoffice.py` sin `-c` pasa `20 passed in 20.20s`.
  - Compatibilidad con `-c tests/pytest.ini` preservada (`8 passed in 2.38s`).
- **Caso `NO VERIFICADO` por LEAD:** la corrida global completa de los 253 ítems en un solo comando fue reportada por el DEV (`237 passed, 16 skipped in 1006.20s`, exit `0`) y no se re-ejecutó íntegra en el veredicto por duración (~17 min); se verificaron directamente los subconjuntos críticos anteriores.

---

## 2. Matriz de trazabilidad (Refactor)

### Comportamiento que no cambia ("Igual")

| Caso que no cambia | Prueba | Antes (LEAD) | Después (LEAD) |
|---|---|---|---|
| Carga de settings por env (`MYSQL_HOST`, `LOG_LEVEL`, `RABBITMQ_URL`) | `test_config.py::test_settings_loads_from_environment_variables` + `test_kan14_settings_caracterizacion.py::test_settings_hereda_de_base_settings_y_carga_variables_de_entorno` + `::test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio` | PASS (`20/20`) | PASS (`20/20`) |
| Sin credenciales embebidas en `src/config.py` | `test_config.py::test_settings_no_hardcoded_credentials_in_source` | PASS | PASS |
| Override dinámico en `Settings()` | `test_config.py::test_settings_override_via_monkeypatch` + `test_kan14_settings_caracterizacion.py::test_settings_override_dinamico_en_instancia_nueva` | PASS | PASS |
| Caché en llamadas consecutivas sin cambio de entorno | `test_kan14_settings_caracterizacion.py::test_get_settings_devuelve_instancia_cacheada_en_llamadas_consecutivas` | PASS | PASS |
| Interfaz de `get_engine()` / `get_sessionmaker()` | `test_kan14_settings_caracterizacion.py::test_database_engine_y_sessionmaker_interfaz_observable` | PASS | PASS |
| `/api/v1/health` (200 y 503) | `test_health.py` (4) + `test_kan14_settings_caracterizacion.py::test_health_endpoint_ok_y_degradado_caracterizacion` | PASS | PASS |
| Logging JSON (`X-Correlation-ID` y sin fugas de secretos) | `test_logging.py` (5) + `test_kan14_settings_caracterizacion.py` (2) | PASS | PASS |

### Mejora medible ("Mejor")

| Qué se midió | Valor hoy ("Antes") | Valor después (LEAD) | Comando de comprobación |
|---|---|---|---|
| Aislamiento de `get_settings()` tras `test_config.py` | `1 failed, 1 passed` (timeout/error `192.168.1.100`); caracterización tardaba `77.70s` | **`24 passed, 3 skipped in 12.89s`**; caracterización bajó a **`3.14s`** | `.\.venv\Scripts\python.exe -m pytest tests\test_config.py tests\test_hu01_auth.py -q --color=no` |
| Descubrimiento de `pytest` desde `backend/` sin `-c` | `rootdir: backend`, `asyncio: mode=Mode.STRICT`, `loop_scope=function` (fallaban `async def`) | **`configfile: pytest.ini`**, `testpaths: tests`, **`asyncio: mode=Mode.AUTO`**, **`loop_scope=session`**, `253 items` | `.\.venv\Scripts\python.exe -m pytest --collect-only --color=no` |
| Compatibilidad con `-c tests\pytest.ini` | `8 passed in 2.53s` | **`8 passed in 2.38s`** | `.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_config.py tests\test_logging.py -q --color=no` |
| Corrida global 253 ítems en un solo comando | Fallaba/colgaba | Reportada por DEV: `237 passed, 16 skipped in 1006.20s` (exit `0`). LEAD verificó `HU-11` (`20 passed in 20.20s`) + suites arriba; corrida completa pendiente de aceptación como **`NO VERIFICADO`** por LEAD o re-ejecución | `.\.venv\Scripts\python.exe -m pytest -q --color=no` |

---

## 3. Propiedad de rutas, calidad del cambio y SAST

* **TESTER (`922b0f5`):** `backend/tests/test_kan14_settings_caracterizacion.py`, `informes/TESTER-KAN-14.md`. Sin tocar `backend/src/**`.
* **DEV (`27372e3`):** `backend/pytest.ini`, `backend/src/config.py`, `backend/src/core/database.py`, `informes/DEV-KAN-14.md`. Sin tocar `backend/tests/**` (verificado con `git diff 922b0f5..HEAD -- backend/tests contratos AGENTS.md frontend`: vacío).
* **Comentarios del porqué:** presentes en `backend/src/config.py` (`# KAN-14:`) y `backend/src/core/database.py` (`# KAN-14:`).
* **SAST (`Bandit` sobre `config.py` y `database.py`):** **0 HIGH, 0 MEDIUM**, `1 LOW` preexistente (`B110` en `config.py:106` del parser de `cors_origins`).
* **Nota operativa conocida:** `aiomysql` sigue emitiendo el aviso no bloqueante `Exception ignored while calling deallocator` al cierre del intérprete tras finalizar las pruebas (no afecta exit code).
