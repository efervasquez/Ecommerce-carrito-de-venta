# CONTRATO — R4 S-03 + S-11 (IP real / XFF, techos anti-abuso y topes de reserva autenticada)

**Tipo:** Feature (fix de seguridad, con no-regresión)
**Versión:** v1
**Estado:** Aprobado (orquestador como autoridad, 22/12/2026 — parámetros vetables marcados)
**Origen:** `SECURITY-REPORT.md` S-03 y S-11 (ya DECIDIDOS, formalizados en `ADR-0019` §6, `ADR-0016`, `PRD` `RF-03.7`/`PA-13`) — encargo del orquestador (ronda 4)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-03 (líneas 95-113) | Confianza ciega en `X-Forwarded-For`; defensas adicionales (techo global guest + límite por cuenta). |
| `SECURITY-REPORT.md` S-11 (líneas 218-234) | Reservas 24 h sin tope por cuenta autenticada. |
| `adrs/0019-seguridad-perimetral-iis.md` §6 | IP real: confiar XFF solo desde proxy de confianza (loopback/ARR), último salto; si directo, ignorar header. |
| `adrs/0016-anti-abuso-carrito-guest.md` | Capas anti-abuso guest (capa 5 = techo por IP) + topes autenticado (10 SKUs / 30 unidades). |
| `PRD.md` `RF-03.7` / `PA-13` | Topes de reserva autenticada: 10 SKUs / 30 unidades / 3 u/SKU / 1 reserva activa / sin inicio de pago. |
| `backend/src/core/rate_limit.py` `_client_ip` | Toma el primer valor de XFF sin comprobar proxy de confianza. |
| `backend/src/modules/carrito/{router,service}.py` | `ip_address` del actor guest; `_ensure_guest_checkout_limit` (por IP); límites actuales solo guest. |
| `backend/src/modules/auth/service.py` `login` | Sin límite de intentos por cuenta (solo por IP). |

## Interfaz observable

- Resolución de IP real (`_client_ip` y `ip_address` del actor de carrito).
- `POST /api/v1/auth/login` (límite por cuenta).
- `POST /api/v1/carrito/items` y `POST /api/v1/checkout` (techos guest + topes autenticado).

## Comportamiento

### 1. S-03 — IP real con confianza condicionada en `X-Forwarded-For`

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S03-1 — proxy de confianza | peer directo en loopback (127.0.0.0/8 o `::1`) + `X-Forwarded-For: 1.2.3.4, 5.6.7.8` | IP real = **último salto** `5.6.7.8` | ADR-0019 §6 |
| S03-2 — llegada directa | peer directo **no** en loopback + `X-Forwarded-For: 1.2.3.4` | IP real = **IP del socket** (se ignora el header) | ADR-0019 §6 |
| S03-3 — sin header | sin `X-Forwarded-For` | IP del socket (comportamiento actual conservado) | código actual |

Aplica a `_client_ip` (rate_limit.py) y al `ip_address` del actor de carrito (mismo helper). El criterio de "proxy de confianza" es loopback/ARR (igual que ADR-0019 §6).

### 2. S-03 — Techo global de reservas guest concurrentes

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S03-4 — bajo el techo | total de reservas guest activas < cota | checkout guest procede | ADR-0016 capa 5 + S-03 |
| S03-5 — sobre el techo | total de reservas guest activas ≥ cota | checkout guest **rechazado** (`409` «Límite global de reservas guest alcanzado.») | S-03 + Decisión 1 |

Cota por defecto: **200** reservas guest concurrentes totales (Decisión 1). Complementa el techo por IP ya existente (1 checkout guest por IP).

### 3. S-03 — Límite de intentos de login por cuenta

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S03-6 — bajo el límite | cuenta con < cota de intentos fallidos en la ventana | login fallido → `401` (mensaje actual) | comportamiento actual |
| S03-7 — sobre el límite | cuenta con ≥ cota de intentos fallidos en la ventana | login rechazado `429` «Demasiados intentos de inicio de sesión. Intente nuevamente en unos minutos.» | S-03 + Decisión 2 |

