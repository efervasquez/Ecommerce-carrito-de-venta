"""Pruebas de abuso S-10 (ronda 3 lote A) — S-16: superficie de información en producción.

Fuente de verdad: contratos/CONTRATO-R3A-S14-S12-S16-N01.md v1 + SECURITY-REPORT.md
S-16 (docs/OpenAPI/health públicos). En producción la documentación debe devolver
404 y el health público debe ser solo `{"status":"ok"}` sin detalle MySQL/RabbitMQ;
en desarrollo se conservan docs y health detallado (no-regresión).

Casos:
  S16a producción: GET /docs, /redoc, /api/v1/openapi.json -> 404
  S16b producción: GET /api/v1/health -> 200 {"status":"ok"} (sin detalle)
  S16c desarrollo: GET /docs -> 200 y /api/v1/health con detalle mysql/rabbitmq
"""

from __future__ import annotations

import uuid

import httpx
from httpx import ASGITransport
import pytest

STRONG_SECRET = "r3a-test-strong-secret-0123456789abcdef"
PRODUCTION = "production"
DEVELOPMENT = "development"

PROD_MYSQL_PASSWORD = "prod-secret-pass-0123456789"
PROD_RABBITMQ_URL = "amqp://produser:prodpass@rabbitmq:5672/"
PROD_MEILI_KEY = "prod-meili-key-0123456789"


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _build_app(monkeypatch, *, app_env: str):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    if app_env == PRODUCTION:
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("MYSQL_PASSWORD", PROD_MYSQL_PASSWORD)
        monkeypatch.setenv("RABBITMQ_URL", PROD_RABBITMQ_URL)
        monkeypatch.setenv("MEILISEARCH_API_KEY", PROD_MEILI_KEY)
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR).
        monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _client(app) -> httpx.AsyncClient:
    host = f"r3a-s16-{uuid.uuid4().hex}"
    transport = ASGITransport(app=app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


# ---------------------------------------------------------------------------
# S16a — docs/redoc/openapi 404 en producción
# ---------------------------------------------------------------------------


async def test_s16a_produccion_docs_redoc_openapi_devuelven_404(monkeypatch, default_env):
    app = _build_app(monkeypatch, app_env=PRODUCTION)
    async with _client(app) as client:
        for path in ("/docs", "/redoc", "/api/v1/openapi.json"):
            resp = await client.get(path)
            assert resp.status_code == 404, f"{path} -> {resp.status_code}: {resp.text[:200]}"


# ---------------------------------------------------------------------------
# S16b — health público mínimo en producción
# ---------------------------------------------------------------------------


async def test_s16b_produccion_health_publico_solo_status_ok(monkeypatch, default_env):
    app = _build_app(monkeypatch, app_env=PRODUCTION)
    async with _client(app) as client:
        resp = await client.get("/api/v1/health")
        assert resp.status_code == 200, resp.text
        body = resp.json()
        # Nombre no negociable: exactamente {"status":"ok"}, sin detalle.
        assert body == {"status": "ok"}, body


# ---------------------------------------------------------------------------
# S16c — no-regresión: desarrollo conserva docs y health detallado
# ---------------------------------------------------------------------------


async def test_s16c_desarrollo_conserva_docs_y_health_detallado(monkeypatch, default_env):
    app = _build_app(monkeypatch, app_env=DEVELOPMENT)
    async with _client(app) as client:
        docs = await client.get("/docs")
        assert docs.status_code == 200, docs.text

        health = await client.get("/api/v1/health")
        assert health.status_code == 200, health.text
        body = health.json()
        assert "mysql" in body, body
        assert "rabbitmq" in body, body
