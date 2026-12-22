# Veredicto — Ronda 3 Lote C (S-13 · token en cookie HttpOnly + CSRF)

- **Rol:** LEAD · **Fecha:** 22/12/2026
- **Tipo de tarea:** feature (fix de seguridad) — **⚠️ CAMBIO QUE ROMPE** el flujo de auth del frontend.
- **Spec:** `contratos/CONTRATO-R3C-S13.md` **v2** (Bearer-first, decisión humana 21/12/2026) + Decisiones 1-3 aprobadas.
- **Rama:** `security/fix-r3c` (desde `origin/main`).
- **Entregas:** ENTREGA DEV (`informes/DEV-R3C.md`, `fcbd3e9`) + ENTREGA TESTER (`informes/TESTER-R3C.md`, `2c66c64`/`067c657`/`cf70486`).

## Resultado

**APROBADO en verde.** Verificación independiente (corrida por el LEAD, no fiado del informe):
- Backend: `558 passed, 17 skipped` (0 failed) · cobertura **98.77%** (umbral 85 alcanzado).
- Frontend (`pnpm test`): `254 passed` en 33 archivos (0 failed).

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| C1 — login setea `access_token` (HttpOnly/SameSite=Strict/Max-Age=3600) + `csrf_token` (no-HttpOnly) | `test_c1_*` | 🟢 |
| C2 — `cambiar-contrasena` rota cookies (nuevo JWT, `tv+1`) | `test_c2_*` | 🟢 |
| C3 — `/auth/me` por cookie | `test_c3_*` | 🟢 |
| C4 — Bearer retrocompat | `test_c4_*` | 🟢 |
| C5 — `POST /auth/logout` expira ambas cookies (`Max-Age=0`) | `test_c5_*` | 🟢 |
| C6 — cambio con CSRF válido → procesa | `test_c6_*` | 🟢 |
| C7 — cambio sin/mal CSRF → `403` «CSRF token inválido o ausente.» | `test_c7_post_por_cookie_sin_csrf_retorna_403` | 🟢 |
| C8 — GET exento | `test_c8_*` | 🟢 |
| C9 — Bearer exento de CSRF (Bearer-first) | `test_c9_*` | 🟢 |
| C10 — `useAuthStore` sin `localStorage` | `frontend/src/store/useAuthStore.test.tsx` | 🟢 |
| C11 — servicios `credentials:'include'` + `X-CSRF-Token` | `frontend/src/services/auth.test.tsx` | 🟢 |
| Gate cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **98.77%** | 🟢 |

## Precedencia Bearer-first — verificada

| Request | Auth efectiva | CSRF | Evidencia |
|---|---|---|---|
| Bearer + cookie stale | Bearer | no exigido | `test_c9_*` 🟢 |
| Cookie-only en endpoint autenticado | Cookie | exigido → `403` | `test_c7_*` 🟢 |
| Cookie + `X-CSRF-Token` válido | Cookie | ok | `test_c6_*` 🟢 |
| Guest (sin Bearer ni cookie) | Guest | no aplica | suite HU-05 🟢 |

## Propiedad de rutas — sin hallazgos

`git log origin/main..HEAD --name-only` agrupado por prefijo:

- `[LEAD]` → `contratos/CONTRATO-R3C-S13.md` ✅
- `[DEV]` → `backend/src/**` (auth, rbac, csrf, carrito, main), `frontend/src/**` (salvo tests) ✅
- `[TESTER]` → `backend/tests/**`, `frontend/src/**/*.test.tsx`, `frontend/tests/**` ✅

Ningún archivo fuera de ruta.

## Arbitrajes (3 vueltas, cerradas con decisión humana)

| Vuelta | Fix DEV | Rojo | Desenlace |
|---|---|---|---|
| 1 | `c954f28` | 167 → 77 | Código apartado (CSRF por presencia de cookie, sin guard Bearer) → DEV |
| 2 | `85a3569` | 166 | Código apartado otra vez (CSRF sin guard Bearer + carrito no resolvía cookie-only) → DEV |
| 3 | `fcbd3e9` | **0** | **Escalado al humano** (cookie-first vs Bearer-first) → decisión **Bearer-first** → aplicada |

Sin vueltas adicionales: con la decisión humana quedó en verde.

## NO VERIFICADO — arbitrado

- **`Secure` en producción:** confirmado por diff — `_set_auth_cookies` y el logout usan `secure=_es_produccion()` (flag solo en `APP_ENV=production`). No testeable en dev; código correcto.
- **Borrado efectivo de cookies en navegador (C5):** `Max-Age=0` verificado en `Set-Cookie` (mecanismo estándar); el borrado físico es comportamiento de browser → `NO VERIFICADO` aceptado.

## Ajustes C1 del TESTER (sin aflojar)

7 ajustes documentados (2 backend + 5 frontend), todos obligados por la spec v2 o la nueva firma de `resolve_principal`; se conservan las aserciones PCI-safe y el aislamiento HU-02. Sin trampas.

## Desenlace

Ronda 3 Lote C **APROBADA**. Listo para PR `security/fix-r3c → main` con esta matriz y la advertencia de **CAMBIO QUE ROMPE** en la descripción. No se mergea ni se hace push a `main` (competencia humana).
