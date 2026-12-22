"""Pruebas de abuso S-10 (ronda 1) — S-01: JWT_SECRET sin default y arranque
fail-closed en producción.

Fuente de verdad: SECURITY-REPORT.md (pase 2, 11/12/2026), S-01 — verificación
sugerida (línea 69): "Test de arranque que con APP_ENV=production y secreto
ausente/default lance excepción; test que un token firmado con el default sea
rechazado en producción." Remediation (línea 68): eliminar el default, fallar el
arranque en producción si el secreto está vacío o es el valor histórico y exigir
longitud mínima (≥32 bytes).

Escritas estrictamente de caja negra contra la interfaz observable del arranque
(app factory `create_app`, lo que ejecuta el proceso al subir) y contra una
petición HTTP autenticada. No se inspecciona el código del fix del DEV.

Casos:
  A1 producción + JWT_SECRET ausente    -> excepción (arranque fallido)
  A2 producción + JWT_SECRET vacío     -> excepción
  A3 producción + valor histórico      -> excepción
  A4 producción + secreto < 32 bytes   -> excepción
  A5 producción + secreto fuerte ≥ 32  -> arranca (control: causalidad de A1-A4)
  A6 token HS256 firmado con el default -> 401 en producción
  A7 development (todos los entornos)   -> fail-closed igual que producción:
      ausente -> excepción; valor histórico -> excepción; <32 bytes -> excepción;
      ≥32 bytes -> arranca (control)

A7 — DECISIÓN HUMANA (orquestador, OPCIÓN A): fail-closed en TODOS los
entornos, no solo en producción; el valor histórico se rechaza en todos lados y
la longitud mínima ≥32 bytes aplica en todos lados. `.env.example`/CI proveen el
valor de ejemplo. El caso queda como caso normal (ya no está pendiente).
"""

from __future__ import annotations

import os

import jwt
import pytest

# Valor histórico público (S-01) — nombre no negociable de la spec.
DEFAULT_SECRET = "insecure-dev-secret-cambiar-en-produccion"
# Secreto fuerte de prueba: 43 bytes ≥ 32 exigidos por S-01.
STRONG_SECRET = "s10-test-strong-secret-0123456789abcdef"
HS_ALGO = "HS256"
PRODUCTION = "production"
ME_URL = "/api/v1/auth/me"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _import_main_safely():
    """Importa `src.main` una sola vez, en entorno seguro de desarrollo.

    El módulo ejecuta `app = create_app()` a nivel de import (src/main.py:123);
    si A1-A4 lo importaran primero con entorno roto, la importación entera
    fallaría y contaminaría A5/A6. Se restaura el entorno después.
    """
    import sys

    if "src.main" in sys.modules:
        return sys.modules["src.main"]

    saved = {
        key: os.environ.get(key) for key in ("APP_ENV", "JWT_SECRET", "GUEST_CART_SECRET")
    }
    os.environ["APP_ENV"] = "development"
    os.environ["JWT_SECRET"] = STRONG_SECRET
    # S-02: GUEST_CART_SECRET también es obligatorio en todos los entornos; la
    # importación segura debe proveerlo o create_app() fallaría por él (y no por JWT).
    os.environ["GUEST_CART_SECRET"] = STRONG_SECRET
    _clear_settings_cache()
    try:
        import src.main  # noqa: F401
    finally:
        for key, value in saved.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        _clear_settings_cache()
    return sys.modules["src.main"]


def _build_app(monkeypatch, *, app_env: str, jwt_secret: str | None):
    """Arranca la app bajo las condiciones dadas (interfaz observable: create_app)."""
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    # S-02: GUEST_CART_SECRET obligatorio en todos los entornos; se fija un valor
    # fuerte para que la excepción (cuando corresponda) sea atribuible a JWT_SECRET
    # y no a la ausencia de GUEST_CART_SECRET.
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    if app_env == PRODUCTION:
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("RABBITMQ_URL", "amqp://prod:prod@rabbitmq:5672/")
        monkeypatch.setenv("MEILISEARCH_API_KEY", "prod-test-key-0123456789")
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR);
        # se fijan para que la excepción sea atribuible a JWT_SECRET.
        monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")
    if jwt_secret is None:
        monkeypatch.delenv("JWT_SECRET", raising=False)
    else:
        monkeypatch.setenv("JWT_SECRET", jwt_secret)
    _clear_settings_cache()

    main_mod = _import_main_safely()
    return main_mod.create_app()


def _forged_default_token() -> str:
    """Token estructuralmente válido (admin, tv=1) firmado con el default público."""
    payload = {"sub": "5", "rol": "admin", "scopes": ["admin"], "tv": 1}
    return jwt.encode(payload, DEFAULT_SECRET, algorithm=HS_ALGO)


