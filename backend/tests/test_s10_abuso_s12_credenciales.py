"""Pruebas de abuso S-10 (ronda 3 lote A) — S-12: credenciales internas sin default en producción.

Fuente de verdad: contratos/CONTRATO-R3A-S14-S12-S16-N01.md v1 + SECURITY-REPORT.md
S-12 (defaults de MYSQL_PASSWORD/RABBITMQ_URL/MEILISEARCH_API_KEY embebidos).

Caja negra: interfaz observable = arranque de la app (app factory `create_app`),
que instancia `Settings`. Solo en producción se exige fail-closed; en desarrollo
los defaults siguen válidos (no-regresión).

En cada caso, las credenciales NO bajo prueba se fijan a valores válidos no-default
para que la excepción sea atribuible a la variable probada.
"""

from __future__ import annotations

import os

import pytest

STRONG_SECRET = "r3a-test-strong-secret-0123456789abcdef"
PRODUCTION = "production"
DEVELOPMENT = "development"

DEFAULT_MYSQL_PASSWORD = "ecommerce_pass"
DEFAULT_RABBITMQ_URL = "amqp://guest:guest@localhost:5672/"

PROD_MYSQL_PASSWORD = "prod-secret-pass-0123456789"
PROD_RABBITMQ_URL = "amqp://produser:prodpass@rabbitmq:5672/"
PROD_MEILI_KEY = "prod-meili-key-0123456789"

_SENT = object()


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _import_main_safely():
    import sys

    if "src.main" in sys.modules:
        return sys.modules["src.main"]

    saved = {
        key: os.environ.get(key) for key in ("APP_ENV", "JWT_SECRET", "GUEST_CART_SECRET")
    }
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


def _build_app(
    monkeypatch,
    *,
    app_env: str,
    mysql_password=_SENT,
    rabbitmq_url=_SENT,
    meili_key=_SENT,
):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)

    for name, value in (
        ("MYSQL_PASSWORD", mysql_password),
        ("RABBITMQ_URL", rabbitmq_url),
        ("MEILISEARCH_API_KEY", meili_key),
    ):
        if value is _SENT:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)

    # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR);
    # esta suite prueba S-12, así que las fija para que el fallo sea atribuible.
    monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")

    _clear_settings_cache()
    return _import_main_safely().create_app()


# ---------------------------------------------------------------------------
# S12a — MYSQL_PASSWORD
# ---------------------------------------------------------------------------


def test_s12a_mysql_password_ausente_en_produccion_lanza_excepcion(
    monkeypatch, tmp_path, default_env
):
    monkeypatch.chdir(tmp_path)  # sin .env local
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            rabbitmq_url=PROD_RABBITMQ_URL,
            meili_key=PROD_MEILI_KEY,
        )


@pytest.mark.parametrize("value", ["", DEFAULT_MYSQL_PASSWORD], ids=["vacio", "default"])
def test_s12a_mysql_password_vacio_o_default_en_produccion_lanza_excepcion(
    monkeypatch, default_env, value
):
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            mysql_password=value,
            rabbitmq_url=PROD_RABBITMQ_URL,
            meili_key=PROD_MEILI_KEY,
        )


# ---------------------------------------------------------------------------
# S12b — RABBITMQ_URL
# ---------------------------------------------------------------------------


def test_s12b_rabbitmq_url_ausente_en_produccion_lanza_excepcion(
    monkeypatch, tmp_path, default_env
):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            mysql_password=PROD_MYSQL_PASSWORD,
            meili_key=PROD_MEILI_KEY,
        )


@pytest.mark.parametrize(
    "value",
    ["", DEFAULT_RABBITMQ_URL, "amqp://guest:guest@otro-host:5672/"],
    ids=["vacio", "default", "guest_guest_otro_host"],
)
def test_s12b_rabbitmq_url_vacio_default_o_guest_guest_en_produccion_lanza_excepcion(
    monkeypatch, default_env, value
):
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            rabbitmq_url=value,
            mysql_password=PROD_MYSQL_PASSWORD,
            meili_key=PROD_MEILI_KEY,
        )


# ---------------------------------------------------------------------------
# S12c — MEILISEARCH_API_KEY
# ---------------------------------------------------------------------------


def test_s12c_meilisearch_api_key_ausente_en_produccion_lanza_excepcion(
    monkeypatch, tmp_path, default_env
):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            mysql_password=PROD_MYSQL_PASSWORD,
            rabbitmq_url=PROD_RABBITMQ_URL,
        )


def test_s12c_meilisearch_api_key_vacia_en_produccion_lanza_excepcion(
    monkeypatch, default_env
):
    with pytest.raises(Exception):
        _build_app(
            monkeypatch,
            app_env=PRODUCTION,
            meili_key="",
            mysql_password=PROD_MYSQL_PASSWORD,
            rabbitmq_url=PROD_RABBITMQ_URL,
        )


# ---------------------------------------------------------------------------
# S12d — control: producción con credenciales reales arranca
# ---------------------------------------------------------------------------


def test_s12d_produccion_con_credenciales_reales_arranca(
    monkeypatch, tmp_path, default_env
):
    monkeypatch.chdir(tmp_path)  # sin .env local: las credenciales vienen del env
    app = _build_app(
        monkeypatch,
        app_env=PRODUCTION,
        mysql_password=PROD_MYSQL_PASSWORD,
        rabbitmq_url=PROD_RABBITMQ_URL,
        meili_key=PROD_MEILI_KEY,
    )

    assert app is not None
    assert hasattr(app, "routes")


# ---------------------------------------------------------------------------
# S12e — no-regresión: desarrollo con defaults arranca
# ---------------------------------------------------------------------------


def test_s12e_desarrollo_con_defaults_arranca(monkeypatch, tmp_path, default_env):
    monkeypatch.chdir(tmp_path)  # sin .env: los defaults de desarrollo aplican
    app = _build_app(monkeypatch, app_env=DEVELOPMENT)

    assert app is not None
    assert hasattr(app, "routes")
