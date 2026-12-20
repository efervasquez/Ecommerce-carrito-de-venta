# Informe DEV — Ronda 3 lote B: S-07 (cuota OCR) · S-09 (acotación de memoria)

- **Rol:** DEV · **Ronda:** 3 · **Lote:** B
- **Spec:** `contratos/CONTRATO-R3B-S07-S09.md` v1 (orquestador como autoridad)
- **Rama:** `security/fix-r3b` — commits `2e4ac61` (S-09), `cb54cf2` (S-07), más este informe
- **Rutas tocadas (solo DEV):**
  - `backend/src/core/rate_limit.py` (S-09 + token bucket)
  - `backend/src/modules/carrito/service.py` (S-09 `_actor_locks`)
  - `backend/src/modules/ocr/{constants,router,service}.py` (S-07)
- **Rutas NO tocadas:** `backend/tests/**` (TESTER), S-03 (XFF), S-06, S-13, S-11, reclamos, `.gitignore`.

---

## 1. S-07 — Cuota de carga en `POST /api/v1/ocr/recetas`

### 1.1 Rate limit por usuario: 3 req/min con ráfaga de 5

- **Mecánica (decisión DEV):** token bucket (`TokenBucketLimiter` en `rate_limit.py`),
  capacidad **5** y relleno **3 tokens/minuto**. Clave = `user:{usuario_id}`.
- Se aplica al inicio de `subir_receta` (antes de parsear el body), tras resolver
  `usuario_id`. Al agotar tokens → **`429`** con el mensaje exacto del contrato
  («Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos.», reutilizado de
  `RATE_LIMIT_DETAIL`).
- No hay `503` (el contrato fija un único caso: `429`).

### 1.2 Tope diario: 20 jobs/día por usuario

- **Contador en BD (decisión DEV):** `SELECT COUNT(*)` sobre la tabla `recetas` con
  `usuario_id` y `creado_en >= inicio_del_día_UTC` (día calendario, medianoche UTC). Vive en
  `OCRService.crear_job`, **antes** de insertar el job.
- Al llegar a `OCR_MAX_JOBS_POR_DIA = 20` → **`429`** «Límite diario de recetas alcanzado.
  Intente nuevamente mañana.».

> **Convergencia con el TESTER (nota del LEAD):** el TESTER asumió contador **en BD** (siembra
> 20 filas de recetas). Mi implementación usa **BD**, así que **S07b es verificable** (no
> `NO VERIFICADO`).

## 2. S-09 — Acotación de estructuras en memoria

### 2.1 `RateLimiter._requests`

- Nuevo parámetro `max_entries` (por defecto **10000**).
- Evicción: al insertar una clave nueva con el diccionario lleno, primero **purga las vencidas**
  (ventana expirada) y, si sigue lleno, **desaloja la menos usada recientemente (LRU)**.
- Comportamiento de ventana fija **conservado** (auth/catálogo/carrito/checkout sin cambios).

### 2.2 `TokenBucketLimiter` (nuevo, para S-07)

- Mismo esquema acotado (`max_entries=10000`), evicción LRU.

### 2.3 `_actor_locks` en `carrito/service.py`

- Ahora guarda `(asyncio.Lock, last_used)`; acotado a `_ACTOR_LOCK_MAX_ENTRIES = 10000` con
  **purga por TTL** (`_ACTOR_LOCK_TTL_SECONDS = 3600`) y **evicción LRU** como respaldo.
- La vía caliente (`_get_actor_lock` con clave existente) sigue siendo O(1).

### 2.4 Acceso de tamaño para verificación

- **`len(limiter)`** funciona (`__len__`) **y** existe la propiedad **`.size`** como alias.
  La cota es `max_entries = 10000` (por defecto).

> **Convergencia con el TESTER:** el TESTER usó `len(limiter)`; está soportado directamente
> (además de `.size`).

## 3. Evidencia de verificación (checks manuales, sin pytest)

| Check | Resultado |
|---|---|
| `RateLimiter` inserta 150 claves con `max_entries=100` → retiene ≤ 100 | ✅ (`len=100`) |
| `RateLimiter` ventana fija 3/60 conservada (`[T,T,T,F,F]`) | ✅ |
| token bucket: 5 permitidos, 6.º rechazado | ✅ `[T,T,T,T,T,F]` |
| `TokenBucketLimiter` con `max_entries=50`, 80 claves → ≤ 50 | ✅ (`len=50`) |
| `ocr_rate_limiter` = 3 req/min + capacidad 5 | ✅ |
| app factory `import src.main` → 15 rutas (cableado OCR + rate_limit + carrito OK) | ✅ |

La vía HTTP del `429` (rate limit y tope diario) queda cubierta por el TESTER con pytest; mi
parte de lógica está verificada a nivel de unidad e import.

## 4. Cómo se prueba a mano

```powershell
cd backend
.venv\Scripts\python.exe -c "from src.core.rate_limit import RateLimiter, TokenBucketLimiter; r=RateLimiter(5,60); [r.allow('k%d'%i) for i in range(150)]; print(len(r))"  # -> <= 100
.venv\Scripts\python.exe -c "from src.core.rate_limit import TokenBucketLimiter; t=TokenBucketLimiter(3,5); print([t.allow('u') for _ in range(6)])"  # -> [T,T,T,T,T,F]
```

## 5. Variables de entorno, migraciones y dependencias

- Sin variables nuevas (cuotas con constantes fijas `3/5/20`). **Sin migraciones. Sin dependencias.**

## 6. Notas

- El tope diario es una cuota blanda (sin lock de fila): dos peticiones concurrentes justo en el
  borde podrían superar 20 por 1 en un caso extremo; no es invariante de integridad.
- `_actor_locks` evita desalojar locks en uso (TTL de 1 h sobre la última adquisición).
