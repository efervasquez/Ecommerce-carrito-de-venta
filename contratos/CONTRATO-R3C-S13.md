# CONTRATO — R3C Token en cookie HttpOnly + CSRF (S-13)

**Tipo:** Feature (fix de seguridad) — **⚠️ CAMBIO QUE ROMPE** el flujo de auth del frontend
**Versión:** v2
**Estado:** Aprobado (orquestador como autoridad, 20/12/2026; **v2** con decisión humana de precedencia Bearer-first, 21/12/2026)
**Origen:** `SECURITY-REPORT.md` S-13 (pase 2, LOW) — encargo del orquestador (ronda 3, lote C)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-13 (líneas 278-288) | JWT en `localStorage` → exfiltrable por XSS. Remediation: cookie HttpOnly. |
| `backend/src/modules/auth/router.py` | `login`, `cambiar-contrasena` (devuelven `LoginResponse`), `me`, `registro`, `activar`. |
| `frontend/src/store/useAuthStore.ts` | Guarda `access_token` en `localStorage` (líneas 20/24/28). |
| `frontend/src/services/{auth,cart,ocr,pagos,despacho,usuarios}.ts`, `modules/reclamos/api.ts` | Leen `localStorage` y mandan `Authorization: Bearer`. |
| `ADRs 0004, 0017` | Contrato de auth JWT/RBAC; `LoginResponse` con `access_token`. |

## Interfaz observable

- `POST /api/v1/auth/login`, `POST /api/v1/auth/cambiar-contrasena` → `Set-Cookie` + cuerpo.
- `GET /api/v1/auth/me` (cookie **o** Bearer).
- `POST /api/v1/auth/logout` (nuevo).
- Cualquier endpoint autenticado (carrito, pagos, reclamos, backoffice…) acepta token por **cookie o por `Authorization` Bearer**.

## Comportamiento

### 1. Sesión por cookie HttpOnly (S-13)

**Precedencia de autenticación — BEARER-FIRST (decisión humana 21/12/2026):** si el request lleva header `Authorization: Bearer`, se autentica **por Bearer** (sin CSRF). Solo si **no** hay Bearer **y** sí hay cookie `access_token`, se autentica **por cookie** (con CSRF en `POST/PATCH/DELETE`). Todo endpoint autenticado resuelve el principal a partir de Bearer **o** cookie (nunca trata cookie-only como guest).

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| C1 — login setea cookie | `POST /auth/login` credenciales válidas | `200` con `Set-Cookie: access_token=<jwt>` (`HttpOnly; SameSite=Strict; Secure` en producción; `Max-Age=3600`) **y** `Set-Cookie: csrf_token=<token>` (no-HttpOnly). El cuerpo sigue devolviendo `LoginResponse` (`access_token`, `token_type`, `expires_in`, `usuario`) — **sin cambios de API**. | S-13 remediation + Decisión 1 |
| C2 — cambiar-contrasena rota | `POST /auth/cambiar-contrasena` (autenticado) | `200` con nuevas cookies `access_token` + `csrf_token` (nuevo JWT, `tv+1`) y cuerpo `LoginResponse` | S-13 + ADR-0017 (DA-02 A) |
| C3 — `/auth/me` por cookie | `GET /auth/me` con cookie `access_token` válida (sin header) | `200` `MeResponse` | S-13 («acepta token desde cookie») |
| C4 — Bearer sigue aceptado (retrocompat) | `GET /auth/me` con `Authorization: Bearer` válido | `200` (no regresión) | S-13 («además de Authorization header para no romper clientes») |
| C5 — logout | `POST /auth/logout` (nuevo, no exige auth) | `200` `{message}` + `Set-Cookie` que **expira** `access_token` y `csrf_token` (`Max-Age=0`) | Decisión 2 |

