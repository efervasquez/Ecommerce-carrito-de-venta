# Informe TESTER — R3B (S-07 · S-09)

- **Rol:** TESTER · **Ronda:** 3, lote B
- **Spec:** `contratos/CONTRATO-R3B-S07-S09.md` v1 (aprobada por el orquestador, 20/12/2026)
- **Rama:** `security/fix-r3b` · **Fix del DEV:** `cb54cf2` (S-07), `2e4ac61` (S-09), informe `fc2a156`.

## Resultado final

- **Suite completa backend:** `549 passed, 17 skipped`.
- **Gate de cobertura (idéntico a `ci.yml:80`):** `98.75%` agregado (umbral `--cov-fail-under=85` **alcanzado**).

| Módulo | Cobertura |
|---|---|
| `src/core/rate_limit.py` | 92% (131 stmts — creció por TokenBucketLimiter + evicción) |
| `src/core/rbac.py` | 100% |
| `src/modules/auth/*` | 94-100% |
| `src/modules/pagos/*` | 95-100% |
| `src/modules/usuarios/*` | 100% |
| **TOTAL** | **98.75%** |

## Tabla caso → prueba

| Caso | Prueba | Resultado |
|---|---|---|
| S07a rate limit (3/min, burst 5) → 429 | `test_s07a_mismo_usuario_supera_cupo_retorna_429` | ✅ |
| S07b tope diario (20 jobs/día) → 429 | `test_s07b_usuario_con_20_jobs_hoy_retorna_429_diario` | ✅ |
| S07c no-regresión → 202 | `test_s07c_usuario_bajo_cupo_retorna_202` | ✅ |
| S09a cota `_requests` = 10000 | `test_s09a_rate_limiter_con_cota_max_10000_claves` | ✅ |
| S09b `_actor_locks` | — | `NO VERIFICADO` (lo confirma el LEAD por diff) |

## Nombres no negociables verificados textualmente

- `429` «Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos.» (S07a)
- `429` «Límite diario de recetas alcanzado. Intente nuevamente mañana.» (S07b)
- `202` (S07c)
- Cota `10000` claves (S09a)

## Decisiones de interfaz del DEV (alineadas, sin C1)

- Contador diario **en BD** (tabla `recetas`, día calendario UTC) → S07b verificado con siembra de 20 filas.
- Acceso de tamaño **`len(limiter)`** (+ `.size`) → S09a usa `len()` tal cual.

No fue necesario ningún ajuste C1: las dos decisiones del DEV coincidieron con lo escrito.

## Cómo se corren

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q --color=no ^
  --cov=src.core.rbac --cov=src.core.rate_limit ^
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos ^
  --cov-report=term-missing --cov-fail-under=85
```

Regla de 1 solo pytest respetada (verifiqué procesos antes de cada corrida).

## No verificables

- **S09b** (`_actor_locks` acotado en `carrito/service.py`): no observable desde test; el LEAD lo confirma por inspección del diff en el veredicto.
