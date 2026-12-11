"""Pruebas de caracterizacion para KAN-14 (aislamiento de get_settings y ejecucion pytest).

Fuente de verdad: `contratos/CONTRATO-KAN-14.md` (v1, aprobado 2026-12-03).

Fotografian el comportamiento observable actual en "Comportamiento que no cambia"
antes del refactor del DEV, de modo que todas pasen en verde hoy y sigan pasando
tras el refactor. No modifican ni leen `backend/src/**` directamente fuera de
las interfaces observables listadas en el contrato.
"""

import json
import logging
import os
import subprocess
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

try:
    from pydantic_settings import BaseSettings
except ImportError:  # pragma: no cover
    from pydantic import BaseSettings


BACKEND_DIR = Path(__file__).resolve().parent.parent


def _health_patches(mysql_ok: bool = True, rabbitmq_ok: bool = True):
    return [
        patch(
            "src.modules.health.repository.HealthRepository.check_mysql",
            new_callable=AsyncMock,
            return_value=mysql_ok,
        ),
        patch(
            "src.modules.health.service.HealthService.check_mysql",
            new_callable=AsyncMock,
            return_value=mysql_ok,
        ),
        patch(
            "src.core.database.check_database_connection",
            new_callable=AsyncMock,
            return_value=mysql_ok,
        ),
        patch(
            "src.modules.health.repository.HealthRepository.check_rabbitmq",
            new_callable=AsyncMock,
            return_value=rabbitmq_ok,
        ),
        patch(
            "src.modules.health.service.HealthService.check_rabbitmq",
            new_callable=AsyncMock,
            return_value=rabbitmq_ok,
        ),
        patch(
            "src.core.broker.check_broker_connection",
            new_callable=AsyncMock,
            return_value=rabbitmq_ok,
        ),
    ]


def test_settings_hereda_de_base_settings_y_carga_variables_de_entorno(monkeypatch):
    """Settings hereda de BaseSettings y refleja variables de entorno inyectadas."""
    injected = {
        "APP_ENV": "testing",
        "MYSQL_HOST": "127.0.0.1",
        "MYSQL_PORT": "3307",
        "MYSQL_USER": "char_user",
        "MYSQL_PASSWORD": "char_password",
        "MYSQL_DB": "char_db",
        "RABBITMQ_URL": "amqp://guest:guest@localhost:5672/",
        "LOG_LEVEL": "INFO",
        "CORS_ORIGINS": "http://localhost:5173",
    }
    for key, value in injected.items():
        monkeypatch.setenv(key, value)

    from src.config import Settings

    settings = Settings()
    assert isinstance(settings, BaseSettings)
    assert settings.app_env == "testing"
    assert settings.mysql_host == "127.0.0.1"
    assert int(settings.mysql_port) == 3307
    assert settings.mysql_user == "char_user"
    assert settings.mysql_db == "char_db"
    assert settings.log_level == "INFO"
    assert "localhost:5672" in str(settings.rabbitmq_url)


def test_settings_override_dinamico_en_instancia_nueva(monkeypatch):
    """Al cambiar LOG_LEVEL con monkeypatch, Settings() refleja el nuevo valor."""
    from src.config import Settings

    monkeypatch.setenv("LOG_LEVEL", "WARNING")
    assert Settings().log_level == "WARNING"

    monkeypatch.setenv("LOG_LEVEL", "ERROR")
    assert Settings().log_level == "ERROR"


def test_get_settings_carga_desde_entorno_y_cachea_en_proceso_limpio():
    """En un proceso limpio, get_settings() lee el entorno y cachea llamadas sucesivas."""
    env = os.environ.copy()
    env["MYSQL_HOST"] = "127.0.0.1"
    env["MYSQL_PORT"] = "3306"
    env["MYSQL_USER"] = "clean_user"
    env["MYSQL_PASSWORD"] = "clean_pass"
    env["MYSQL_DB"] = "clean_db"
    env["RABBITMQ_URL"] = "amqp://guest:guest@clean-broker:5672/"
    env["LOG_LEVEL"] = "WARNING"
    env["ENVIRONMENT"] = "testing"

    script = (
        "import json; "
        "from src.config import Settings, get_settings; "
        "s1 = get_settings(); "
        "s2 = get_settings(); "
        "print(json.dumps({"
        "'same_instance': s1 is s2, "
        "'is_settings': isinstance(s1, Settings), "
        "'mysql_host': s1.mysql_host, "
        "'log_level': s1.log_level, "
        "'rabbitmq_url': str(s1.rabbitmq_url)"
        "}))"
    )
    completed = subprocess.run(
        [sys.executable, "-c", script],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=True,
        timeout=15,
    )
    payload = json.loads(completed.stdout.strip().splitlines()[-1])
    assert payload["same_instance"] is True
    assert payload["is_settings"] is True
    assert payload["mysql_host"] == "127.0.0.1"
    assert payload["log_level"] == "WARNING"
    assert "clean-broker:5672" in payload["rabbitmq_url"]