Cota por defecto: **5 intentos fallidos / 15 minutos por cuenta** (Decisión 2). Clave = email normalizado (o `usuario_id`). El contador puede vivir en memoria (acotado, patrón S-09).

### 4. S-11 — Topes de reserva para carrito autenticado

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S11-1 — 3 u/SKU | carrito autenticado, más de 3 del mismo producto | `409` «Límite máximo de 3 unidades por producto» (conservado) | ADR-0016 / RF-03.6 |
| S11-2 — 10 SKUs distintos | carrito autenticado, 11.º SKU distinto | `409` «Límite máximo de 10 productos distintos» | RF-03.7 |
| S11-3 — 30 unidades totales | carrito autenticado, supera 30 unidades en total | `409` «Límite máximo de 30 unidades por carrito.» | RF-03.7 |
| S11-4 — una reserva activa por cuenta | mismo usuario autenticado | un único carrito/reserva (clave `user:{id}`); sin reservas múltiples | PA-13 |
| S11-5 — sin exigir inicio de pago | autenticado agrega al carrito | reserva nace al agregar (sin checkout previo), TTL 24 h (conservado) | RF-03.5 |

**Precedencia de los topes (decisión del LEAD, 22/12/2026):** al agregar al carrito autenticado, los chequeos se evalúan en este orden — ① 3 u/SKU (`_validate_quantity`), ② **30 unidades totales**, ③ 10 SKUs distintos. Así, un carrito en 30 u (10×3) que intenta agregar un 11.º SKU (1 u) devuelve `409` «Límite máximo de 30 unidades por carrito.» (no el de 10 productos), porque el tope de unidades totales es el techo más estricto de stock retenido.

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Proxy de confianza | loopback (`127.0.0.0/8`, `::1`) / ARR |
| Último salto | valor más a la derecha de `X-Forwarded-For` |
| Mensaje techo global guest | «Límite global de reservas guest alcanzado.» |
| Mensaje login por cuenta | «Demasiados intentos de inicio de sesión. Intente nuevamente en unos minutos.» |
| Mensajes S-11 | «Límite máximo de 3 unidades por producto» (conservado) · «Límite máximo de 10 productos distintos» · «Límite máximo de 30 unidades por carrito.» |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| DEV | `backend/src/**` (rate_limit, carrito, auth, config), `backend/.env.example` (solo si parametriza) | AGENTS.md |
| TESTER | `backend/tests/**` | AGENTS.md |
| LEAD | `contratos/**`, `SECURITY-REPORT.md` (en cierre) | AGENTS.md |

## Decisiones propuestas (orquestador como autoridad; puede vetar)

| # | Decisión | Estado |
|---|---|---|
| 1 | **Techo global guest = 200 reservas concurrentes totales** (status `409`) | Aprobada (22/12/2026, orquestador) |
| 2 | **Login por cuenta = 5 intentos fallidos / 15 minutos** (status `429`) | Aprobada (22/12/2026, orquestador) |
| 3 | **Mensajes/status nuevos** (techo global `409`, login `429`, 30 unidades `409`) | Aprobada (22/12/2026, orquestador) |

## Fuera del contrato (decide el DEV)

- Cómo se resuelve el peer de confianza (config `trusted_proxy_ips` vs lista fija loopback/ARR); dónde vive el contador de login por cuenta (memoria acotada vs BD) y el techo global guest (consulta agregada vs contador); si los topes S-11 se parametrizan en `config.py`.
- **Fuera de alcance:** la parte de infraestructura IIS (DynamicIpRestrictions + URL Rewrite) = S-06/infra, la escalará el orquestador al humano.

## Preguntas abiertas para el humano

Ninguna bloqueante (orquestador como autoridad). Las Decisiones 1-3 quedan propuestas y el orquestador puede vetarlas al leer el arranque.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 22/12/2026 | Versión inicial | Encargo ronda 4 (S-03 + S-11) | Orquestador (autoridad) |
