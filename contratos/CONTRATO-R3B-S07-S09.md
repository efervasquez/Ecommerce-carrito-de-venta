# CONTRATO — R3B Cuotas de carga y acotación de memoria (S-07 · S-09)

**Tipo:** Feature (lote de fixes de seguridad — cuotas y acotación, con no-regresión)
**Versión:** v1
**Estado:** Aprobado (orquestador como autoridad, 20/12/2026 — aprobación humana total)
**Origen:** `SECURITY-REPORT.md` S-07 y S-09 (pase 2) — encargo del orquestador (ronda 3, lote B)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-07 (líneas 158-174) | `/ocr/recetas` y `/reclamos` sin cuota ni rate limit. Remediation: rate limit por usuario/IP en OCR, jobs/día, cola con rechazo 429/503 (el tope por archivo de reclamos ya se hizo en S-14). |
| `SECURITY-REPORT.md` S-09 (líneas 185-201) | Estructuras en memoria sin cota: `rate_limit.py` `_requests` y `carrito/service.py` `_actor_locks`. Remediation: LRU/TTL con tamaño máximo o purga periódica. |
| `backend/src/core/rate_limit.py` | `RateLimiter` (ventana fija en memoria), `_client_ip`, middlewares existentes. |
| `backend/src/modules/ocr/router.py:50-70` | `POST /api/v1/ocr/recetas` (autenticado `require_user_id`), `crear_job`. |
| `backend/src/modules/carrito/service.py:68-99` | `_actor_locks` (dict sin cota, indexado por `(loop_id, key)`). |

## Interfaz observable

- `POST /api/v1/ocr/recetas` (autenticado) — cuota por usuario.
- `RateLimiter` (clase de `src/core/rate_limit.py`) — cota máxima de claves.
- `_actor_locks` en `carrito/service.py` — acotación.

## Comportamiento

### 1. S-07 — Cuota de carga en `/ocr/recetas`

**Entrada**

```text
POST /api/v1/ocr/recetas   (autenticado, multipart con campo archivo)
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S07a — rate limit por usuario | mismo usuario supera el cupo de peticiones/min | `429` «Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos.» (mismo texto que el limitador existente) | S-07 remediation + Decisión 1 |
| S07b — tope diario | mismo usuario supera los **20 jobs/día** | `429` «Límite diario de recetas alcanzado. Intente nuevamente mañana.» | S-07 remediation («N jobs/día») + Decisión 2 |
| S07c — no-regresión | usuario bajo el cupo | `202` `JobCreadoResponse` (comportamiento actual conservado) | comportamiento actual |
| S07d — (nota) reclamos | — | el tope por archivo de evidencias **ya está** (S-14, PR #42); aquí no se toca | S-07 remediation + S-14 |

Parámetros (Decisión 1/2 del orquestador): **3 req/min por usuario con ráfaga (*burst*) de 5**; **20 jobs por día por usuario**. La mecánica exacta (token bucket vs ventana fija; día calendario vs 24 h rodantes) la decide el DEV; el TESTER aserta el `429` al superar el cupo.

### 2. S-09 — Acotación de estructuras en memoria

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S09a — `RateLimiter._requests` con cota | `RateLimiter` con `max_entries` (por defecto **10000**); insertar >10000 claves distintas | el número de claves retenidas **≤ 10000** (evicción LRU o purga de vencidas) | S-09 remediation + Decisión 3 |
| S09b — `_actor_locks` acotado | operaciones de carrito con muchos actores | la estructura **no crece sin cota** (evicción/purga); si no es observable desde test, queda `NO VERIFICADO` y el LEAD lo confirma por inspección del diff | S-09 remediation |

Para S09a, el TESTER necesita consultar el tamaño: el DEV expone un acceso (p. ej. `len(limiter)` o propiedad `.size`) solo para verificación. El límite se aplica sin romper el comportamiento de los limitadores existentes (auth/catálogo/carrito/checkout siguen igual).

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Ruta OCR | `POST /api/v1/ocr/recetas` |
| Status rate limit | `429` |
| Mensaje rate limit | «Demasiadas solicitudes. Por favor, intente nuevamente en unos minutos.» |
| Mensaje tope diario | «Límite diario de recetas alcanzado. Intente nuevamente mañana.» |
| Cota `_requests` | `10000` claves (por defecto) |
| Rate OCR | `3` req/min por usuario, ráfaga `5` |
| Tope diario OCR | `20` jobs/día por usuario |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| DEV | `backend/src/**` (rate_limit, ocr, carrito, main), `backend/.env.example` (solo si parametriza), `.github/workflows/ci.yml` (solo si env) | AGENTS.md |
| TESTER | `backend/tests/**` | AGENTS.md |
| LEAD | `contratos/**`, `SECURITY-REPORT.md` (en cierre) | AGENTS.md |

## Decisiones propuestas (orquestador como autoridad; puede vetar)

| # | Decisión | Por qué hace falta | Estado |
|---|---|---|---|
| 1 | **Rate OCR = 3 req/min por usuario con burst 5** | S-07 remediation («3-5/min») sin valor fijo | Aprobada (20/12/2026, orquestador) |
| 2 | **Tope diario OCR = 20 jobs/día por usuario** | S-07 remediation («N jobs/día») sin valor fijo | Aprobada (20/12/2026, orquestador) |
| 3 | **Cota `_requests` = 10000 claves (LRU/TTL)** | S-09 remediation («tamaño máximo») sin valor fijo | Aprobada (20/12/2026, orquestador) |
| 4 | Mensaje de tope diario: «Límite diario de recetas alcanzado. Intente nuevamente mañana.» | S-07 no fija mensaje | Aprobada (20/12/2026, orquestador) |

## Fuera del contrato (decide el DEV)

- Mecánica del rate limit (token bucket/ventana fija), granularidad del día, estrategia de evicción (LRU vs purga TTL), dónde vive el contador de jobs/día (memoria vs BD), cómo acotar `_actor_locks`.
- **Fuera de alcance:** S-03 (XFF), S-06 (IIS), S-13 (`localStorage`), S-11 (topes reserva), resto de S-04.

## Preguntas abiertas para el humano

Ninguna (orquestador como autoridad). Las Decisiones 1-4 quedan propuestas y el orquestador puede vetarlas al leer el arranque.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 20/12/2026 | Versión inicial | Encargo ronda 3 lote B (S-07/S-09) | Orquestador (autoridad) |
