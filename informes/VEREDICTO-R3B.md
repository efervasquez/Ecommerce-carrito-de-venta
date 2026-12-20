# Veredicto — Ronda 3 Lote B (S-07 · S-09)

- **Rol:** LEAD · **Fecha:** 20/12/2026
- **Tipo de tarea:** feature (lote de cuotas y acotación de memoria) — spec `contratos/CONTRATO-R3B-S07-S09.md` **v1** (aprobada por el orquestador, 20/12/2026), Decisiones 1-4 **aprobadas**.
- **Rama:** `security/fix-r3b` (desde `origin/main`).
- **Entregas:** ENTREGA DEV (`informes/DEV-R3B.md`, `cb54cf2`/`2e4ac61`/`fc2a156`) + ENTREGA TESTER (`informes/TESTER-R3B.md`, `f733df3`/`e9e94cf`).

## Resultado

**APROBADO en verde.** Suite completa independiente (corrida por el LEAD): `549 passed, 17 skipped` · cobertura **98.75%** (umbral `--cov-fail-under=85` alcanzado). La baja de 99.34%→98.75% es esperada: `rate_limit.py` creció a 131 stmts (TokenBucketLimiter + evicción) y queda en 92%.

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| S07a — rate limit 3/min burst 5 → 429 (mensaje conservado) | `test_s07a_mismo_usuario_supera_cupo_retorna_429` | 🟢 |
| S07b — tope diario 20 jobs → 429 (mensaje exacto) | `test_s07b_usuario_con_20_jobs_hoy_retorna_429_diario` | 🟢 |
| S07c — no-regresión 202 | `test_s07c_usuario_bajo_cupo_retorna_202` | 🟢 |
| S09a — cota `_requests` = 10000 | `test_s09a_rate_limiter_con_cota_max_10000_claves` | 🟢 |
| S09b — `_actor_locks` acotado | confirmado por **diff** (LEAD) | 🟢 (verificado) |
| Gate cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **98.75%** | 🟢 |

## S09b — `NO VERIFICADO` (test) resuelto por inspección del diff

El TESTER marcó S09b `NO VERIFICADO` (no observable desde test). El LEAD lo confirmó por inspección del diff (`2e4ac61`, `carrito/service.py`): `_actor_locks` quedó acotado — `_ACTOR_LOCK_MAX_ENTRIES = 10000`, `_ACTOR_LOCK_TTL_SECONDS = 3600`, y `_purge_actor_locks` hace purga por TTL + evicción LRU. **Verificado**: la estructura ya no crece sin cota.

## Propiedad de rutas — sin hallazgos

`git log origin/main..HEAD --name-only` agrupado por prefijo:

- `[LEAD]` → `contratos/CONTRATO-R3B-*.md` ✅
- `[DEV]` → `backend/src/modules/ocr/{constants,router,service}.py`, `backend/src/core/rate_limit.py`, `backend/src/modules/carrito/service.py`, `informes/DEV-R3B.md` ✅
- `[TESTER]` → `backend/tests/test_s10_abuso_s07_ocr_cuota.py`, `backend/tests/test_s10_abuso_s09_memoria.py`, `informes/TESTER-R3B.md` ✅

Ningún archivo fuera de ruta.

## Arbitrajes

- **Ningún rojo.** Sin desacuerdos ni vueltas.

## Trampas / vacíos

- **Sin trampas.** S07a/S07b/S09a asertan status/mensajes/cota exactos; S07b se verifica con siembra real de 20 filas en BD (contador diario en BD, decisión del DEV alineada).

## Decisiones de interfaz (sin C1)

- Contador diario **en BD** (tabla `recetas`, día calendario UTC) y acceso de tamaño **`len(limiter)`** (+ `.size`) coincidieron con lo escrito por el TESTER; no hizo falta ajuste C1.

## Desenlace

Ronda 3 Lote B **APROBADA**. Listo para PR `security/fix-r3b → main` con esta matriz en la descripción. No se mergea ni se hace push a `main` (competencia humana).
