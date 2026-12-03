# CONTRATO — KAN-14 Aislamiento de `get_settings()` y ejecución global de `pytest` backend

**Tipo:** Refactor
**Versión:** v1
**Estado:** Aprobado (2026-12-03, usuario humano)
**Origen:** Jira `KAN-14` (`informes/VEREDICTO-HU-01.md` §4, `VEREDICTO-HU-05..08.md` §4)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-14` | Criterio de cierre: limpiar caché de `get_settings()` entre pruebas, unificar `pytest.ini` en `backend/` y correr toda la suite en un solo comando. |
| `AGENTS.md` §4, §7 y Propiedad de rutas | Reglas de ejecución de `pytest` y límites de rutas `TESTER` vs `DEV`. |
| `backend/src/config.py` (`L118-120`) | `get_settings()` usa `@lru_cache`, conservando valores de `monkeypatch` tras terminar `test_config.py`. |
| `backend/src/core/database.py` (`L14-41`) | `_engine` y `_sessionmaker` globales cacheados sobre `get_settings().database_url`. |
| `backend/tests/conftest.py` (`L16-33`) | Fixture `default_env` sin limpieza de `get_settings.cache_clear()`. |
| `backend/tests/pytest.ini` (`L1-10`) | Configuración `asyncio_mode = auto` y `asyncio_default_test_loop_scope = session` ubicada solo bajo `backend/tests/`. |
| `backend/tests/test_config.py` (`L14-67`) | Invoca `get_settings()` con `MYSQL_HOST=192.168.1.100` vía `monkeypatch` sin limpiar la caché al salir. |

## Alcance

| Dentro | Fuera (no se toca) |
|---|---|
| `backend/pytest.ini` (unificación desde `backend/tests/pytest.ini`), `backend/tests/conftest.py`, `backend/tests/test_config.py`, `backend/src/config.py` / `backend/src/core/database.py` (solo si se requiere limpieza/reinicio seguro en modo test) | Lógica de negocio de `backend/src/modules/**`, rutas HTTP, esquemas Pydantic, migraciones Alembic, `frontend/**` |

## Interfaz observable

- Ejecución CLI de pruebas desde `backend/`:
  - `.\.venv\Scripts\python.exe -m pytest` (sin `-c tests\pytest.ini`)
  - `.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini` (compatibilidad hacia atrás si se mantiene)
- API `src.config.get_settings()` y `src.core.database.get_engine()` / `get_sessionmaker()` consumida por la aplicación FastAPI y las pruebas.

## Comportamiento que no cambia

| Caso | Entrada | Respuesta actual | Se conserva aunque sea raro | Origen |
|---|---|---|---|---|
| Carga de settings por env | Variables `MYSQL_HOST`, `LOG_LEVEL`, `RABBITMQ_URL`, etc. | `Settings` hereda de `BaseSettings` y refleja las variables inyectadas | — | `test_config.py:14-67` |
| Sin credenciales embebidas | Lectura de `src/config.py` | No contiene `root_password`, `prod_secret`, `SuperSecret123!` | — | `test_config.py:69-89` |
| Override dinámico en `Settings()` | `monkeypatch.setenv("LOG_LEVEL", "WARNING")` | `Settings().log_level == "WARNING"` | — | `test_config.py:91-106` |
| Caché en ejecución productiva | Llamadas sucesivas a `get_settings()` sin cambio de entorno | Devuelve instancia `Settings` cacheada (`@lru_cache`) | — | `config.py:118-120` |
| Suites funcionales Sprint 0 y HUs | `test_health.py`, `test_logging.py`, `test_hu01..11*.py` | Mismos resultados PASS/SKIP documentados en cada veredicto | Sí | `VEREDICTO-SPRINT0..HU-11.md` |

> Los valores exactos los confirma el `TESTER` con pruebas de caracterización antes de cualquier cambio del `DEV`.

## Mejora medible

| Qué se mide | Hoy | Esperado | Cómo se comprueba |
|---|---|---|---|
| Aislamiento de `get_settings()` tras `test_config.py` | `get_settings().mysql_host` queda en `"192.168.1.100"` después de `test_config.py` | `get_settings().mysql_host` vuelve al valor del entorno real/`.env` tras cada test | `pytest tests/test_config.py tests/test_hu01_auth.py -q` sin fallo de conexión a `192.168.1.100` |
| Descubrimiento de `pytest` desde `backend/` | Ejecutar `python -m pytest` sin `-c tests\pytest.ini` no carga `asyncio_mode=auto` ni `loop_scope=session` | `cd backend && .\.venv\Scripts\python.exe -m pytest -q` descubre y usa `asyncio_mode=auto` y `loop_scope=session` | Salida de cabecera `pytest`: `asyncio: mode=Mode.AUTO, ..., asyncio_default_test_loop_scope=session` |
| Corrida global en un solo comando | La suite completa falla o se cuelga al ejecutarse junta | La suite `backend/tests/` completa termina en un solo comando con exit code `0` (todos los tests activos en PASS, sin errores de event loop ni contaminación) | `cd backend && .\.venv\Scripts\python.exe -m pytest -q --color=no` |

## Pruebas existentes que siguen en verde

```text
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_config.py tests/test_health.py tests/test_logging.py -q
.\.venv\Scripts\python.exe -m pytest tests/test_hu01_auth.py -q
```

*(Además de los módulos `test_hu02`..`test_hu11` según migración de la rama objetivo.)*

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| TESTER | `backend/tests/**` (incluye `conftest.py`, `test_config.py`, nuevas pruebas de caracterización de aislamiento), `informes/TESTER-KAN-14.md` | `AGENTS.md` |
| DEV | `backend/src/config.py`, `backend/src/core/database.py`, `backend/pytest.ini` *(DECISIÓN PROPUESTA: habilitar configuración raíz en `backend/`)*, `informes/DEV-KAN-14.md` | `AGENTS.md` + **decisión propuesta** |
| LEAD / humano | `contratos/CONTRATO-KAN-14.md`, `informes/VEREDICTO-KAN-14.md` | `AGENTS.md` |

## Decisiones propuestas (no venían en la tarea)

| # | Decisión | Por qué hace falta | Estado |
|---|---|---|---|
| 1 | Asignar `backend/pytest.ini` (o `backend/pyproject.toml`) a **DEV** manteniendo compatibilidad si existe `backend/tests/pytest.ini` | `AGENTS.md` solo lista `backend/pyproject.toml` en DEV y no menciona `backend/pytest.ini`; `KAN-14` pide unificar `pytest.ini` en `backend/`. | Aprobada por humano (2026-12-03) |
| 2 | Rama base del refactor `fix/kan-14-pytest-aislamiento` desde `feat/hu-11-reporteria-backoffice` | `feat/hu-11-reporteria-backoffice` contiene los 11 módulos de test; `main` solo tiene el esqueleto inicial. | Aprobada por humano (2026-12-03) |
| 3 | La prueba de caracterización inicial fotografía `Comportamiento que no cambia` (en verde sobre el código actual) y registra en el informe la línea base de `Mejora medible` antes de invocar al DEV | En un refactor (PLAYBOOK-TESTER), las pruebas de caracterización deben pasar todas contra el código actual antes de que el DEV reordene. | Aprobada por humano (2026-12-03) |

## Fuera del contrato (decide el DEV)

- Cómo estructurar la limpieza de caché o reinicio de engine/sessionmaker entre pruebas (respetando la interfaz de `get_settings()` y `get_engine()`).
- Si se conserva `backend/tests/pytest.ini` o se centraliza únicamente en `backend/pytest.ini` / `backend/pyproject.toml`.

## Preguntas abiertas para el humano

Ninguna. Contrato `v1` aprobado para ejecutar flujo Refactor (primero TESTER caracterización, luego DEV).

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 2026-12-03 | Contrato de refactor `KAN-14` aprobado para flujo TESTER → DEV | Aprobación del usuario humano (`Continua con el resto`) | Usuario humano |
