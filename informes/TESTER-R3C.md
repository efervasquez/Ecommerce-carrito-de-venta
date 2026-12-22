# Informe TESTER — R3C (S-13 · token en cookie HttpOnly + CSRF)

- **Rol:** TESTER · **Ronda:** 3, lote C
- **Spec:** `contratos/CONTRATO-R3C-S13.md` **v2** (Bearer-first, decisión humana 21/12/2026)
- **Rama:** `security/fix-r3c`
- **Fix del DEV:** `fcbd3e9` (Bearer-first: `_extract_token` prioriza Bearer, CSRF solo en rama cookie, carrito resuelve principal por Bearer **o** cookie). Antecedentes: `c954f28` (vuelta 1), `85a3569` (vuelta 2).
- **Commits TESTER:** `194776a`, `4f38381` (casos C1-C11), `2c66c64` (C1 backend), `067c657` (C1 frontend).

## Resultado final

- **Suite completa backend:** `558 passed, 17 skipped` (**0 failed**).
- **Gate de cobertura (idéntico a `ci.yml`):** `98.77%` agregado — umbral `--cov-fail-under=85` **alcanzado**.
- **Suite frontend (`pnpm test`):** `254 passed` en `33` archivos (**0 failed**).
- **S-13 propio (C1-C9):** `9/9` verde.
- **Frontend S-13 (C10/C11):** `5/5` verde.

| Módulo cubierto | Cobertura |
|---|---|
| `src/core/rbac.py` | 100% |
| `src/core/rate_limit.py` | 92% |
| `src/modules/usuarios/*` | 100% |
| `src/modules/auth/*` | 94-100% |
| `src/modules/pagos/*` | 95-100% |
| **TOTAL** | **98.77%** |

## Tabla caso → prueba

| Caso | Prueba | Resultado |
|---|---|---|
| C1 login setea cookie `access_token` (HttpOnly, SameSite=Strict, Max-Age=3600) + `csrf_token` (no-HttpOnly) | `test_s10_abuso_s13_cookie_csrf.py::test_c1_*` | ✅ |
| C2 `cambiar-contrasena` rota cookies (nuevo JWT, `tv+1`) | `test_c2_*` (cliente nuevo, Bearer sin cookie) | ✅ |
| C3 `/auth/me` por cookie | `test_c3_*` | ✅ |
| C4 Bearer sigue aceptado (retrocompat) | `test_c4_*` | ✅ |
| C5 `POST /auth/logout` expira ambas cookies | `test_c5_*` (con `X-CSRF-Token`, cookie-primero) | ✅ |
| C6 cambio con CSRF válido → procesa | `test_c6_*` | ✅ |
| C7 cambio sin/mal CSRF → `403` «CSRF token inválido o ausente.» | `test_c7_post_por_cookie_sin_csrf_retorna_403` | ✅ |
| C8 GET exento de CSRF | `test_c8_*` | ✅ |
| C9 Bearer exento de CSRF | `test_c9_*` | ✅ |
| C10 `useAuthStore` sin `localStorage`; `hydrateSession` con `credentials:'include'` | `frontend/src/store/useAuthStore.test.tsx` | ✅ |
| C11 servicios con `credentials:'include'` + `X-CSRF-Token` | `frontend/src/services/auth.test.tsx` | ✅ |

## Nombres no negociables verificados textualmente

- Cookie `access_token` (HttpOnly, `SameSite=Strict`, `Secure` en prod, `Max-Age=3600`).
- Cookie `csrf_token` (**no**-HttpOnly).
- Header `X-CSRF-Token`.
- Endpoint `POST /api/v1/auth/logout`.
- `403` «CSRF token inválido o ausente.»
- CSRF en `POST`/`PATCH`/`DELETE` **solo** con auth por cookie.

## Precedencia Bearer-first verificada

| Request | Auth efectiva | CSRF | Evidencia |
|---|---|---|---|
| Bearer + cookie (cookie stale del login) | **Bearer** | no exigido | `test_c9_*` ✅ |
| Cookie-only en endpoint autenticado | **Cookie** | exigido | `test_c7_*` → `403` ✅ |
| Cookie + `X-CSRF-Token` válido | Cookie | ok | `test_c6_*` ✅ |
| Guest (sin Bearer ni cookie) | Guest | no aplica | suite HU-05 ✅ |

## Historial de arbitraje (3 vueltas)

| Vuelta | Fix DEV | Rojo | Causa arbitrada |
|---|---|---|---|
| 1 | `c954f28` | 167 → 77 | CSRF middleware global disparaba por presencia de cookie. |
| 2 | `85a3569` | 166 | Middleware eliminado, pero (a) CSRF sin guard de Bearer rompía retrocompat y (b) `carrito/router.py` no resolvía cookie-only (C7 daba `200`). **Escalado al humano** (cookie-first vs Bearer-first). |
| 3 | `fcbd3e9` | **0** | Decisión humana **Bearer-first** aplicada + carrito resuelve principal por Bearer o cookie. |

## Ajustes C1 (míos, rutas del TESTER)

Cambios obligados por la spec v2 / nueva firma de `resolve_principal`, **sin aflojar ninguna prueba**:

1. `backend/tests/test_hu12_gate_rbac_gateway.py` — `resolve_principal`/`require_roles` reciben `request` como primer parámetro (S-13). Se añadió `_request()` (sin cookie, `GET`) y se actualizaron los 8 call sites. `32/32` verde.
2. `backend/tests/test_hu05_cart_reservations.py::test_patch_superior_stock_retorna_409_y_mensaje_maximo` — el login previo dejaba `access_token` en el jar y los pasos siguientes se autenticaban por cookie. Se limpian `access_token`/`csrf_token` para que esos pasos sean **guest** reales (intención original del test).
3. `frontend/tests/Kan19Caracterizacion.test.tsx` (2 tests) — `setSession`/`clearSession` ya **no** tocan `localStorage`; se afirma que `access_token` permanece `null`.
4. `frontend/tests/Kan19Fase0.test.tsx` (3 tests) — hidratación **siempre** llama `GET /auth/me` con `credentials:'include'` y **sin** `Authorization`; 401 → `clearSession()` sin escribir `localStorage`.
5. `frontend/tests/BackofficeUsuarios.test.tsx` (1 test) — se retira la siembra de `access_token` en `localStorage`; la revocación se prueba por el `401` de `/auth/me`.
6. `frontend/tests/Kan23Recuperacion.test.tsx` (1 test) — la única llamada GET permitida al montar `/restablecer` es la hidratación `/auth/me`; se mantiene que **no** hay pre-validación del token de HU-02.
7. `frontend/tests/Kan33SandboxPago.test.tsx` (1 test) — `confirmCardPayment` usa cookie (`credentials:'include'`, **sin** `Authorization`) y conserva todas las aserciones PCI-safe (solo `{resultado}`, cero PAN/CVC en body/console).

## Cómo se corren

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q --color=no ^
  --cov=src.core.rbac --cov=src.core.rate_limit ^
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos ^
  --cov-report=term-missing --cov-fail-under=85

cd frontend
pnpm test
```

Regla de **1 solo pytest** respetada (verifiqué procesos antes de cada corrida).

## No verificables

- **`Secure` en producción:** el flag solo se emite con `ENVIRONMENT=production`; en tests locales se verifica la ausencia del flag en dev y la presencia de `HttpOnly`/`SameSite=Strict`/`Max-Age`. El LEAD puede confirmarlo por diff.
- **Expiración real de cookies en navegador** (C5): se verifica `Max-Age=0` en el `Set-Cookie`, no el borrado efectivo del navegador.
