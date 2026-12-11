# Informe DEV — Refactor `KAN-14`

- **Worktree:** `C:\Temp2\wt-kan-14`
- **Rama:** `fix/kan-14-pytest-aislamiento`
- **Contrato:** `contratos/CONTRATO-KAN-14.md` (`v1`, aprobado 2026-12-03)
- **Tipo de tarea:** Refactor

## 1. Cambios realizados

1. **`backend/pytest.ini` (nuevo)**
   - Unifica la configuración de `pytest` en la raíz `backend/` con la misma configuración de `backend/tests/pytest.ini` (`asyncio_mode = auto`, `asyncio_default_test_loop_scope = session`, `testpaths = tests`, patrones `python_files`/`python_classes`/`python_functions` y `filterwarnings`), manteniendo intacto `backend/tests/pytest.ini` para compatibilidad con ejecuciones `-c tests\pytest.ini` y respetando la propiedad de rutas.

2. **`backend/src/config.py`**
   - Se reemplazó el decorador directo `@lru_cache` sobre `get_settings()` por `_get_cached_settings(cwd, env_snapshot)` con `@lru_cache(maxsize=32)` y la función auxiliar `_build_env_snapshot()` (excluyendo `PYTEST_CURRENT_TEST` para reutilizar caché entre pruebas con idéntico entorno).
   - `get_settings()` mantiene su firma observable sin argumentos, devuelve la misma instancia cacheada en llamadas consecutivas sin cambio de entorno (`first is second`), refleja inmediatamente mutaciones temporales en `os.environ` (por ejemplo vía `monkeypatch`) sin contaminar llamadas posteriores cuando el entorno se revierte, y conserva `get_settings.cache_clear` y `get_settings.cache_info`.

3. **`backend/src/core/database.py`**
   - Se añadió seguimiento de la configuración de conexión (`_engine_config`: `database_url`, `mysql_pool_size`, `mysql_max_overflow`, `echo`) y del event loop activo (`_engine_loop`) en `get_engine()`.
   - Si cambia la configuración de BD (por ejemplo al revertirse un override de `MYSQL_HOST`) o el event loop anterior se cerró/cambió respecto al loop en ejecución, `get_engine()` crea un nuevo `AsyncEngine` para el entorno y loop vigentes.
   - `get_sessionmaker()` compara la instancia de engine vinculada (`_sessionmaker_engine is not engine`) y re-vincula el `async_sessionmaker` cuando `get_engine()` devuelve un engine nuevo.

## 2. Variables de entorno y migraciones

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones nuevas:** Ninguna. Se ejecutó `.\.venv\Scripts\alembic.exe upgrade head` en la BD local antes de correr la suite (`0005 -> 0006 -> 0007`).
- **Impacto en pruebas existentes:** Ninguno adverso; el comportamiento observable de `Settings`, `get_settings()`, `get_engine()`, `get_sessionmaker()` y los endpoints se mantiene intacto.

## 3. Evidencia exacta antes / después

### 3.1 Descubrimiento de `pytest` desde `backend/` (sin `-c`)

**Antes** (`Set-Location C:\Temp2\wt-kan-14\backend; .\.venv\Scripts\python.exe -m pytest --collect-only --color=no`):
```text
rootdir: C:\Temp2\wt-kan-14\backend
plugins: anyio-4.15.1, asyncio-1.4.0
asyncio: mode=Mode.STRICT, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=function
collected 253 items
```

**Después** (`Set-Location C:\Temp2\wt-kan-14\backend; .\.venv\Scripts\python.exe -m pytest --collect-only --color=no | Select-Object -First 15`):
```text
rootdir: C:\Temp2\wt-kan-14\backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.15.1, asyncio-1.4.0
asyncio: mode=Mode.AUTO, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=session
collected 253 items
```

### 3.2 Aislamiento de `get_settings()` tras `tests/test_config.py`

**Antes** (`.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests/test_config.py tests/test_hu01_auth.py -x -q --tb=short --color=no`):
- Exit code: `1`
- Resultado: `1 failed, 3 passed in 25.04s`
- Error en `tests\test_hu01_auth.py::TestRegistro::test_camino_feliz_email_nuevo_retorna_200_mensaje_generico`:
  `sqlalchemy.exc.OperationalError: (pymysql.err.OperationalError) (2003, "Can't connect to MySQL server on '192.168.1.100'")`

**Después** (`.\.venv\Scripts\python.exe -m pytest tests/test_config.py tests/test_hu01_auth.py tests/test_kan14_settings_caracterizacion.py -q --color=no`):
- Exit code: `0`
- Resultado: `32 passed, 3 skipped in 14.61s`

**Compatibilidad hacia atrás con `-c tests\pytest.ini`** (`.\.venv\Scripts\python.exe -m pytest -c tests\pytest.ini tests/test_config.py tests/test_logging.py -q --color=no`):
- Exit code: `0`
- Resultado: `8 passed in 2.53s`

### 3.3 Corrida global en un solo comando sin `-c`

**Comando:**
```powershell
Set-Location C:\Temp2\wt-kan-14\backend
.\.venv\Scripts\python.exe -m pytest -q --color=no
```

**Resultado:**
- Exit code: `0`
- Salida resumen: `237 passed, 16 skipped in 1006.20s (0:16:46)`
- Nota operativa observada al cierre del intérprete: persiste en stderr el aviso no bloqueante de `aiomysql` (`Exception ignored while calling deallocator <function Connection.__del__ ...>: RuntimeError: Event loop is closed`), presente también antes del refactor en ejecuciones previas (`tests/test_logging.py`), sin afectar el exit code ni ningún caso de prueba.

## 4. Cómo comprobar a mano

```powershell
cd C:\Temp2\wt-kan-14\backend
.\.venv\Scripts\python.exe -m pytest tests/test_config.py tests/test_hu01_auth.py -q --color=no
.\.venv\Scripts\python.exe -m pytest -q --color=no
```

## 5. Rutas tocadas

- `backend/pytest.ini` (creado)
- `backend/src/config.py` (modificado)
- `backend/src/core/database.py` (modificado)
- `informes/DEV-KAN-14.md` (creado)
