# Informe DEV — Ronda 3 lote C: S-13 (cookie HttpOnly + CSRF) — ⚠️ CAMBIO QUE ROMPE

- **Rol:** DEV · **Ronda:** 3 · **Lote:** C
- **Spec:** `contratos/CONTRATO-R3C-S13.md` v1 (orquestador como autoridad)
- **Rama:** `security/fix-r3c` — commits `86a940d` (backend), `abfe332` (frontend), más este informe
- **Rutas tocadas (solo DEV):**
  - Backend: `src/core/csrf.py` (nuevo), `src/core/rbac.py`, `src/modules/auth/router.py`, `src/main.py`, `src/modules/carrito/router.py`
  - Frontend: `src/services/http.ts` (nuevo), `src/services/{auth,cart,ocr,pagos,despacho,usuarios}.ts`, `src/modules/reclamos/api.ts`, `src/stripe-stubs/stripe-js.ts`, `src/store/useAuthStore.ts`, `src/App.tsx`, `src/components/LeerReceta.tsx`, `src/layouts/{Storefront,Backoffice}Layout.tsx`, `src/pages/{Carrito,CambiarContrasena,Home,BackofficeReportes,BackofficeInventario}.tsx`
- **Rutas NO tocadas:** `backend/tests/**`, `frontend/src/**/*.test.tsx`, `*.spec.ts` (TESTER), S-03/S-06.

---

## 1. Qué cambia (resumen del CAMBIO QUE ROMPE)

- **Antes:** el JWT se guardaba en `localStorage` y se enviaba en `Authorization: Bearer`.
- **Ahora:** el JWT viaja en cookie **`access_token`** `HttpOnly; SameSite=Strict; Secure` (prod), `Max-Age=3600`, y
  el frontend lo usa con `credentials: 'include'` (sin leer el token). Se añade **CSRF por doble envío** y un
  endpoint de **logout**.

### Backend

1. **Cookies en login/cambiar-contrasena** (`auth/router.py`): `_set_auth_cookies` emite `access_token`
   (HttpOnly) y `csrf_token` (no HttpOnly, para que el frontend lo lea de `document.cookie`). El cuerpo de
   `LoginResponse` **sigue devolviendo `access_token`** (retrocompat, sin tocar el schema).
2. **Lectura cookie-o-Bearer** (`core/rbac.py`): `resolve_principal` ahora recibe `Request` y usa
   `_extract_token` = **cookie primero**, luego `Authorization: Bearer`. Afecta `require_authenticated`,
   `require_roles` y el `get_cart_actor` de carrito (C3/C4: cookie y Bearer siguen funcionando).
3. **CSRF** (`core/csrf.py`, middleware ASGI registrado en `main.py`): en `POST/PATCH/DELETE` **autenticados
   por cookie** exige `X-CSRF-Token == csrf_token` (comparación `secrets.compare_digest`); si falta/difiere →
   **`403`** «CSRF token inválido o ausente.». Exentos: `GET/HEAD/OPTIONS` y auth por Bearer.
4. **Logout** (`POST /auth/logout`, sin auth): `_expirar_auth_cookies` expira ambas cookies (`Max-Age=0`).

### Frontend

1. `useAuthStore` ya **no lee ni escribe `localStorage`**: `setSession`/`clearSession` solo reflejan en memoria;
   `hydrateSession` llama `GET /auth/me` con `credentials: 'include'` (C10).
2. Todos los `fetch` usan `credentials: 'include'`; los `POST/PATCH/DELETE` adjuntan `X-CSRF-Token` leído de
   `document.cookie` vía el helper `services/http.ts` (`csrfToken()`/`csrfHeaders()`).
3. Se eliminó toda lectura de `localStorage access_token` en `services/*`, `modules/reclamos/api.ts`,
   `stripe-stubs`, y en los componentes/páginas que lo hacían (App, Carrito, CambiarContrasena, LeerReceta,
   BackofficeReportes/Inventario, Home, layouts).
4. El logout ahora llama `POST /auth/logout` (para limpiar la cookie HttpOnly) además de `clearSession()`.

## 2. Decisiones DEV (fuera del contrato)

| # | Decisión | Nota |
|---|---|---|
| 1 | CSRF **doble envío stateless** (cookie vs header, sin estado en servidor) | fiel a Decisión 3 del contrato |
| 2 | `csrf_token` = `secrets.token_urlsafe(32)` por login/cambio | aleatorio, rotado en cada emisión |
| 3 | Token: **cookie primero**, luego Bearer | `_extract_token` en `rbac.py` |
| 4 | CSRF como **middleware ASGI** (`BaseHTTPMiddleware`) | mismo patrón que los rate-limiters |
| 5 | Logout expira con `set_cookie(..., max_age=0)` | produce `Max-Age=0` |

## 3. Evidencia de verificación (checks manuales, sin pytest)

| Check | Resultado |
|---|---|
| CSRF: GET con cookie → exento | ✅ 200 |
| CSRF: POST sin cookie (Bearer) → exento | ✅ 200 |
| CSRF: POST cookie + `X-CSRF-Token` coincidente → 200 | ✅ |
| CSRF: POST cookie + token distinto → **403** «CSRF token inválido o ausente.» | ✅ |
| CSRF: POST cookie sin `X-CSRF-Token` → **403** | ✅ |
| CSRF: DELETE cookie + token coincidente → 200 | ✅ |
| Logout: `POST /api/v1/auth/logout` → 200 + `Set-Cookie` con `Max-Age=0` para `access_token` (HttpOnly) y `csrf_token` (no HttpOnly) | ✅ |
| Backend: `import src.main` (app factory) | ✅ (sirve peticiones) |
| Frontend: `tsc --noEmit` | ✅ exit 0 |

> Nota: FastAPI 0.168 usa `_IncludedRouter` internamente, por lo que `app.routes` ya no enumera las rutas de
> `include_router`; la verificación del endpoint se hizo con una petición ASGI real (200 + cookies correctas).

## 4. Qué se rompe (para el PR y el veredicto)

- El frontend deja de depender de `localStorage.access_token`: cualquier sesión previa guardada ahí se ignora;
  tras el despliegue los usuarios deben **volver a iniciar sesión** (la cookie es la única fuente de sesión).
- Los clientes API externos que usan `Authorization: Bearer` **siguen funcionando** (retrocompat), pero las
  llamadas del frontend ya no lo envían.
- `obtenerPerfil()` y `cambiarContrasenaObligatoria()` cambiaron de firma (ya no reciben token).
- Los `POST/PATCH/DELETE` autenticados por cookie **sin** `X-CSRF-Token` ahora reciben `403`.

## 5. Impacto en la suite existente (para TESTER — C1)

Los tests del TESTER (backend C1-C9, frontend C10/C11, ya en `194776a`) asumen exactamente esta interfaz
(`obtenerPerfil()` sin arg + `credentials include` sin `X-CSRF-Token` en GET; `setSession`/`clearSession` sin
`localStorage`). Quedan cubiertos por esta entrega. Los tests de auth por Bearer previos deben seguir en verde
por la retrocompat (cookie-o-Bearer).

## 6. Variables de entorno, migraciones y dependencias

- Sin variables nuevas. **Sin migraciones. Sin dependencias** nuevas (CSRF con `secrets` de stdlib).
