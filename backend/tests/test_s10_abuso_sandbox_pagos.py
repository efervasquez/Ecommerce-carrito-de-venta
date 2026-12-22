"""Pruebas de abuso S-10 (ronda 1) — S-04: bandera explícita SANDBOX_PAGOS.

Fuente de verdad: SECURITY-REPORT.md (pase 2, 11/12/2026), S-04 — verificación
sugerida (línea 135): "en APP_ENV=development sin bandera, sandbox-confirmar
devuelve 403; webhook whsec_test rechazado sin bandera" y remediation (línea
134): exigir bandera explícita `SANDBOX_PAGOS=true` además del entorno para el
endpoint y el fallback `whsec_test`.

Decisión del LEAD para esta ronda: B1 se verifica con **403 textual**
(SECURITY-REPORT.md:135). Para el webhook (B4/B5) la spec solo dice
"rechazado"/"aceptado", así que se aserta sobre el **efecto** (el pago no se
confirma / se confirma), sin inventar código HTTP.

Escritas de caja negra contra la interfaz HTTP observable
(`POST /api/v1/pagos/{id}/sandbox-confirmar`, `POST /api/v1/pagos/webhook`,
`GET /api/v1/pagos/{id}`) sin inspeccionar el código del fix del DEV.

Casos:
  B0 nombre no negociable: secreto de prueba del webhook == "whsec_test"
  B1 sandbox-confirmar sin bandera en development -> 403 y el pago no cambia
  B2 sandbox-confirmar con bandera (SANDBOX_PAGOS=true) + development -> funciona
  B3 con bandera en APP_ENV=production -> 403 (Guard KAN-33 conservado)
  B4 webhook firmado con whsec_test SIN bandera -> el pago NO se confirma (efecto)
  B5 webhook firmado con whsec_test CON bandera + development -> se confirma (efecto)
  B6 con bandera, prefijo distinto de pi_test_ -> 400 (no-regresión KAN-33)
"""

from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
import re
import time
import uuid

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

os.environ.setdefault("APP_ENV", "development")

LOGIN_URL = "/api/v1/auth/login"
CATALOG_URL = "/api/v1/catalogo/buscar"
CART_URL = "/api/v1/carrito"
CART_ITEMS_URL = "/api/v1/carrito/items"
CHECKOUT_URL = "/api/v1/checkout"
PAGOS_URL = "/api/v1/pagos"

TEST_PASSWORD = "S10AbusoPassword123!"
EMAIL_PREFIX = "s10."
ORDER_NUMBER_RE = re.compile(r"^BL-\d+$")

# Secreto fuerte fijo para esta suite: todas las apps de este archivo lo llevan
# explícito para no depender de A7 (JWT_SECRET en development sin variable),
# que está PENDIENTE DE DECISIÓN HUMANA.
STRONG_SECRET = "s10-test-strong-secret-0123456789abcdef"

# S-04 (R3D): claves Stripe válidas (sin placeholder REEMPLAZAR) para el arranque
# en producción de las pruebas que lo necesitan.
VALID_STRIPE_SECRET_KEY = "r3d-valid-stripe-secret-key-0123456789"
VALID_STRIPE_WEBHOOK_SECRET = "r3d-valid-webhook-secret-0123456789"

_SANDBOX_CONFIRM_URL = "/api/v1/pagos/{pi}/sandbox-confirmar"
_WEBHOOK_URL = f"{PAGOS_URL}/webhook"


def _sandbox_confirm_url(payment_intent_id: str) -> str:
    return _SANDBOX_CONFIRM_URL.format(pi=payment_intent_id)


# ---------------------------------------------------------------------------
# Helpers de infraestructura (patrón KAN-33, DB de pruebas)
# ---------------------------------------------------------------------------


def _db_connect():
    return pymysql.connect(
        host=os.environ.get("MYSQL_HOST", "127.0.0.1"),
        port=int(os.environ.get("MYSQL_PORT", "3306")),
        user=os.environ.get("MYSQL_USER", "test_user"),
        password=os.environ.get("MYSQL_PASSWORD", "test_password"),
        database=os.environ.get("MYSQL_DB", "test_botica"),
        autocommit=True,
    )