def test_get_settings_devuelve_instancia_cacheada_en_llamadas_consecutivas(default_env):
    """Llamadas sucesivas a get_settings() sin cambio de entorno devuelven la misma instancia."""
    from src.config import Settings, get_settings

    first = get_settings()
    second = get_settings()
    assert isinstance(first, BaseSettings)
    assert isinstance(first, Settings)
    assert first is second


def test_database_engine_y_sessionmaker_interfaz_observable(default_env):
    """get_engine() y get_sessionmaker() devuelven AsyncEngine y async_sessionmaker."""
    from src.core.database import get_engine, get_sessionmaker

    engine = get_engine()
    sessionmaker_obj = get_sessionmaker()
    assert isinstance(engine, AsyncEngine)
    assert isinstance(sessionmaker_obj, async_sessionmaker)


@pytest.mark.asyncio
async def test_health_endpoint_ok_y_degradado_caracterizacion(async_client):
    """GET /api/v1/health responde 200 con payload exacto y 503 cuando falla MySQL."""
    ok_patches = _health_patches(mysql_ok=True, rabbitmq_ok=True)
    for p in ok_patches:
        try:
            p.start()
        except (AttributeError, ModuleNotFoundError):
            pass
    try:
        response = await async_client.get("/api/v1/health")
        assert response.status_code == 200
        assert response.json() == {
            "status": "ok",
            "mysql": "connected",
            "rabbitmq": "connected",
        }
    finally:
        for p in ok_patches:
            try:
                p.stop()
            except RuntimeError:
                pass

    fail_patches = _health_patches(mysql_ok=False, rabbitmq_ok=True)
    for p in fail_patches:
        try:
            p.start()
        except (AttributeError, ModuleNotFoundError):
            pass
    try:
        response = await async_client.get("/api/v1/health")
        assert response.status_code == 503
        data = response.json()
        assert data.get("status") != "ok"
        assert data.get("mysql") != "connected"
    finally:
        for p in fail_patches:
            try:
                p.stop()
            except RuntimeError:
                pass


@pytest.mark.asyncio
async def test_logging_correlation_id_caracterizacion(async_client):
    """Middleware genera UUID en X-Correlation-ID si falta y propaga el enviado."""
    patches = _health_patches(mysql_ok=True, rabbitmq_ok=True)
    for p in patches:
        try:
            p.start()
        except (AttributeError, ModuleNotFoundError):
            pass
    try:
        resp_auto = await async_client.get("/api/v1/health")
        assert resp_auto.status_code == 200
        auto_cid = resp_auto.headers.get("X-Correlation-ID") or resp_auto.headers.get("x-correlation-id")
        assert auto_cid is not None and len(auto_cid) > 0
        uuid_obj = uuid.UUID(auto_cid)
        assert str(uuid_obj) == auto_cid

        custom_cid = "kan14-char-trace-001"
        resp_prop = await async_client.get("/api/v1/health", headers={"X-Correlation-ID": custom_cid})
        assert resp_prop.status_code == 200
        prop_cid = resp_prop.headers.get("X-Correlation-ID") or resp_prop.headers.get("x-correlation-id")
        assert prop_cid == custom_cid
    finally:
        for p in patches:
            try:
                p.stop()
            except RuntimeError:
                pass


def test_json_formatter_estructura_y_no_filtra_secretos():
    """El formateador JSON incluye correlation_id, nivel y mensaje sin filtrar secretos."""
    import src.core.logging as log_module

    formatter_cls = None
    for attr_name in ["JSONFormatter", "JsonFormatter", "StructuredJsonFormatter"]:
        if hasattr(log_module, attr_name):
            formatter_cls = getattr(log_module, attr_name)
            break

    assert formatter_cls is not None, "Formateador JSON no encontrado en src.core.logging"
    formatter = formatter_cls()

    record = logging.LogRecord(
        name="kan14_char_logger",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Characterization logging check",
        args=(),
        exc_info=None,
    )
    record.correlation_id = "kan14-cid-42"
    record.password = "SuperSecretPassword999"
    record.credit_card = "4111111111111111"

    formatted = formatter.format(record)
    parsed = json.loads(formatted)
    assert isinstance(parsed, dict)
    assert parsed.get("correlation_id", parsed.get("correlationId")) == "kan14-cid-42"
    assert any(k in parsed for k in ["level", "levelname", "severity"])
    assert any(k in parsed for k in ["message", "msg"])
    assert "SuperSecretPassword999" not in formatted
    assert "4111111111111111" not in formatted
