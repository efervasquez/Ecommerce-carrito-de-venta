# Informe TESTER — Refactor `KAN-14` (Pruebas de caracterización y línea base)

- **Contrato:** `contratos/CONTRATO-KAN-14.md` (**v1**, aprobado 2026-12-03)
- **Worktree:** `C:\Temp2\wt-kan-14`
- **Rama:** `fix/kan-14-pytest-aislamiento`
- **Tipo de tarea:** Refactor (pruebas de caracterización previas al cambio del DEV)
- **Rutas tocadas:**
  - `backend/tests/test_kan14_settings_caracterizacion.py`
  - `informes/TESTER-KAN-14.md`

---

## 1. Cobertura de caracterización ("Comportamiento que no cambia")

| Caso de la spec | Prueba que lo fotografía | Resultado actual | Notas de caracterización |
|---|---|---|---|
| Carga de settings por env (`MYSQL_HOST`, `LOG_LEVEL`, `RABBITMQ_URL`, etc.) y herencia de `BaseSettings` | `tests/test_kan14_settings_caracterizacion.py::test_settings_hereda_de_base_settings_y_carga_variables_de_entorno` y `::test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio` | PASSED | Se verifica `Settings()` con `monkeypatch` y `get_settings()` en subproceso limpio para fotografiar el comportamiento sin contaminación heredada de `test_config.py`. |
| Sin credenciales embebidas en `src/config.py` | `tests/test_config.py::test_settings_no_hardcoded_credentials_in_source` | PASSED | Ejecutada en la corrida combinada de línea base. |
| Override dinámico en `Settings()` | `tests/test_kan14_settings_caracterizacion.py::test_settings_override_dinamico_en_instancia_nueva` | PASSED | `monkeypatch.setenv("LOG_LEVEL", "WARNING")` / `"ERROR"` reflejado en nuevas instancias `Settings()`. |
| Caché en ejecución productiva (`get_settings()` sin cambio de entorno) | `tests/test_kan14_settings_caracterizacion.py::test_get_settings_devuelve_instancia_cacheada_en_llamadas_consecutivas` y `::test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio` | PASSED | Llamadas consecutivas devuelven la misma instancia (`first is second`). |
| Interfaz observable de `database.py` (`get_engine()`, `get_sessionmaker()`) | `tests/test_kan14_settings_caracterizacion.py::test_database_engine_y_sessionmaker_interfaz_observable` | PASSED | Devuelven instancias `AsyncEngine` y `async_sessionmaker`. |
| Suite funcional `/api/v1/health` (200 OK y 503 degradado) | `tests/test_kan14_settings_caracterizacion.py::test_health_endpoint_ok_y_degradado_caracterizacion` + `tests/test_health.py` | PASSED | Respuestas HTTP y payloads exactos con dependencias simuladas. |
| Logging JSON (`X-Correlation-ID` + sin fugas de secretos) | `tests/test_kan14_settings_caracterizacion.py::test_logging_correlation_id_caracterizacion`, `::test_json_formatter_estructura_y_no_filtra_secretos` + `tests/test_logging.py` | PASSED | Generación de UUID, propagación de `X-Correlation-ID`, estructura JSON y omisión de `password`/`credit_card` en texto plano. |

### Casos `NO VERIFICADO`

Ninguno dentro del alcance de caracterización.

---

## 2. Ejecución de pruebas de caracterización (100% PASS sobre el código actual)

### Corrida aislada de las nuevas pruebas de caracterización
```text
cd C:\Temp2\wt-kan-14\backend
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_kan14_settings_caracterizacion.py -v --color=no
```
Resultado observado:
```text
tests\test_kan14_settings_caracterizacion.py::test_settings_hereda_de_base_settings_y_carga_variables_de_entorno PASSED [ 12%]
tests\test_kan14_settings_caracterizacion.py::test_settings_override_dinamico_en_instancia_nueva PASSED [ 25%]
tests\test_kan14_settings_caracterizacion.py::test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio PASSED [ 37%]
tests\test_kan14_settings_caracterizacion.py::test_get_settings_devuelve_instancia_cacheada_en_llamadas_consecutivas PASSED [ 50%]
tests\test_kan14_settings_caracterizacion.py::test_database_engine_y_sessionmaker_interfaz_observable PASSED [ 62%]
tests\test_kan14_settings_caracterizacion.py::test_health_endpoint_ok_y_degradado_caracterizacion PASSED [ 75%]
tests\test_kan14_settings_caracterizacion.py::test_logging_correlation_id_caracterizacion PASSED [ 87%]
tests\test_kan14_settings_caracterizacion.py::test_json_formatter_estructura_y_no_filtra_secretos PASSED [100%]

============================== 8 passed in 2.77s ==============================
```

