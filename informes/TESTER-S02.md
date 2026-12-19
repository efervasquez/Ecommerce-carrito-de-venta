# Informe TESTER — S-02 ronda 2 (cookie guest firmada / IDOR en carrito)

- **Rol:** TESTER · **Ronda:** 2 de tests de abuso (S-02)
- **Spec:** `contratos/CONTRATO-S02-cookie-guest-firmada.md` v1 (aprobada gate humano 19/12/2026)
- **Rama:** `security/fix-s02` · **Fix del DEV:** `c717cf5` (cookie firmada HMAC-SHA256, sin dependencia nueva) + informe `747559f`.
- **Decisión 1 del contrato:** `GUEST_CART_SECRET` requerido, ≥32 bytes, sin default, **fail-closed en todos los entornos** (consistente con S-01/A7). El mecanismo de firma lo decide el DEV (HMAC-SHA256 propia, **no** `itsdangerous`); las pruebas asertan solo comportamiento observable, no el formato interno.

## Resultado final

- **Suite completa backend:** `526 passed, 17 skipped`.
- **Gate de cobertura (idéntico a `ci.yml:80`):** `99.34%` agregado (umbral `--cov-fail-under=85` **alcanzado**). El módulo nuevo `carrito/guest_session.py` no está entre los objetivos de cobertura (correcto según el encargo).

| Módulo | Cobertura |
|---|---|
| `src/core/rbac.py` | 100% |
| `src/core/rate_limit.py` | 96% (55-56, 69) |
| `src/modules/auth/*` | 94-100% |
| `src/modules/pagos/*` | 95-100% |
| `src/modules/usuarios/*` | 100% |
| **TOTAL** | **99.34%** |

## Tabla caso de la spec → prueba

### `test_s10_abuso_s02_cookie_guest.py` (C1-C6 + límites)

| # | Caso (spec) | Prueba | Resultado |
|---|---|---|---|
| C1 | guest sin cookie → 200 vacío + Set-Cookie (HttpOnly, SameSite=Lax) + persiste | `test_c1_guest_sin_cookie_retorna_vacio_y_emite_cookie_con_flags` | ✅ |
| C1 | producción → cookie con flag `Secure` | `test_c1_produccion_emite_cookie_con_flag_secure` | ✅ |
| C2 | cookie firmada válida → misma sesión guest | `test_c2_cookie_firmada_valida_recupera_la_misma_sesion_guest` | ✅ |
| C3 | `user:<id>` → 200 vacío propio + cookie nueva; autenticado intacto | `test_c3_cookie_user_id_devuelve_guest_vacio_y_no_toca_autenticado` | ✅ |
| C4 | cookie emitida manipulada → 200 vacío + regeneración | `test_c4_cookie_emitida_manipulada_se_regenera_y_devuelve_vacio` | ✅ |
| C4 | cookie inválida (`basura`, `guest:<uuid>` sin firmar) → 200 vacío + regeneración | `test_c4_cookie_invalida_se_regenera_y_devuelve_vacio[basura]` y `[guest_uuid_sin_firmar]` | ✅ |
| C5 | PATCH/DELETE con cookie ajena → no altera al titular | `test_c5_patch_delete_con_cookie_ajena_no_altera_al_titular` | ✅ |
| C6 | autenticado (`user:{user_id}`) sin cambios | `test_c6_autenticado_opera_su_carrito_sin_depender_de_cookie_guest` | ✅ |
| Límite | 3 u/SKU guest intacto | `test_limite_3_unidades_por_sku_guest_intacto` | ✅ |
| Límite | 10 productos distintos guest intacto | `test_limite_10_productos_distintos_guest_intacto` | ⚠️ SKIP (ver abajo) |

### `test_s10_abuso_guest_cart_secret.py` (GUEST_CART_SECRET fail-closed)

Parametrizado por `APP_ENV` producción/development (fail-closed en todos los entornos):

| Caso | Prueba | Resultado |
|---|---|---|
| ausente → excepción | `test_guest_secret_ausente_lanza_excepcion_al_arrancar[prod|dev]` | ✅ |
| vacío → excepción | `test_guest_secret_vacio_lanza_excepcion_al_arrancar[prod|dev]` | ✅ |
| <32 B → excepción | `test_guest_secret_menor_a_32_bytes_lanza_excepcion[prod|dev]` | ✅ |
| ≥32 B → arranca (control) | `test_guest_secret_fuerte_arranca[prod|dev]` | ✅ |
| control de causalidad del chdir | `test_control_arranque_ok_con_secret_fuerte_sin_env_local[prod|dev]` | ✅ |

## Nombres no negociables verificados textualmente

- Cookie `guest_session_id` (nombre, verificado en `_parse_guest_cookie` y en cada ataque).
- Prefijo prohibido `user:` (C3/C5).
- Flags `HttpOnly`, `SameSite=Lax` (C1), `Secure` solo producción (C1-prod).
- Estado `200` **silencioso** ante cookie inválida — nunca 400/403, sin mensaje de error nuevo (C3/C4 asertan `status_code == 200`).

## Nota de trazabilidad (ausencia de "rojas pre-fix")

La primera corrida de esta ronda ya encontró el fix del DEV en el working tree (commiteado `c717cf5`); por eso no se registraron rojas pre-fix de C3/C4/C5: la firma ya existía localmente cuando escribí y corrí las pruebas. La cookie válida se obtuvo **del propio servidor** (Set-Cookie de C1) y para C4 se **mutó** el valor emitido; no se forjó ninguna firma.

## Ajuste C1-style exigido por la behavior nueva (documentado)

| Archivo | Cambio | Justificación (spec) |
|---|---|---|
| `test_s10_abuso_jwt_secret.py` (ronda 1) | `_build_app` y `_import_main_safely` ahora fijan `GUEST_CART_SECRET` fuerte. | Decisión 1 de S-02: `GUEST_CART_SECRET` es obligatorio en todos los entornos. Sin fijarlo, los casos A1/A7a (que hacen `chdir` a un directorio sin `.env`) levantaban por `GUEST_CART_SECRET` y no por `JWT_SECRET`, y el control de causalidad fallaba. |

## Cómo se corren

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q --color=no ^
  --cov=src.core.rbac --cov=src.core.rate_limit ^
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos ^
  --cov-report=term-missing --cov-fail-under=85
```

Regla de 1 solo pytest respetada: verifiqué procesos antes de cada corrida (sin corridas del DEV en curso).

## No verificables

- **Límite de 10 productos distintos guest** (`test_limite_10_productos_distintos_guest_intacto`): `NO VERIFICADO` — el seed observable expone **menos de 11 productos distintos**; la prueba hace `pytest.skip` (mismo criterio que `test_hu05_cart_reservations.py::test_guest_mas_de_diez_productos_distintos_retorna_409`). El límite de 3 u/SKU sí se verifica.