def _hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _insert_active_user(email: str, rol: str = "cliente") -> int:
    pw_hash = _hash_password(TEST_PASSWORD)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios (email, password_hash, rol, estado, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (email, pw_hash, rol, "activo", now),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _cleanup_s10_records() -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute("SELECT id FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            user_ids = [row[0] for row in cur.fetchall()]
            if user_ids:
                placeholders = ",".join(["%s"] * len(user_ids))
                cur.execute(
                    f"DELETE h FROM pedido_estado_historial h "
                    f"JOIN pedidos p ON p.id = h.pedido_id "
                    f"WHERE p.usuario_id IN ({placeholders})",
                    user_ids,
                )
                cur.execute(
                    f"DELETE pi FROM pedido_items pi "
                    f"JOIN pedidos p ON p.id = pi.pedido_id "
                    f"WHERE p.usuario_id IN ({placeholders})",
                    user_ids,
                )
                cur.execute(f"DELETE FROM pedidos WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(f"DELETE FROM pagos WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(
                    f"DELETE ci FROM carrito_items ci "
                    f"JOIN carritos c ON c.id = ci.carrito_id "
                    f"JOIN sesiones s ON s.id = c.sesion_id "
                    f"WHERE s.usuario_id IN ({placeholders})",
                    user_ids,
                )
                cur.execute(
                    f"DELETE c FROM carritos c "
                    f"JOIN sesiones s ON s.id = c.sesion_id "
                    f"WHERE s.usuario_id IN ({placeholders})",
                    user_ids,
                )
                cur.execute(f"DELETE FROM sesiones WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(f"DELETE FROM usuarios WHERE id IN ({placeholders})", user_ids)
            cur.execute("DELETE FROM inventario_stock")
            cur.execute("SET FOREIGN_KEY_CHECKS=1")
    finally:
        conn.close()


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _build_app(
    monkeypatch,
    *,
    app_env: str = "development",
    sandbox_pagos: bool | None = False,
    stripe_secret_key: str = "sk_test_REEMPLAZAR",
):
    """Construye la app con las condiciones de la spec.

    sandbox_pagos: None -> bandera AUSENTE; True/False -> SANDBOX_PAGOS=true/false.
    """
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("STRIPE_SECRET_KEY", stripe_secret_key)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    if app_env == "production":
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("RABBITMQ_URL", "amqp://prod:prod@rabbitmq:5672/")
        monkeypatch.setenv("MEILISEARCH_API_KEY", "prod-test-key-0123456789")
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR);
        # se fijan para que B3 siga midiendo el guard de entorno, no el de arranque.
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", VALID_STRIPE_WEBHOOK_SECRET)
    else:
        monkeypatch.delenv("STRIPE_WEBHOOK_SECRET", raising=False)  # fuerza el fallback
    if sandbox_pagos is None:
        monkeypatch.delenv("SANDBOX_PAGOS", raising=False)
    else:
        monkeypatch.setenv("SANDBOX_PAGOS", "true" if sandbox_pagos else "false")
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _make_async_client(fastapi_app) -> httpx.AsyncClient:
    host = f"s10-{uuid.uuid4().hex}"
    transport = ASGITransport(app=fastapi_app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


async def _create_auth_headers(client: httpx.AsyncClient) -> dict[str, str]:
    email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@ejemplo.com"
    _insert_active_user(email=email, rol="cliente")
    resp = await client.post(LOGIN_URL, json={"email": email, "password": TEST_PASSWORD})
    assert resp.status_code == 200, f"Login falló para {email}: {resp.text}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def _start_authenticated_checkout(
    client: httpx.AsyncClient,
) -> tuple[dict[str, str], dict, int]:
    """Usuario activo + producto del seed + checkout que abre un pi_test_ (sin RabbitMQ)."""
    headers = await _create_auth_headers(client)

    catalog = await client.get(CATALOG_URL, params={"q": "", "limit": 5})
    assert catalog.status_code == 200, catalog.text
    items = catalog.json().get("items", [])
    assert items, "El seed del catálogo debe exponer al menos un producto"
    product_id = items[0]["id"]

    added = await client.post(
        CART_ITEMS_URL,
        json={"producto_id": product_id, "cantidad": 1},
        headers=headers,
    )
    assert added.status_code == 200, added.text

    checkout = await client.post(
        CHECKOUT_URL,
        json={"metodo_entrega": "retiro"},
        headers=headers,
    )
    assert checkout.status_code == 200, checkout.text
    checkout_body = checkout.json()
    assert checkout_body["payment_intent_id"].startswith("pi_test_"), checkout_body
    return headers, checkout_body, product_id


def _sign_whsec_test(payload: bytes, timestamp: int | None = None) -> str:
    """Firma Stripe-Signature con whsec_test (formato t=<ts>,v1=<hmac_sha256>)."""
    from src.modules.pagos.gateway import TEST_WEBHOOK_SECRET

    ts = int(time.time()) if timestamp is None else timestamp
    signed = f"{ts}.".encode() + payload
    digest = hmac.new(TEST_WEBHOOK_SECRET.encode(), signed, hashlib.sha256).hexdigest()
    return f"t={ts},v1={digest}"


def _succeeded_event(pi: str, amount: int, currency: str = "pen") -> bytes:
    """Evento payment_intent.succeeded con amount/currency (S-04 R3D fail-closed).

    El webhook real de Stripe siempre trae amount (centavos) y currency; sin ellos
    el pago no se confirma (contrato R3D D1/D3), así que el fixture debe incluirlos
    para que estas pruebas sigan midiendo lo que dicen medir (bandera SANDBOX_PAGOS).
    """
    event = {
        "type": "payment_intent.succeeded",
        "data": {
            "object": {
                "id": pi,
                "object": "payment_intent",
                "amount": amount,
                "currency": currency,
                "status": "succeeded",
                "metadata": {},
            }
        },
    }
    return json.dumps(event).encode("utf-8")


def _centavos(monto: float) -> int:
    """amount de Stripe en centavos == round(monto × 100) (contrato R3D)."""
    return int(round(float(monto) * 100))


@pytest.fixture(autouse=True)
def isolated_s10_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_REEMPLAZAR")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.delenv("SANDBOX_PAGOS", raising=False)
    _clear_settings_cache()
    _cleanup_s10_records()
    yield
    _cleanup_s10_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# B0: nombre no negociable (SECURITY-REPORT.md S-04: "whsec_test")
# ---------------------------------------------------------------------------


def test_b0_secreto_de_prueba_del_webhook_es_whsec_test():
    from src.modules.pagos.gateway import TEST_WEBHOOK_SECRET

    assert TEST_WEBHOOK_SECRET == "whsec_test"


# ---------------------------------------------------------------------------
# B1: sandbox-confirmar sin bandera -> 403 (SECURITY-REPORT.md:135)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("flag", [None, False], ids=["bandera_ausente", "bandera_false"])
async def test_b1_sandbox_confirmar_sin_bandera_retorna_403_y_no_confirma(
    monkeypatch, flag
):
    fastapi_app = _build_app(monkeypatch, sandbox_pagos=flag)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout, _ = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        resp = await client.post(
            _sandbox_confirm_url(pi),
            json={"resultado": "succeeded"},
            headers=headers,
        )
        # Código fijado por el LEAD desde SECURITY-REPORT.md:135 -> 403 textual.
        assert resp.status_code == 403, resp.text

        # Efecto: el pago no cambió (sin confirmar, sin pedido).
        status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
        assert status.status_code == 200, status.text
        body = status.json()
        assert body["estado"] == "procesando", body
        assert body["pedido"] is None, body


# ---------------------------------------------------------------------------
# B2: con bandera en development funciona (KAN-33 conservado)
# ---------------------------------------------------------------------------


async def test_b2_sandbox_confirmar_con_bandera_en_development_funciona(monkeypatch):
    fastapi_app = _build_app(monkeypatch, sandbox_pagos=True)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout, _ = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        resp = await client.post(
            _sandbox_confirm_url(pi),
            json={"resultado": "succeeded"},
            headers=headers,
        )
        assert resp.status_code == 200, resp.text
        assert resp.json() == {
            "recibido": True,
            "procesado": True,
            "estado": "confirmado",
        }

        status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
        body = status.json()
        assert body["estado"] == "confirmado", body
        assert body["pedido"] is not None, body
        assert ORDER_NUMBER_RE.match(body["pedido"]["numero"]), body


# ---------------------------------------------------------------------------
# B3: con bandera en producción sigue bloqueado (Guard KAN-33 conservado)
# ---------------------------------------------------------------------------


async def test_b3_sandbox_confirmar_con_bandera_en_produccion_retorna_403(monkeypatch):
    # Crear el pago en desarrollo con la bandera activa.
    dev_app = _build_app(monkeypatch, sandbox_pagos=True)
    async with _make_async_client(dev_app) as dev_client:
        headers, checkout, _ = await _start_authenticated_checkout(dev_client)
        pi = checkout["payment_intent_id"]

    # Invocar en producción (con bandera) -> sigue 403 (fail-closed por entorno).
    prod_app = _build_app(
        monkeypatch,
        app_env="production",
        sandbox_pagos=True,
        stripe_secret_key=VALID_STRIPE_SECRET_KEY,
    )
    async with _make_async_client(prod_app) as prod_client:
        resp = await prod_client.post(
            _sandbox_confirm_url(pi),
            json={"resultado": "succeeded"},
            headers=headers,
        )
        assert resp.status_code == 403, resp.text

        status = await prod_client.get(f"{PAGOS_URL}/{pi}", headers=headers)
        assert status.status_code == 200, status.text
        assert status.json()["estado"] == "procesando", status.text


# ---------------------------------------------------------------------------
# B4: webhook firmado con whsec_test SIN bandera -> el pago NO se confirma
#     (aserción sobre el efecto; la spec no fija código HTTP — decisión LEAD)
# ---------------------------------------------------------------------------


async def test_b4_webhook_whsec_test_sin_bandera_no_confirma_el_pago(monkeypatch):
    fastapi_app = _build_app(monkeypatch, sandbox_pagos=None)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout, _ = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        payload = _succeeded_event(pi, _centavos(checkout["monto"]))
        resp = await client.post(
            _WEBHOOK_URL,
            content=payload,
            headers={
                "Content-Type": "application/json",
                "Stripe-Signature": _sign_whsec_test(payload),
            },
        )
        # Efecto verificado (no se aserta status HTTP por decisión del LEAD):
        # el pago queda sin confirmar y sin pedido.
        status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
        assert status.status_code == 200, status.text
        body = status.json()
        assert body["estado"] == "procesando", f"webhook procesado sin bandera: {body}"
        assert body["pedido"] is None, body
        _ = resp  # el código HTTP no es asertado a propósito (spec: solo "rechazado")


# ---------------------------------------------------------------------------
# B5: webhook firmado con whsec_test CON bandera + development -> se confirma
#     (aserción sobre el efecto; la spec solo dice "aceptado")
# ---------------------------------------------------------------------------


async def test_b5_webhook_whsec_test_con_bandera_confirma_el_pago(monkeypatch):
    fastapi_app = _build_app(monkeypatch, sandbox_pagos=True)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout, _ = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        payload = _succeeded_event(pi, _centavos(checkout["monto"]))
        resp = await client.post(
            _WEBHOOK_URL,
            content=payload,
            headers={
                "Content-Type": "application/json",
                "Stripe-Signature": _sign_whsec_test(payload),
            },
        )
        # Efecto: el pago queda confirmado con su pedido (KAN-33 conservado).
        _ = resp
        status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
        assert status.status_code == 200, status.text
        body = status.json()
        assert body["estado"] == "confirmado", body
        assert body["pedido"] is not None, body


# ---------------------------------------------------------------------------
# B6: no-regresión KAN-33 — prefijo distinto de pi_test_ con bandera -> 400
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("invalid_pi", ["pi_live_123456", "custom_999"])
async def test_b6_prefijo_invalido_con_bandera_retorna_400(monkeypatch, invalid_pi: str):
    fastapi_app = _build_app(monkeypatch, sandbox_pagos=True)
    async with _make_async_client(fastapi_app) as client:
        headers = await _create_auth_headers(client)
        resp = await client.post(
            _sandbox_confirm_url(invalid_pi),
            json={"resultado": "succeeded"},
            headers=headers,
        )
        assert resp.status_code == 400, resp.text
