# CONTRATO — S-02 Cookie guest firmada (IDOR en carrito guest)

**Tipo:** Feature (fix de seguridad — comportamiento nuevo sobre la cookie guest, con no-regresión del carrito)
**Versión:** v1
**Estado:** Aprobado (19/12/2026, humano vía orquestador)
**Origen:** `SECURITY-REPORT.md` S-02 (pase 2, 11/12/2026) — encargo del orquestador (ronda 2)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-02 (líneas 75-94) | Finding: IDOR en carrito guest por cookie `guest_session_id` sin firmar. Remediation + verificación sugerida. |
| `adrs/0004-contratos-api.md` §Sesión Guest (líneas 27-28) | Exige cookie `HttpOnly; SameSite=Lax; Secure` **firmada por el servidor**. |
| `backend/src/modules/carrito/router.py:29-75` | Código actual de `get_cart_actor` (interfaz observable): hoy toma `guest_session_id` sin firma. |
| `backend/src/modules/carrito/service.py` (`CartActor`, `CartService`) | Modelo de actor: guest usa `session_id` como `Sesion.id`; autenticado usa `user:{user_id}`. |
| `AGENTS.md` (mapa de rutas) | Propiedad de rutas TESTER/DEV. |

## Interfaz observable

API HTTP REST `/api/v1/carrito*` (GET `/carrito`, POST `/carrito/items`, PATCH `/carrito/items/{producto_id}`, DELETE `/carrito/items/{producto_id}`, POST `/checkout`) + cookie **`guest_session_id`**.

## Comportamiento

### 1. Sesión guest identificada por cookie firmada

**Entrada**

```text
GET/POST/PATCH/DELETE /api/v1/carrito*   (sin JWT, modo guest)
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| C1 — Guest sin cookie (conservado) | Sin cookie `guest_session_id` | `200` + `Set-Cookie: guest_session_id=<valor firmado>` (flags `HttpOnly; SameSite=Lax; Secure` en producción). El carrito persiste entre peticiones con esa cookie. | `router.py:58-69` (conservado) + ADR-0004 |
| C2 — Guest con cookie firmada válida | `guest_session_id=<firmada válida>` | `200` con el carrito de esa sesión guest (persistente). | ADR-0004 + S-02 remediation |

### 2. Rechazo de valores no firmados o con prefijo `user:` (lo nuevo)

**Entrada**

```text
Cookie: guest_session_id=<valor malicioso o manipulado>
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| C3 — Prefijo `user:` | `guest_session_id=user:<id>` (cualquier `<id>`) | `200` con **carrito guest vacío propio** + `Set-Cookie` de una cookie guest nueva. El carrito del usuario autenticado `<id>` **no se lee ni se modifica**. | S-02 remediation («rechazar valores con prefijo `user:`») + verificación («cookie `user:<id>` devuelve carrito vacío propio») |
| C4 — Cookie manipulada / firma inválida | cualquier valor que no pase la validación de firma/formato | `200` con **carrito guest vacío propio** + `Set-Cookie` de una cookie guest nueva. | S-02 verificación («cookie manipulada se regenera») |
| C5 — Escritura con cookie ajena (no-regresión) | `PATCH`/`DELETE` con `guest_session_id=user:<id>` | No altera el carrito del usuario autenticado `<id>` (opera sobre el guest vacío propio). | S-02 verificación («PATCH con cookie ajena no afecta al titular») |

### 3. No-regresión: carrito autenticado

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| C6 — Autenticado | JWT válido (sin depender de cookie guest) | Opera su carrito con clave `user:{user_id}`, sin cambios de comportamiento. | ADR-0004 + `router.py:50-56` |

### 4. Límites anti-abuso guest — se conservan

Los límites guest vigentes (3 u/SKU, 10 productos distintos, rate limit 1 req/s con burst 5, techo por IP) **no cambian**. | ADR-0016 / `RF-03.6`

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Nombre de cookie | `guest_session_id` |
| Prefijo prohibido en el valor de la cookie guest | `user:` |
| Espacio de claves de sesión guest | `guest:<uuid>` (uuid4) |
| Flags de cookie | `HttpOnly`, `SameSite=Lax`, `Secure` (solo producción) |
| Estado HTTP ante cookie inválida | `200` (silencioso — se ignora y regenera; **no** 400/403) |
| Mensaje de error nuevo | ninguno |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| TESTER | `backend/tests/**` (nuevo archivo de abuso S-02) | AGENTS.md |
| DEV | `backend/src/**` (carrito + config), `backend/.env.example`, `backend/pyproject.toml` (solo si añade dependencia), `.github/workflows/ci.yml` (solo si añade env al CI) | AGENTS.md |
| LEAD / humano | `contratos/**`, `SECURITY-REPORT.md` | AGENTS.md |

## Avisos de contexto

- **Deuda en la zona del cambio:** el mismo `get_cart_actor` concentra **S-03** (uso directo de `X-Forwarded-For`, `router.py:44-49`) y el carrito está ligado a **S-09** (memoria sin cota). Ambos están **fuera de este contrato** (rondas propias). El DEV **no** debe tocar la lógica de `ip_address`/XFF ni el limitador.
- **Fuera de alcance:** la fusión de carrito guest→autenticado al iniciar sesión (*cart merge*) no es parte de este fix (nota en `docs/aq/EVALUACION-ARCH-REDISENO-UX.md:161`).

## Decisiones propuestas (no venían en la tarea)

| # | Decisión | Por qué hace falta | Estado |
|---|---|---|---|
| 1 | **Secreto dedicado `GUEST_CART_SECRET`**: variable de entorno **requerida, ≥32 bytes, sin default, fail-closed** (consistente con S-01/A7). Se documenta en `.env.example` (ejemplo ≥32B) y en CI. | S-02 remediation exige «secreto dedicado» para firmar la cookie; el proyecto ya adoptó fail-closed para secretos (A7). | **Aprobada (Opción recomendada, 19/12/2026)** |

## Fuera del contrato (decide el DEV)

- Mecanismo de firma (HMAC manual vs `itsdangerous`), formato interno del valor firmado, módulo/archivo donde viva el firmador.
- Estructura interna, nombres de funciones/módulos, consultas a BD (respetando ADR-0004 y el espacio `guest:<uuid>`).
- Si se añade `itsdangerous` como dependencia, debe respetar la política de dependencias de `AGENTS.md` §5.

## Preguntas abiertas para el humano

Resueltas en el gate (19/12/2026): la pregunta 1 quedó aprobada en su **Opción recomendada** (`GUEST_CART_SECRET` fail-closed en **todos** los entornos). Sin preguntas pendientes.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 19/12/2026 | Versión inicial + aprobación del gate (Pregunta 1 = Opción recomendada: `GUEST_CART_SECRET` fail-closed en todos los entornos) | Encargo ronda 2 (S-02) | Humano (orquestador) |