### Corrida combinada exigida en el encargo (línea base)
```text
cd C:\Temp2\wt-kan-14\backend
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_config.py tests\test_health.py tests\test_logging.py tests\test_kan14_settings_caracterizacion.py -v --color=no
```
Resultado observado:
```text
============================= test session starts =============================
platform win32 -- Python 3.15.0, pytest-9.1.1, pluggy-1.7.0 -- C:\Temp2\wt-kan-14\backend\.venv\Scripts\python.exe
cachedir: .pytest_cache
rootdir: C:\Temp2\wt-kan-14\backend\tests
configfile: pytest.ini
plugins: anyio-4.15.1, asyncio-1.4.0
asyncio: mode=Mode.AUTO, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=session
collecting ... collected 20 items

tests\test_config.py::test_settings_loads_from_environment_variables PASSED [  5%]
tests\test_config.py::test_settings_no_hardcoded_credentials_in_source PASSED [ 10%]
tests\test_config.py::test_settings_override_via_monkeypatch PASSED      [ 15%]
tests\test_health.py::test_health_check_success_returns_200 PASSED       [ 20%]
tests\test_health.py::test_health_check_mysql_failure_returns_503 PASSED [ 25%]
tests\test_health.py::test_health_check_rabbitmq_failure_returns_503 PASSED [ 30%]
tests\test_health.py::test_health_check_both_dependencies_failure_returns_503 PASSED [ 35%]
tests\test_logging.py::test_x_correlation_id_generated_automatically PASSED [ 40%]
tests\test_logging.py::test_x_correlation_id_propagated_from_request PASSED [ 45%]
tests\test_logging.py::test_json_log_formatter_structure PASSED          [ 50%]
tests\test_logging.py::test_request_emits_json_log_with_correlation_id PASSED [ 55%]
tests\test_logging.py::test_logging_does_not_leak_secrets PASSED         [ 60%]
tests\test_kan14_settings_caracterizacion.py::test_settings_hereda_de_base_settings_y_carga_variables_de_entorno PASSED [ 65%]
tests\test_kan14_settings_caracterizacion.py::test_settings_override_dinamico_en_instancia_nueva PASSED [ 70%]
tests\test_kan14_settings_caracterizacion.py::test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio PASSED [ 75%]
tests\test_kan14_settings_caracterizacion.py::test_get_settings_devuelve_instancia_cacheada_en_llamadas_consecutivas PASSED [ 80%]
tests\test_kan14_settings_caracterizacion.py::test_database_engine_y_sessionmaker_interfaz_observable PASSED [ 85%]
tests\test_kan14_settings_caracterizacion.py::test_health_endpoint_ok_y_degradado_caracterizacion PASSED [ 90%]
tests\test_kan14_settings_caracterizacion.py::test_logging_correlation_id_caracterizacion PASSED [ 95%]
tests\test_kan14_settings_caracterizacion.py::test_json_formatter_estructura_y_no_filtra_secretos PASSED [100%]

======================== 20 passed in 76.29s (0:01:16) ========================
```
*(Nota: la duración de `76.29s` se debe a que `test_config.py` deja cacheado `192.168.1.100` en `get_settings()` y las 3 llamadas sin mock a `/api/v1/health` en `test_logging.py` agotan timeout TCP contra `192.168.1.100` antes de responder 503.)*

---

## 3. Evidencia medida del defecto actual (línea base "antes" del DEV)

### 3.1 Contaminación de `get_settings()` tras `tests\test_config.py`
1. Verificación directa en proceso tras `pytest.main(['-c', 'tests/pytest.ini', 'tests/test_config.py', '-q'])`:
```text
3 passed in 0.30s
AFTER test_config, mysql_host = 192.168.1.100 database_url = mysql+aiomysql://custom_user:custom_password_xyz@192.168.1.100:3306/custom_botica_db
```
2. Corrida conjunta `test_config.py` + `test_hu01_auth.py` (caso representativo):
```text
cd C:\Temp2\wt-kan-14\backend
.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests\test_config.py tests\test_hu01_auth.py -k "test_settings_loads_from_environment_variables or test_camino_feliz_email_nuevo_retorna_200_mensaje_generico" -v --color=no
```
Salida observada (`exit code 1`):
```text
tests\test_config.py::test_settings_loads_from_environment_variables PASSED [ 50%]
tests\test_hu01_auth.py::TestRegistro::test_camino_feliz_email_nuevo_retorna_200_mensaje_generico FAILED [100%]
...
E       OSError: [WinError 121] Se agotó el tiempo de espera del semáforo
...
E               sqlalchemy.exc.OperationalError: (pymysql.err.OperationalError) (2003, "Can't connect to MySQL server on '192.168.1.100'")
================= 1 failed, 1 passed, 25 deselected in 26.25s =================
```

### 3.2 Ejecución de `pytest` desde `backend/` sin `-c tests\pytest.ini`
1. Header de `pytest` sin ruta en CLI (`.\.venv\Scripts\python.exe -m pytest -k test_health_check_success_returns_200 -v --color=no`):
```text
rootdir: C:\Temp2\wt-kan-14\backend
plugins: anyio-4.15.1, asyncio-1.4.0
asyncio: mode=Mode.STRICT, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=function
collecting ... collected 245 items / 244 deselected / 1 selected

tests/test_health.py::test_health_check_success_returns_200 PASSED       [100%]
====================== 1 passed, 244 deselected in 4.06s ======================
Exception ignored while calling deallocator <function Connection.__del__ at ...>:
...
RuntimeError: Event loop is closed
```
2. Fallo de funciones `async def` sin `@pytest.mark.asyncio` al no descubrir `pytest.ini` (`.\.venv\Scripts\python.exe -m pytest -k "test_email_invalido_retorna_422" -v --color=no`):
```text
rootdir: C:\Temp2\wt-kan-14\backend
asyncio: mode=Mode.STRICT, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=function
collecting ... collected 245 items / 243 deselected / 2 selected

tests/test_hu01_auth.py::TestRegistro::test_email_invalido_retorna_422 FAILED [ 50%]
tests/test_hu02_password_recovery.py::TestSolicitarRecuperacion::test_email_invalido_retorna_422 FAILED [100%]

async def functions are not natively supported.
...
====================== 2 failed, 243 deselected in 2.63s ======================
```
