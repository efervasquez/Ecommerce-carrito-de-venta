# Veredicto — Ronda 2 de seguridad (S-02, cookie guest firmada / IDOR en carrito)

- **Rol:** LEAD · **Fecha:** 19/12/2026
- **Tipo de tarea:** feature (fix de seguridad) — spec `contratos/CONTRATO-S02-cookie-guest-firmada.md` **v1** (aprobada gate humano 19/12/2026), más la **Decisión 1** aprobada: `GUEST_CART_SECRET` fail-closed en **todos** los entornos (≥32 bytes, sin default).
- **Rama:** `security/fix-s02` (desde `origin/main` @ `0467987`).
- **Entregas:** ENTREGA DEV (`informes/DEV-S02.md`, `c717cf5`/`747559f`) + ENTREGA TESTER (`informes/TESTER-S02.md`, `8ce850f`/`cadf606`).

## Resultado

**APROBADO en verde.** Suite completa independiente (corrida por el LEAD, no fiado del informe):
`526 passed, 17 skipped` · cobertura **99.34%** agregado (umbral `--cov-fail-under=85` alcanzado).

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| C1 — guest sin cookie → 200 vacío + `Set-Cookie` (`HttpOnly`, `SameSite=Lax`) y persiste | `test_c1_guest_sin_cookie_retorna_vacio_y_emite_cookie_con_flags` | 🟢 |
| C1 — producción → cookie con flag `Secure` | `test_c1_produccion_emite_cookie_con_flag_secure` | 🟢 |
| C2 — cookie firmada válida → misma sesión guest | `test_c2_cookie_firmada_valida_recupera_la_misma_sesion_guest` | 🟢 |
| C3 — `user:<id>` → 200 vacío propio + cookie nueva; autenticado intacto | `test_c3_cookie_user_id_devuelve_guest_vacio_y_no_toca_autenticado` | 🟢 |
| C4 — cookie emitida manipulada → 200 vacío + regeneración | `test_c4_cookie_emitida_manipulada_se_regenera_y_devuelve_vacio` | 🟢 |
| C4 — cookie inválida (`basura`, `guest:<uuid>` sin firmar) → 200 vacío + regeneración | `test_c4_cookie_invalida_se_regenera_y_devuelve_vacio[basura]` / `[guest_uuid_sin_firmar]` | 🟢 |
| C5 — PATCH/DELETE con cookie ajena → no altera al titular | `test_c5_patch_delete_con_cookie_ajena_no_altera_al_titular` | 🟢 |
| C6 — autenticado (`user:{user_id}`) sin cambios | `test_c6_autenticado_opera_su_carrito_sin_depender_de_cookie_guest` | 🟢 |
| Límite 3 u/SKU guest intacto (no-regresión) | `test_limite_3_unidades_por_sku_guest_intacto` | 🟢 |
| Límite 10 productos guest intacto (no-regresión) | `test_limite_10_productos_distintos_guest_intacto` | ⚠️ `NO VERIFICADO` (skip — ver abajo) |
| Decisión 1 — `GUEST_CART_SECRET` ausente/vacío/<32B → excepción; ≥32B arranca (prod y dev) | `test_guest_secret_*[prod\|dev]` (5×2) | 🟢 |
| Decisión 1 — causalidad del `chdir` | `test_control_arranque_ok_con_secret_fuerte_sin_env_local[prod\|dev]` | 🟢 |
| Gate cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **99.34%** | 🟢 |

Cobertura por módulo (corrida LEAD): `rbac` 100%, `rate_limit` 96%, `usuarios` 100%, `auth` 94-100%, `pagos` 95-100%.

## Propiedad de rutas — sin hallazgos

`git log origin/main..HEAD --name-only` agrupado por prefijo:

- `[LEAD]` `4d84368` → `contratos/CONTRATO-S02-cookie-guest-firmada.md` ✅
- `[DEV]` `c717cf5`/`747559f` → `backend/src/config.py`, `backend/src/modules/carrito/{guest_session,router}.py`, `backend/.env.example`, `.github/workflows/ci.yml`, `informes/DEV-S02.md` ✅
- `[TESTER]` `8ce850f`/`cadf606` → `backend/tests/test_s10_abuso_s02_cookie_guest.py`, `backend/tests/test_s10_abuso_guest_cart_secret.py`, `backend/tests/test_s10_abuso_jwt_secret.py` (ajuste ronda 1), `informes/TESTER-S02.md` ✅

Ningún archivo fuera de ruta ni commit sin prefijo. El DEV **no** tocó `X-Forwarded-For`/S-03, el limitador S-09 ni `backend/tests/**` (respetó el alcance del contrato).

## Arbitrajes

- **Ningún rojo.** No hubo desacuerdos ni vueltas.

## Trampas / vacíos

- **Sin trampas.** Aunque esta ronda no registró rojas pre-fix (el fix del DEV ya estaba commiteado localmente al escribir las pruebas), las pruebas asertan **comportamiento observable** (200 vacío + regeneración, `user:` rechazado, flags de cookie) y la cookie válida se obtuvo **del propio servidor** (Set-Cookie de C1) mutándola para C4 — no se forjó firma. El hecho de que el TESTER asertara comportamiento (y no el mecanismo HMAC-SHA256 que eligió el DEV) es evidencia de independencia.

## NO VERIFICADO

- **Límite de 10 productos distintos guest:** `NO VERIFICADO` — el seed observable expone **<11 productos distintos**; la prueba hace `pytest.skip`, con el **mismo criterio que ya existe** en `test_hu05_cart_reservations.py::test_guest_mas_de_diez_productos_distintos_retorna_409`. **Aceptado**: el límite es pre-existente y el fix S-02 no lo toca; el límite de 3 u/SKU sí se verifica.

## Ajuste a la ronda 1 (C1-style, justificado)

- `test_s10_abuso_jwt_secret.py`: `_build_app`/`_import_main_safely` fijan `GUEST_CART_SECRET` fuerte. Justificación: la Decisión 1 de S-02 hace obligatorio `GUEST_CART_SECRET`; sin fijarlo, los casos A1/A7a (`chdir` a directorio sin `.env`) levantaban por `GUEST_CART_SECRET` y no por `JWT_SECRET`, rompiendo el control de causalidad. Ajuste exigido por la behavior nueva y documentado.

## Desenlace

Ronda 2 **APROBADA**. Listo para PR `security/fix-s02 → main` con esta matriz en la descripción. No se mergea ni se hace push a `main` (competencia humana).
