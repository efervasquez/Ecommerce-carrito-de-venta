"""Pruebas de abuso S-10 (ronda 3 lote D) — S-04 resto: amount/currency del webhook
y fail-closed de claves Stripe en producción.

Fuente de verdad: contratos/CONTRATO-R3D-S04-resto.md v1 (aprobado 22/12/2026,
decisión de autoridad FAIL-CLOSED para amount/currency).

Caja negra: la interfaz observable es HTTP (`POST /api/v1/pagos/webhook`) y el
arranque de la app (`create_app()` -> `Settings`). No se inspecciona el código del
fix del DEV.

Casos:
  D1 amount AUSENTE                          -> no confirma (200 {procesado:false})
  D2 amount NO coincide (menor/mayor)        -> no confirma (200 {procesado:false})
  D3 currency AUSENTE o distinta             -> no confirma (200 {procesado:false})
  D4 amount + currency coinciden             -> confirma (estado "confirmado")
  D5 no-regresión sandbox-confirmar          -> sigue funcionando
  D6 STRIPE_SECRET_KEY inválida en prod      -> arranque falla
  D7 STRIPE_WEBHOOK_SECRET inválida en prod  -> arranque falla
  D8 prod con claves reales                  -> arranca
  D9 dev con claves vacías                   -> arranca (no-regresión)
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
CART_ITEMS_URL = "/api/v1/carrito/items"
CHECKOUT_URL = "/api/v1/checkout"
PAGOS_URL = "/api/v1/pagos"
WEBHOOK_URL = f"{PAGOS_URL}/webhook"
SANDBOX_CONFIRM_URL = "/api/v1/pagos/{pi}/sandbox-confirmar"

TEST_PASSWORD = "S10AbusoPassword123!"
EMAIL_PREFIX = "s10d."
ORDER_NUMBER_RE = re.compile(r"^BL-\d+$")

STRONG_SECRET = "r3d-test-strong-secret-0123456789abcdef"

# Valores de producción que satisfacen S-12 (credenciales internas no-default).
PROD_MYSQL_PASSWORD = "prod-secret-pass-0123456789"
PROD_RABBITMQ_URL = "amqp://produser:prodpass@rabbitmq:5672/"
PROD_MEILI_KEY = "prod-meili-key-0123456789"

# Claves Stripe "reales" (sin el placeholder REEMPLAZAR) para el control D8.
VALID_STRIPE_SECRET_KEY = "r3d-valid-stripe-secret-key-0123456789"
VALID_STRIPE_WEBHOOK_SECRET = "r3d-valid-webhook-secret-0123456789"

_SENT = object()

# Credenciales de la DB de pruebas, capturadas antes de que cada test mute el entorno.
_DB_CONFIG: dict = {}


# ---------------------------------------------------------------------------
# Helpers de infraestructura (patrón KAN-33 / S-10, DB de pruebas)
# ---------------------------------------------------------------------------


def _db_connect():
    # Las pruebas de arranque (D6-D9) mutan MYSQL_PASSWORD vía monkeypatch para
    # satisfacer S-12; la limpieza debe usar SIEMPRE las credenciales de la DB de
    # pruebas capturadas al inicio del test (no el entorno mutado).
    cfg = _DB_CONFIG or {
        "host": os.environ.get("MYSQL_HOST", "127.0.0.1"),
        "port": int(os.environ.get("MYSQL_PORT", "3306")),
        "user": os.environ.get("MYSQL_USER", "test_user"),
        "password": os.environ.get("MYSQL_PASSWORD", "test_password"),
        "database": os.environ.get("MYSQL_DB", "test_botica"),
    }
    return pymysql.connect(autocommit=True, **cfg)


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


def _cleanup_s10d_records() -> None:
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


def _import_main_safely():
    import sys

    if "src.main" in sys.modules:
        return sys.modules["src.main"]

    saved = {
        key: os.environ.get(key) for key in ("APP_ENV", "JWT_SECRET", "GUEST_CART_SECRET")
    }
    os.environ["APP_ENV"] = "development"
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


def _build_http_app(
    monkeypatch,
    *,
    app_env: str = "development",
    sandbox_pagos: bool = True,
):
    """App para los casos de webhook: firma con el fallback whsec_test."""
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_REEMPLAZAR")
    monkeypatch.delenv("STRIPE_WEBHOOK_SECRET", raising=False)  # fuerza el fallback
    monkeypatch.setenv("SANDBOX_PAGOS", "true" if sandbox_pagos else "false")
    _clear_settings_cache()
    return _import_main_safely().create_app()


def _build_app_settings(
    monkeypatch,
    *,
    app_env: str,
    stripe_secret_key=_SENT,
    stripe_webhook_secret=_SENT,
):
    """App para los casos de arranque: atribuye la excepción a la variable probada."""
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    # S-12: credenciales internas válidas para que el fallo sea atribuible a Stripe.
    monkeypatch.setenv("MYSQL_PASSWORD", PROD_MYSQL_PASSWORD)
    monkeypatch.setenv("RABBITMQ_URL", PROD_RABBITMQ_URL)
    monkeypatch.setenv("MEILISEARCH_API_KEY", PROD_MEILI_KEY)

    for name, value in (
        ("STRIPE_SECRET_KEY", stripe_secret_key),
        ("STRIPE_WEBHOOK_SECRET", stripe_webhook_secret),
    ):
        if value is _SENT:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)

    _clear_settings_cache()
    return _import_main_safely().create_app()


def _make_async_client(fastapi_app) -> httpx.AsyncClient:
    host = f"s10d-{uuid.uuid4().hex}"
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
) -> tuple[dict[str, str], dict]:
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
    return headers, checkout_body


def _sign_whsec_test(payload: bytes, timestamp: int | None = None) -> str:
    """Firma Stripe-Signature con whsec_test (formato t=<ts>,v1=<hmac_sha256>)."""
    from src.modules.pagos.gateway import TEST_WEBHOOK_SECRET

    ts = int(time.time()) if timestamp is None else timestamp
    signed = f"{ts}.".encode() + payload
    digest = hmac.new(TEST_WEBHOOK_SECRET.encode(), signed, hashlib.sha256).hexdigest()
    return f"t={ts},v1={digest}"


def _centavos(monto: float) -> int:
    """amount de Stripe en centavos == round(monto × 100) (contrato R3D)."""
    return int(round(float(monto) * 100))


def _succeeded_event(
    payment_intent_id: str,
    *,
    amount=_SENT,
    currency=_SENT,
) -> bytes:
    """Evento payment_intent.succeeded; omite amount/currency cuando no se pasan."""
    objeto: dict = {
        "id": payment_intent_id,
        "object": "payment_intent",
        "status": "succeeded",
        "metadata": {},
    }
    if amount is not _SENT:
        objeto["amount"] = amount
    if currency is not _SENT:
        objeto["currency"] = currency
    event = {"type": "payment_intent.succeeded", "data": {"object": objeto}}
    return json.dumps(event).encode("utf-8")


async def _post_webhook(client: httpx.AsyncClient, payload: bytes) -> httpx.Response:
    return await client.post(
        WEBHOOK_URL,
        content=payload,
        headers={
            "Content-Type": "application/json",
            "Stripe-Signature": _sign_whsec_test(payload),
        },
    )


async def _estado_pago(client: httpx.AsyncClient, pi: str, headers: dict) -> dict:
    resp = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()


@pytest.fixture(autouse=True)
def isolated_s10d_env(default_env, monkeypatch):
    # Captura las credenciales reales de la DB de pruebas ANTES de que el test
    # mute MYSQL_PASSWORD (D6-D9 lo fijan a un valor de producción para S-12).
    _DB_CONFIG.clear()
    _DB_CONFIG.update(
        {
            "host": default_env.get("MYSQL_HOST", "127.0.0.1"),
            "port": int(default_env.get("MYSQL_PORT", "3306")),
            "user": default_env.get("MYSQL_USER", "test_user"),
            "password": default_env.get("MYSQL_PASSWORD", "test_password"),
            "database": default_env.get("MYSQL_DB", "test_botica"),
        }
    )
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()
    _cleanup_s10d_records()
    yield
    _cleanup_s10d_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# D1 — amount AUSENTE -> fail-closed (no confirma)
# ---------------------------------------------------------------------------


async def test_d1_amount_ausente_no_confirma(monkeypatch):
    fastapi_app = _build_http_app(monkeypatch)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        # Firma VÁLIDA y currency correcta: el único defecto es la ausencia de amount.
        payload = _succeeded_event(pi, currency="pen")
        resp = await _post_webhook(client, payload)

        assert resp.status_code == 200, resp.text
        assert resp.json() == {"recibido": True, "procesado": False}, resp.text

        body = await _estado_pago(client, pi, headers)
        assert body["estado"] == "procesando", body
        assert body["pedido"] is None, body


# ---------------------------------------------------------------------------
# D2 — amount NO coincide -> fail-closed (no confirma)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("delta", [-100, 100], ids=["un_pen_menos", "un_pen_mas"])
async def test_d2_amount_no_coincide_no_confirma(monkeypatch, delta: int):
    fastapi_app = _build_http_app(monkeypatch)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]
        amount_correcto = _centavos(checkout["monto"])

        payload = _succeeded_event(pi, amount=amount_correcto + delta, currency="pen")
        resp = await _post_webhook(client, payload)

        assert resp.status_code == 200, resp.text
        assert resp.json() == {"recibido": True, "procesado": False}, resp.text

        body = await _estado_pago(client, pi, headers)
        assert body["estado"] == "procesando", body
        assert body["pedido"] is None, body


# ---------------------------------------------------------------------------
# D3 — currency AUSENTE o distinta -> fail-closed (no confirma)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "currency",
    [_SENT, "usd"],
    ids=["currency_ausente", "currency_distinta"],
)
async def test_d3_currency_ausente_o_distinta_no_confirma(monkeypatch, currency):
    fastapi_app = _build_http_app(monkeypatch)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]
        amount_correcto = _centavos(checkout["monto"])

        payload = _succeeded_event(pi, amount=amount_correcto, currency=currency)
        resp = await _post_webhook(client, payload)

        assert resp.status_code == 200, resp.text
        assert resp.json() == {"recibido": True, "procesado": False}, resp.text

        body = await _estado_pago(client, pi, headers)
        assert body["estado"] == "procesando", body
        assert body["pedido"] is None, body


# ---------------------------------------------------------------------------
# D4 — amount y currency coinciden -> confirma (currency case-insensitive)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("currency", ["pen", "PEN"], ids=["minusculas", "mayusculas"])
async def test_d4_amount_y_currency_coinciden_confirma(monkeypatch, currency: str):
    fastapi_app = _build_http_app(monkeypatch)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]
        amount_correcto = _centavos(checkout["monto"])

        payload = _succeeded_event(pi, amount=amount_correcto, currency=currency)
        resp = await _post_webhook(client, payload)

        assert resp.status_code == 200, resp.text
        assert resp.json() == {"recibido": True, "procesado": True}, resp.text

        body = await _estado_pago(client, pi, headers)
        assert body["estado"] == "confirmado", body
        assert body["pedido"] is not None, body
        assert ORDER_NUMBER_RE.match(body["pedido"]["numero"]), body


# ---------------------------------------------------------------------------
# D5 — no-regresión: sandbox-confirmar sigue funcionando
# ---------------------------------------------------------------------------


async def test_d5_sandbox_confirmar_sigue_funcionando(monkeypatch):
    fastapi_app = _build_http_app(monkeypatch, sandbox_pagos=True)
    async with _make_async_client(fastapi_app) as client:
        headers, checkout = await _start_authenticated_checkout(client)
        pi = checkout["payment_intent_id"]

        resp = await client.post(
            SANDBOX_CONFIRM_URL.format(pi=pi),
            json={"resultado": "succeeded"},
            headers=headers,
        )
        assert resp.status_code == 200, resp.text
        assert resp.json() == {
            "recibido": True,
            "procesado": True,
            "estado": "confirmado",
        }, resp.text

        body = await _estado_pago(client, pi, headers)
        assert body["estado"] == "confirmado", body
        assert body["pedido"] is not None, body


def _sin_acentos(texto: str) -> str:
    """Normaliza acentos para comparar el mensaje aprobado sin depender de tildes."""
    import unicodedata

    return "".join(
        c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn"
    )


def _mensaje_arranque_esperado(var: str) -> str:
    """Mensaje aprobado (contrato R3D, Decisión 2) para la variable dada."""
    return (
        f"{var} no esta definido o usa el placeholder REEMPLAZAR: "
        "es obligatorio en produccion (S-04)."
    )


def _assert_mensaje_arranque(exc: BaseException, var: str) -> None:
    assert _mensaje_arranque_esperado(var) in _sin_acentos(str(exc))


# ---------------------------------------------------------------------------
# D6 — STRIPE_SECRET_KEY ausente/vacía/placeholder en producción -> falla
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "value",
    [_SENT, "", "sk_test_REEMPLAZAR"],
    ids=["ausente", "vacia", "placeholder"],
)
def test_d6_stripe_secret_key_invalida_en_produccion_falla(
    monkeypatch, tmp_path, default_env, value
):
    monkeypatch.chdir(tmp_path)  # sin .env local: las claves vienen solo del entorno
    with pytest.raises(Exception) as excinfo:
        _build_app_settings(
            monkeypatch,
            app_env="production",
            stripe_secret_key=value,
            stripe_webhook_secret=VALID_STRIPE_WEBHOOK_SECRET,
        )
    _assert_mensaje_arranque(excinfo.value, "STRIPE_SECRET_KEY")


# ---------------------------------------------------------------------------
# D7 — STRIPE_WEBHOOK_SECRET ausente/vacía/placeholder en producción -> falla
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "value",
    [_SENT, "", "whsec_REEMPLAZAR"],
    ids=["ausente", "vacia", "placeholder"],
)
def test_d7_stripe_webhook_secret_invalida_en_produccion_falla(
    monkeypatch, tmp_path, default_env, value
):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(Exception) as excinfo:
        _build_app_settings(
            monkeypatch,
            app_env="production",
            stripe_secret_key=VALID_STRIPE_SECRET_KEY,
            stripe_webhook_secret=value,
        )
    _assert_mensaje_arranque(excinfo.value, "STRIPE_WEBHOOK_SECRET")


# ---------------------------------------------------------------------------
# D8 — control: producción con claves reales arranca
# ---------------------------------------------------------------------------


def test_d8_produccion_con_claves_stripe_reales_arranca(
    monkeypatch, tmp_path, default_env
):
    monkeypatch.chdir(tmp_path)
    app = _build_app_settings(
        monkeypatch,
        app_env="production",
        stripe_secret_key=VALID_STRIPE_SECRET_KEY,
        stripe_webhook_secret=VALID_STRIPE_WEBHOOK_SECRET,
    )

    assert app is not None
    assert hasattr(app, "routes")


# ---------------------------------------------------------------------------
# D9 — no-regresión: development con claves vacías arranca
# ---------------------------------------------------------------------------


def test_d9_development_con_claves_vacias_arranca(monkeypatch, tmp_path, default_env):
    monkeypatch.chdir(tmp_path)
    app = _build_app_settings(
        monkeypatch,
        app_env="development",
        stripe_secret_key="",
        stripe_webhook_secret="",
    )

    assert app is not None
    assert hasattr(app, "routes")