# ---------------------------------------------------------------------------
# A1-A4: arranque fallido en producción (SECURITY-REPORT.md:69)
# ---------------------------------------------------------------------------


def test_a1_produccion_sin_jwt_secret_lanza_excepcion_al_arrancar(
    monkeypatch, tmp_path, default_env
):
    # Given APP_ENV=production y JWT_SECRET ausente de TODAS las fuentes:
    # sin variable de entorno (delenv) y sin .env (cwd a un directorio vacío).
    # Sin este chdir, backend/.env (que ahora define JWT_SECRET) taparía el
    # escenario "ausente" y la prueba no probaría lo que la spec dice.
    monkeypatch.chdir(tmp_path)
    # When/Then: el arranque lanza excepción (la spec dice "excepción", no fija tipo)
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret=None)


def test_a2_produccion_con_jwt_secret_vacio_lanza_excepcion_al_arrancar(
    monkeypatch, default_env
):
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret="")


def test_a3_produccion_con_jwt_secret_historico_lanza_excepcion_al_arrancar(
    monkeypatch, default_env
):
    # Given el valor histórico público exacto de la spec
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret=DEFAULT_SECRET)


def test_a4_produccion_con_jwt_secret_menor_a_32_bytes_lanza_excepcion(
    monkeypatch, default_env
):
    short_secret = "x" * 31  # 31 bytes < mínimo 32 (S-01)
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret=short_secret)


# ---------------------------------------------------------------------------
# A5: control positivo (la causalidad de A1-A4 es el secreto, no el entorno)
# ---------------------------------------------------------------------------


def test_a5_produccion_con_jwt_secret_fuerte_arranca(monkeypatch, default_env):
    app = _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret=STRONG_SECRET)

    assert app is not None
    assert hasattr(app, "routes")


# ---------------------------------------------------------------------------
# A6: token firmado con el default rechazado en producción (SECURITY-REPORT.md:69)
# ---------------------------------------------------------------------------


async def test_a6_token_firmado_con_el_default_es_rechazado_en_produccion(
    monkeypatch, default_env
):
    from httpx import ASGITransport
    import httpx

    app = _build_app(monkeypatch, app_env=PRODUCTION, jwt_secret=STRONG_SECRET)
    token = _forged_default_token()

    transport = ASGITransport(app=app, client=("s10-a6", 50000))
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})

    # Token con claims válidos pero firma con el secreto histórico -> 401.
    assert resp.status_code == 401, resp.text


# ---------------------------------------------------------------------------
# A7: fail-closed en TODOS los entornos (decisión humana — OPCIÓN A)
# ---------------------------------------------------------------------------


def test_a7_development_sin_jwt_secret_lanza_excepcion_al_arrancar(
    monkeypatch, tmp_path, default_env
):
    # Given APP_ENV=development y JWT_SECRET ausente de TODAS las fuentes
    # (misma consideración que A1: sin .env local que tapel el escenario).
    monkeypatch.chdir(tmp_path)
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env="development", jwt_secret=None)


@pytest.mark.parametrize("app_env", [PRODUCTION, "development"], ids=["prod", "dev"])
def test_a1_a7_control_arranque_ok_con_secret_fuerte_sin_env_local(
    monkeypatch, tmp_path, default_env, app_env
):
    # Control de causalidad de A1/A7a: mismo cwd sin .env, solo cambia el secreto
    # (fuerte, >=32 bytes) -> el arranque funciona. Prueba que A1/A7a fallan por
    # el secreto ausente y no por el chdir.
    monkeypatch.chdir(tmp_path)
    app = _build_app(monkeypatch, app_env=app_env, jwt_secret=STRONG_SECRET)

    assert app is not None
    assert hasattr(app, "routes")


def test_a7_development_con_jwt_secret_vacio_lanza_excepcion_al_arrancar(
    monkeypatch, default_env
):
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env="development", jwt_secret="")


def test_a7_development_con_jwt_secret_historico_lanza_excepcion_al_arrancar(
    monkeypatch, default_env
):
    # El valor histórico se rechaza en todos lados (A7).
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env="development", jwt_secret=DEFAULT_SECRET)


def test_a7_development_con_jwt_secret_menor_a_32_bytes_lanza_excepcion(
    monkeypatch, default_env
):
    # La longitud mínima ≥32 bytes aplica en todos los entornos (A7).
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env="development", jwt_secret="x" * 31)


def test_a7_development_con_jwt_secret_fuerte_arranca(monkeypatch, default_env):
    # Control A7: en development, secreto ≥32 bytes -> el arranque funciona.
    app = _build_app(monkeypatch, app_env="development", jwt_secret=STRONG_SECRET)

    assert app is not None
    assert hasattr(app, "routes")