### 2. CSRF (doble envío — *double submit*)

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| C6 — petición de cambio con CSRF válido | `POST/PATCH/DELETE` autenticado **por cookie** con header `X-CSRF-Token` == valor de la cookie `csrf_token` | procesa normalmente | Decisión 3 |
| C7 — petición de cambio sin/mal CSRF | `POST/PATCH/DELETE` autenticado **por cookie** sin `X-CSRF-Token` o con valor distinto | `403` «CSRF token inválido o ausente.» | Decisión 3 |
| C8 — GET/HEAD/OPTIONS exentos | `GET` autenticado por cookie | procesa sin exigir CSRF | Decisión 3 |
| C9 — Bearer exento de CSRF | `POST` autenticado **por `Authorization` header** | procesa sin exigir CSRF (CSRF solo aplica a cookie) | Decisión 3 |

### 3. Frontend — deja `localStorage`

| Caso | Comportamiento | Origen |
|---|---|---|
| C10 — `useAuthStore` sin `localStorage` | no lee ni escribe `access_token` en `localStorage`; la sesión vive en la cookie; `hydrateSession` llama `GET /auth/me` con `credentials: 'include'` | S-13 |
| C11 — servicios envían credenciales | todos los `fetch` usan `credentials: 'include'`; los POST/PATCH/DELETE adjuntan `X-CSRF-Token` leído de la cookie `csrf_token` | Decisión 3 |

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Cookie de sesión | `access_token` · `HttpOnly; SameSite=Strict; Secure` (prod) · `Max-Age=3600` |
| Cookie CSRF | `csrf_token` · **no**-HttpOnly · `SameSite=Strict; Secure` (prod) · `Max-Age=3600` |
| Header CSRF | `X-CSRF-Token` |
| Endpoint logout | `POST /api/v1/auth/logout` (sin auth, expira ambas cookies) |
| Status rechazo CSRF | `403` «CSRF token inválido o ausente.» |
| Métodos que exigen CSRF | `POST`, `PATCH`, `DELETE` (solo auth por cookie) |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| DEV | `backend/src/**` (auth, rbac/resolve_principal, CSRF), `frontend/src/**` (salvo tests) | AGENTS.md |
| TESTER | `backend/tests/**`, `frontend/src/**/*.test.tsx`, `frontend/src/**/*.spec.ts` | AGENTS.md |
| LEAD | `contratos/**`, `SECURITY-REPORT.md` (en cierre) | AGENTS.md |

## Decisiones propuestas (orquestador como autoridad; puede vetar)

| # | Decisión | Por qué hace falta | Estado |
|---|---|---|---|
| 1 | **El cuerpo de `login`/`cambiar-contrasena` SÍ sigue devolviendo `access_token`** (retrocompat para clientes API); el frontend lo ignora y usa solo la cookie. | «no romper clientes» vs «no exponer token» — elegí retrocompat (menos rompedor). | Aprobada (20/12/2026, orquestador) |
| 2 | **Nuevo endpoint `POST /auth/logout`** que expira `access_token` y `csrf_token`. | El frontend ya no puede borrar una cookie HttpOnly por JS. | Aprobada (20/12/2026, orquestador) |
| 3 | **CSRF por doble envío (double-submit)**: cookie `csrf_token` (no-HttpOnly) + header `X-CSRF-Token`; `403` al fallar; exento GET/HEAD/OPTIONS y Bearer. | La estrategia CSRF no venía fijada en el encargo. | Aprobada (20/12/2026, orquestador) |

## Fuera del contrato (decide el DEV)

- Implementación interna: dónde vive la comparación CSRF (middleware vs dependencia), cómo `resolve_principal`/`HTTPBearer` leen cookie+header, generación del token CSRF (UUID/random), estructura del nuevo endpoint `/logout`.

## Preguntas abiertas para el humano

Ninguna bloqueante (orquestador como autoridad). Las Decisiones 1-3 quedan propuestas y el orquestador puede vetarlas al leer el arranque.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 20/12/2026 | Versión inicial | Encargo ronda 3 lote C (S-13) | Orquestador (autoridad) |
| v2 | 21/12/2026 | Precedencia **Bearer-first** (decisión humana vuelta 3) + arreglo de carrito para resolver principal por Bearer **o** cookie | Cerrar el desacuerdo cookie-first vs Bearer-first | Humano (orquestador) |
