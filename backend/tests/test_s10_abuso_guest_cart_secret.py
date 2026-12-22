"""Pruebas de abuso S-10 (ronda 2) — GUEST_CART_SECRET fail-closed (S-02).

Fuente de verdad: contratos/CONTRATO-S02-cookie-guest-firmada.md v1 (decisión 1:
secreto dedicado `GUEST_CART_SECRET` requerido, ≥32 bytes, sin default, fail-closed
— consistente con S-01/A7). Encargo del orquestador: "GUEST_CART_SECRET fail-closed
(ausente/vacio/<32B -> excepcion de arranque; >=32 arranca)".

Caja negra: interfaz observable = arranque de la aplicación (app factory
`create_app`). No se inspecciona el código del fix del DEV.

Casos (parametrizados por APP_ENV production/development, fail-closed en todos
los entornos como en A7):
  ausente -> excepción
  vacío   -> excepción
  <32 B   -> excepción
  ≥32 B   -> arranca (control)
  control de causalidad del chdir (secreto fuerte sin fuentes locales -> arranca)
"""

from __future__ import annotations

import os

import pytest

# Secreto fuerte de prueba: 40 bytes ≥ 32 exigidos por la decisión 1 del contrato.
STRONG_SECRET = "s02-test-strong-secret-0123456789abcdef"
PRODUCTION = "production"
DEVELOPMENT = "development"


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _import_main_safely():
    """Importa `src.main` una sola vez, en entorno seguro de desarrollo."""
    import sys

    if "src.main" in sys.modules:
        return sys.modules["src.main"]

    saved = {key: os.environ.get(key) for key in ("APP_ENV", "JWT_SECRET", "GUEST_CART_SECRET")}
    os.environ["APP_ENV"] = DEVELOPMENT
    os.environ["JWT_SECRET"] = STRONG_SECRET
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


def _build_app(monkeypatch, *, app_env: str, guest_cart_secret: str | None):
    """Arranca la app bajo las condiciones dadas (interfaz observable: create_app)."""
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    if app_env == PRODUCTION:
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("RABBITMQ_URL", "amqp://prod:prod@rabbitmq:5672/")
        monkeypatch.setenv("MEILISEARCH_API_KEY", "prod-test-key-0123456789")
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR);
        # se fijan para que la excepción sea atribuible a GUEST_CART_SECRET.
        monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")
    if guest_cart_secret is None:
        monkeypatch.delenv("GUEST_CART_SECRET", raising=False)
    else:
        monkeypatch.setenv("GUEST_CART_SECRET", guest_cart_secret)
    _clear_settings_cache()

    main_mod = _import_main_safely()
    return main_mod.create_app()


# ---------------------------------------------------------------------------
# Fail-closed en TODOS los entornos (decisión 1 + consistencia con A7)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("app_env", [PRODUCTION, DEVELOPMENT], ids=["prod", "dev"])
def test_guest_secret_ausente_lanza_excepcion_al_arrancar(
    monkeypatch, tmp_path, default_env, app_env
):
    # Sin variable de entorno (delenv) y sin .env local (chdir a directorio vacío):
    # backend/.env podría definir GUEST_CART_SECRET y tapar el escenario "ausente".
    monkeypatch.chdir(tmp_path)
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=app_env, guest_cart_secret=None)


@pytest.mark.parametrize("app_env", [PRODUCTION, DEVELOPMENT], ids=["prod", "dev"])
def test_guest_secret_vacio_lanza_excepcion_al_arrancar(monkeypatch, default_env, app_env):
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=app_env, guest_cart_secret="")


@pytest.mark.parametrize("app_env", [PRODUCTION, DEVELOPMENT], ids=["prod", "dev"])
def test_guest_secret_menor_a_32_bytes_lanza_excepcion(monkeypatch, default_env, app_env):
    short_secret = "x" * 31  # 31 bytes < mínimo 32
    with pytest.raises(Exception):
        _build_app(monkeypatch, app_env=app_env, guest_cart_secret=short_secret)


@pytest.mark.parametrize("app_env", [PRODUCTION, DEVELOPMENT], ids=["prod", "dev"])
def test_guest_secret_fuerte_arranca(monkeypatch, default_env, app_env):
    app = _build_app(monkeypatch, app_env=app_env, guest_cart_secret=STRONG_SECRET)

    assert app is not None
    assert hasattr(app, "routes")


@pytest.mark.parametrize("app_env", [PRODUCTION, DEVELOPMENT], ids=["prod", "dev"])
def test_control_arranque_ok_con_secret_fuerte_sin_env_local(
    monkeypatch, tmp_path, default_env, app_env
):
    # Control de causalidad: mismo chdir sin .env, solo cambia el secreto (fuerte)
    # -> el arranque funciona. Prueba que "ausente" falla por el secreto y no por el chdir.
    monkeypatch.chdir(tmp_path)
    app = _build_app(monkeypatch, app_env=app_env, guest_cart_secret=STRONG_SECRET)

    assert app is not None
    assert hasattr(app, "routes")
