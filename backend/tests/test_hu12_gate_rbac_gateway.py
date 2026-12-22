"""Pruebas unitarias de cobertura (gate §7 HU-12) para src/core/rbac.py y
src/modules/pagos/gateway.py.

Solo con mocks: sin MySQL, sin RabbitMQ ni red. Cubren los huecos del term-missing
del CI del PR #27: resolve_principal (JWT expirado/inválido, claims malformados,
usuario inexistente/suspendido, token_version revocado, debe_cambiar_password),
require_roles (403), create_payment_intent con clave real (éxito/fallo),
verify_webhook_signature (firma válida/inválida, tolerancia, production) y
parse_webhook_event. Fuente de verdad: contratos/CONTRATO-CIERRE-HU-12.md (v1.0).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import jwt
import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from src.config import get_settings
from src.core.rbac import (
    FORBIDDEN_DEFAULT,
    FORBIDDEN_PASSWORD_CHANGE_REQUIRED,
    TOKEN_EXPIRED,
    UNAUTHENTICATED,
    Principal,
    require_roles,
    resolve_principal,
)
from src.modules.auth.models import Usuario
from src.modules.auth.security import utcnow
from src.modules.pagos import gateway
from src.modules.pagos.gateway import (
    StripeGatewayError,
    TEST_WEBHOOK_SECRET,
    create_payment_intent,
    parse_webhook_event,
    verify_webhook_signature,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


HS_ALGO = "HS256"

# S-01/A7 (decisión humana, OPCIÓN A): JWT_SECRET ya no tiene default y debe ser
# >=32 bytes, provisto por el entorno (.env local / JWT_SECRET de CI). Las pruebas
# de resolve_principal/require_roles firman con el secreto efectivo del entorno de
# pruebas; el valor histórico público ya no es un secreto válido.
_TEST_SECRET = get_settings().jwt_secret


def _creds(token: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


def _token(sub="5", tv=1, **extra) -> str:
    payload = {"sub": sub, "rol": "admin", "scopes": ["admin"], "tv": tv}
    payload.update(extra)
    return jwt.encode(payload, _TEST_SECRET, algorithm=HS_ALGO)


def _expired_token() -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "5",
        "rol": "admin",
        "scopes": ["admin"],
        "tv": 1,
        "iat": now - timedelta(hours=2),
        "exp": now - timedelta(hours=1),
    }
    return jwt.encode(payload, _TEST_SECRET, algorithm=HS_ALGO)


def _usuario(
    id: int = 5,
    *,
    rol: str = "admin",
    estado: str = "activo",
    debe_cambiar_password: bool = False,
    token_version: int = 1,
) -> Usuario:
    u = Usuario()
    u.id = id
    u.email = "admin@ejemplo.com"
    u.rol = rol
    u.estado = estado
    u.debe_cambiar_password = debe_cambiar_password
    u.token_version = token_version
    u.creado_en = utcnow()
    return u


def _session(usuario: Usuario | None) -> MagicMock:
    session = MagicMock()
    session.get = AsyncMock(return_value=usuario)
    return session


def _request() -> MagicMock:
    """Request mock sin cookie access_token: la auth se resuelve por Bearer (S-13)."""
    request = MagicMock()
    request.cookies = {}
    request.method = "GET"
    return request


async def _raises_401(token: str, usuario=None, **kwargs) -> HTTPException:
    with pytest.raises(HTTPException) as exc:
        await resolve_principal(_request(), _creds(token), _session(usuario), **kwargs)
    assert exc.value.status_code in (401, 403)
    return exc.value


# ---------------------------------------------------------------------------
# resolve_principal — claims malformados (líneas 72-85)
# ---------------------------------------------------------------------------


async def test_resolve_principal_token_expirado_401():
    exc = await _raises_401(_expired_token())
    assert exc.detail == TOKEN_EXPIRED


async def test_resolve_principal_token_basura_401():
    exc = await _raises_401("no-es-un-jwt")
    assert exc.detail == UNAUTHENTICATED


async def test_resolve_principal_sin_credential_401():
    with pytest.raises(HTTPException) as exc:
        await resolve_principal(_request(), None, _session(None))

    assert exc.value.status_code == 401
    assert exc.value.detail == UNAUTHENTICATED


@pytest.mark.parametrize(
    "token",
    [
        jwt.encode(
            {"rol": "admin", "scopes": ["admin"], "tv": 1},
            _TEST_SECRET,
            algorithm=HS_ALGO,
        ),  # sin sub
        jwt.encode(
            {"sub": "5", "rol": "admin", "scopes": ["admin"]},
            _TEST_SECRET,
            algorithm=HS_ALGO,
        ),  # sin tv
        jwt.encode(
            {"sub": "5", "rol": "admin", "scopes": ["admin"], "tv": True},
            _TEST_SECRET,
            algorithm=HS_ALGO,
        ),  # tv booleano
    ],
)
async def test_resolve_principal_claims_ausentes_o_booleanos_401(token):
    exc = await _raises_401(token)
    assert exc.detail == UNAUTHENTICATED


@pytest.mark.parametrize(
    "token",
    [
        _token(sub="abc"),  # sub no numérico
        _token(tv="xyz"),  # tv no numérico
    ],
)
async def test_resolve_principal_claims_no_convertibles_401(token):
    exc = await _raises_401(token)
    assert exc.detail == UNAUTHENTICATED


# ---------------------------------------------------------------------------
# resolve_principal — revalidación contra MySQL (líneas 88-106)
# ---------------------------------------------------------------------------


async def test_resolve_principal_usuario_inexistente_401():
    exc = await _raises_401(_token(), usuario=None)
    assert exc.detail == UNAUTHENTICATED


async def test_resolve_principal_usuario_suspendido_401():
    exc = await _raises_401(_token(), usuario=_usuario(estado="suspendido"))
    assert exc.detail == UNAUTHENTICATED


async def test_resolve_principal_token_version_revocado_401():
    """S-05: el tv del JWT debe coincidir con el vigente en MySQL."""
    exc = await _raises_401(_token(tv=1), usuario=_usuario(token_version=2))
    assert exc.detail == UNAUTHENTICATED


async def test_resolve_principal_debe_cambiar_password_403():
    exc = await _raises_401(
        _token(),
        usuario=_usuario(debe_cambiar_password=True),
    )
    assert exc.status_code == 403
    assert exc.detail == FORBIDDEN_PASSWORD_CHANGE_REQUIRED


async def test_resolve_principal_permite_cambio_pendiente_si_se_autoriza():
    principal = await resolve_principal(
        _request(),
        _creds(_token()),
        _session(_usuario(debe_cambiar_password=True)),
        allow_password_change_pending=True,
    )

    assert isinstance(principal, Principal)
    assert principal.usuario_id == 5
    assert principal.rol == "admin"
    assert principal.debe_cambiar_password is True
    assert principal.token_version == 1


async def test_resolve_principal_camino_feliz():
    principal = await resolve_principal(_request(), _creds(_token()), _session(_usuario()))

    assert principal.usuario_id == 5
    assert principal.email == "admin@ejemplo.com"
    assert principal.estado == "activo"


# ---------------------------------------------------------------------------
# require_roles (líneas 145-146): rol no autorizado → 403
# ---------------------------------------------------------------------------


async def test_require_roles_rol_no_permitido_403():
    dependency = require_roles("admin")

    with pytest.raises(HTTPException) as exc:
        await dependency(_request(), _creds(_token()), _session(_usuario(rol="motorizado")))

    assert exc.value.status_code == 403
    assert exc.value.detail == FORBIDDEN_DEFAULT


async def test_require_roles_rol_permitido_ok():
    dependency = require_roles("admin", "supervisor")

    principal = await dependency(_request(), _creds(_token()), _session(_usuario(rol="supervisor")))

    assert principal.rol == "supervisor"


async def test_require_roles_detalle_custom():
    dependency = require_roles("admin", forbidden_detail="Solo admins.")

    with pytest.raises(HTTPException) as exc:
        await dependency(_request(), _creds(_token()), _session(_usuario(rol="operador")))

    assert exc.value.detail == "Solo admins."


# ---------------------------------------------------------------------------
# create_payment_intent (líneas 62-87): API de Stripe con clave real
# ---------------------------------------------------------------------------


class _FakeResponse:
    def __init__(self, body: dict, status_code: int = 200):
        self._body = body
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise gateway.httpx.HTTPStatusError(
                "error", request=MagicMock(), response=MagicMock(status_code=self.status_code)
            )

    def json(self):
        return self._body


class _FakeClient:
    def __init__(self, response: _FakeResponse | None = None, error: Exception | None = None):
        self._response = response
        self._error = error
        self.calls = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, url, **kwargs):
        self.calls.append((url, kwargs))
        if self._error is not None:
            raise self._error
        return self._response


@pytest.fixture
def stripe_settings(monkeypatch):
    settings = SimpleNamespace(
        app_env="test",
        stripe_secret_key="sk_test_123",
        stripe_webhook_secret="whsec_test",
        # S-04: el fallback whsec_test ahora exige la bandera explícita SANDBOX_PAGOS.
        sandbox_pagos=True,
        stripe_api_url="https://api.stripe.com/v1",
        checkout_prorroga_seconds=600,
        pedido_secuencia_base=10000,
        frontend_base_url="https://localhost:5173",
    )
    monkeypatch.setattr("src.modules.pagos.gateway.get_settings", lambda: settings)
    return settings


async def test_create_payment_intent_con_clave_real_exito(stripe_settings, monkeypatch):
    fake = _FakeClient(_FakeResponse({"id": "pi_real_1", "client_secret": "sec_1"}))
    monkeypatch.setattr(gateway.httpx, "AsyncClient", lambda **kwargs: fake)

    intent = await create_payment_intent(carrito_id=7, intento=2, monto=57.5, moneda="PEN")

    assert intent.payment_intent_id == "pi_real_1"
    assert intent.client_secret == "sec_1"
    url, kwargs = fake.calls[0]
    assert url.endswith("/payment_intents")
    assert kwargs["headers"]["Idempotency-Key"] == "pedido-7-2"
    assert kwargs["data"]["amount"] == "5750"
    assert kwargs["data"]["currency"] == "pen"


async def test_create_payment_intent_fallo_http_lanza_gateway_error(stripe_settings, monkeypatch):
    fake = _FakeClient(error=gateway.httpx.ConnectError("sin red"))
    monkeypatch.setattr(gateway.httpx, "AsyncClient", lambda **kwargs: fake)

    with pytest.raises(StripeGatewayError):
        await create_payment_intent(carrito_id=1, intento=1, monto=10.0)


async def test_create_payment_intent_respuesta_sin_id_lanza_gateway_error(
    stripe_settings, monkeypatch
):
    fake = _FakeClient(_FakeResponse({}))  # sin "id" → KeyError
    monkeypatch.setattr(gateway.httpx, "AsyncClient", lambda **kwargs: fake)

    with pytest.raises(StripeGatewayError):
        await create_payment_intent(carrito_id=1, intento=1, monto=10.0)


# ---------------------------------------------------------------------------
# verify_webhook_signature (líneas 92-121)
# ---------------------------------------------------------------------------


def _sign(secret: str, timestamp: int, payload: bytes) -> str:
    signed = f"{timestamp}.".encode() + payload
    digest = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={digest}"


def test_firma_sin_header_retorna_false():
    assert verify_webhook_signature(b"{}", None) is False
    assert verify_webhook_signature(b"{}", "") is False


def test_firma_valida_con_secret_de_prueba(stripe_settings):
    payload = json.dumps({"type": "payment_intent.succeeded"}).encode()
    header = _sign(TEST_WEBHOOK_SECRET, int(time.time()), payload)

    assert verify_webhook_signature(payload, header) is True


def test_firma_invalida_retorna_false(stripe_settings):
    payload = b'{"type":"x"}'
    header = _sign("whsec_otra_clave", int(time.time()), payload)

    assert verify_webhook_signature(payload, header) is False


def test_firma_sin_partes_v1_o_sin_timestamp_retorna_false(stripe_settings):
    assert verify_webhook_signature(b"{}", "t=123") is False
    assert verify_webhook_signature(b"{}", "v1=abc") is False


def test_firma_timestamp_invalido_retorna_false(stripe_settings):
    assert verify_webhook_signature(b"{}", "t=no-numero,v1=abc") is False


def test_firma_fuera_de_tolerancia_5min_retorna_false(stripe_settings):
    payload = b"{}"
    viejo = int(time.time()) - 3600
    header = _sign(TEST_WEBHOOK_SECRET, viejo, payload)

    assert verify_webhook_signature(payload, header) is False


def test_secret_vacio_en_produccion_retorna_false(stripe_settings):
    stripe_settings.stripe_webhook_secret = ""
    stripe_settings.app_env = "production"

    assert verify_webhook_signature(b"{}", "t=1,v1=abc") is False


def test_secret_vacio_en_no_produccion_usa_secret_de_prueba(stripe_settings):
    stripe_settings.stripe_webhook_secret = ""
    stripe_settings.app_env = "test"
    payload = b"{}"
    header = _sign(TEST_WEBHOOK_SECRET, int(time.time()), payload)

    assert verify_webhook_signature(payload, header) is True


def test_header_con_partes_sin_ignoradas(stripe_settings):
    payload = b"{}"
    header = "basura," + _sign(TEST_WEBHOOK_SECRET, int(time.time()), payload)

    assert verify_webhook_signature(payload, header) is True


# ---------------------------------------------------------------------------
# parse_webhook_event (líneas 126-129)
# ---------------------------------------------------------------------------


def test_parse_webhook_event_json_invalido_lanza_value_error():
    with pytest.raises(ValueError):
        parse_webhook_event(b"no-json")


def test_parse_webhook_event_no_es_objeto_lanza_value_error():
    with pytest.raises(ValueError):
        parse_webhook_event(b'[1, 2, 3]')


def test_parse_webhook_event_objeto_valido():
    event = {"type": "payment_intent.succeeded", "data": {"object": {"id": "pi_1"}}}

    assert parse_webhook_event(json.dumps(event).encode()) == event
