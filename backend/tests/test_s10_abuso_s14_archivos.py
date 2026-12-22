"""Pruebas de abuso S-10 (ronda 3 lote A) — S-14: evidencias de reclamos (magic bytes y tope por archivo).

Fuente de verdad: contratos/CONTRATO-R3A-S14-S12-S16-N01.md v1. El fix valida magic
bytes y pone un tope por archivo de 5 MB (413). Magic bytes no negociables:
JPEG FF D8 FF · PNG 89 50 4E 47 · PDF 25 50 44 46.

Casos:
  S14a foto .jpg con magic bytes != JPEG -> 422 "Formato de archivo no soportado..."
  S14b foto .jpg/.png con magic bytes correctos -> 201 (se acepta)
  S14c archivo > 5 MB -> 413 "El archivo excede el tamaño máximo permitido (5 MB)."
  S14d comprobante .pdf válido -> 201 (no-regresión)

Nota: el tope por archivo se evalúa al guardar (después de validar el pedido), por
eso S14b/S14c/S14d usan un pedido "Entregado" real (checkout + webhook) para
observar 201/413. La validación de magic bytes sí ocurre antes del pedido (S14a).
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from datetime import datetime, timezone

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

RECLAMOS = "/api/v1/reclamos"
PEDIDOS = "/api/v1/pedidos"
CHECKOUT = "/api/v1/checkout"
ZONAS_ENTREGA = "/api/v1/zonas"
DIRECCIONES = "/api/v1/direcciones"
WEBHOOK = "/api/v1/pagos/webhook"
PAGOS = "/api/v1/pagos"
CART_ITEMS = "/api/v1/carrito/items"
CATALOG = "/api/v1/catalogo/buscar"
REGISTRO = "/api/v1/auth/registro"
ACTIVAR = "/api/v1/auth/activar"
LOGIN = "/api/v1/auth/login"
QUEUE = "email.auth"

PASSWORD = "Password123!"
ORDER_NUMBER_RE = re.compile(r"^BL-\d+$")
WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "whsec_test")
EMAIL_PREFIX = "s14."

MSG_FORMATO = "Formato de archivo no soportado. Debe ser JPG, PNG o PDF."
MSG_TAMANO = "El archivo excede el tamaño máximo permitido (5 MB)."

JPEG_MAGIC = b"\xff\xd8\xff"
PNG_MAGIC = b"\x89PNG"
PDF_MAGIC = b"%PDF"

_MB = 1024 * 1024
TAMANO_EXCEDIDO = 5 * _MB + 1

STRONG_SECRET = "r3a-test-strong-secret-0123456789abcdef"


# ---------------------------------------------------------------------------
# DB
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


def _cleanup_s14_records() -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()"
            )
            existentes = {row[0] for row in cur.fetchall()}
            candidatas = {
                t for t in existentes if "reclamo" in t.lower() or "merma" in t.lower()
            }
            candidatas |= existentes & {
                "pedido_estado_historial",
                "pagos",
                "pedido_items",
                "pedidos",
                "carrito_items",
                "carritos",
                "direcciones",
                "inventario_stock",
            }
            for table in candidatas:
                cur.execute(f"DELETE FROM {table}")
            cur.execute("SELECT id FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            for (uid,) in cur.fetchall():
                cur.execute("DELETE FROM sesiones WHERE usuario_id = %s", (uid,))
                cur.execute("DELETE FROM usuarios WHERE id = %s", (uid,))
            cur.execute("SET FOREIGN_KEY_CHECKS=1")
    finally:
        conn.close()


def _set_pedido_entregado(numero: str) -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("UPDATE pedidos SET estado='Entregado' WHERE numero = %s", (numero,))
    finally:
        conn.close()


def _clear_settings_cache() -> None:
    import src.config as config_mod

    if hasattr(config_mod, "get_settings") and hasattr(config_mod.get_settings, "cache_clear"):
        config_mod.get_settings.cache_clear()


def _build_app(monkeypatch, *, app_env: str = "development"):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _client(app) -> httpx.AsyncClient:
    host = f"r3a-s14-{uuid.uuid4().hex}"
    transport = ASGITransport(app=app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


# ---------------------------------------------------------------------------
# Auth por flujo real (RabbitMQ) y pedido "Entregado".
# ---------------------------------------------------------------------------


async def _rabbit_queue():
    import aio_pika

    connection = await aio_pika.connect_robust(
        os.environ.get("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/")
    )
    channel = await connection.channel()
    queue = await channel.declare_queue(QUEUE, durable=True)
    return connection, queue


async def _purge_activation_queue() -> None:
    connection, queue = await _rabbit_queue()
    try:
        await queue.purge()
    finally:
        await connection.close()


async def _consume_activation_event(timeout: float = 10.0) -> dict:
    connection, queue = await _rabbit_queue()
    try:
        async with queue.iterator(timeout=1) as iterator:
            message = await asyncio.wait_for(iterator.__anext__(), timeout=timeout)
            async with message.process():
                return json.loads(message.body)
    finally:
        await connection.close()


async def _auth_headers_rabbit(client: httpx.AsyncClient) -> dict[str, str]:
    await _purge_activation_queue()
    email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:12]}@ejemplo.com"
    assert (await client.post(REGISTRO, json={"email": email, "acepta_tratamiento_datos": True})).status_code == 200
    event = await _consume_activation_event()
    assert (await client.post(ACTIVAR, json={"token": event["payload"]["token"], "password": PASSWORD})).status_code == 200
    login = await client.post(LOGIN, json={"email": email, "password": PASSWORD})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


async def _catalog_product(client) -> dict:
    resp = await client.get(CATALOG, params={"q": "", "limit": 20})
    assert resp.status_code == 200, resp.text
    items = resp.json()["items"]
    assert items, "El seed debe exponer productos"
    return max(items, key=lambda p: p.get("stock_disponible", 0))


def _stripe_signature(payload: bytes) -> dict[str, str]:
    timestamp = int(time.time())
    digest = hmac.new(WEBHOOK_SECRET.encode(), str(timestamp).encode() + b"." + payload, hashlib.sha256).hexdigest()
    return {"Stripe-Signature": f"t={timestamp},v1={digest}"}


def _centavos(monto: float) -> int:
    """amount de Stripe en centavos == round(monto × 100) (S-04 R3D fail-closed)."""
    return int(round(float(monto) * 100))


def _intent_event(payment_intent_id: str, monto: float) -> dict:
    # S-04 (R3D): amount/currency deben coincidir con el pago para confirmarlo.
    return {
        "id": f"evt_{uuid.uuid4().hex}",
        "object": "event",
        "type": "payment_intent.succeeded",
        "data": {"object": {"id": payment_intent_id, "object": "payment_intent", "amount": _centavos(monto), "currency": "pen", "status": "succeeded"}},
    }


async def _crear_pedido_entregado(client, headers) -> tuple[str, int]:
    zones = await client.get(ZONAS_ENTREGA, headers=headers)
    assert zones.status_code == 200, zones.text
    zone = zones.json()[0]

    addr = await client.post(
        DIRECCIONES,
        json={"direccion_linea1": f"Av. S14 {uuid.uuid4().hex[:6]}", "telefono_contacto": "999111222", "zona_id": zone["id"]},
        headers=headers,
    )
    assert addr.status_code == 201, addr.text

    product = await _catalog_product(client)
    added = await client.post(CART_ITEMS, json={"producto_id": product["id"], "cantidad": 1}, headers=headers)
    assert added.status_code == 200, added.text

    checkout = await client.post(CHECKOUT, json={"metodo_entrega": "delivery", "direccion_id": addr.json()["id"]}, headers=headers)
    assert checkout.status_code == 200, checkout.text
    pi = checkout.json()["payment_intent_id"]

    payload = json.dumps(_intent_event(pi, checkout.json()["monto"])).encode()
    hook = await client.post(WEBHOOK, content=payload, headers={"Content-Type": "application/json", **_stripe_signature(payload)})
    assert hook.status_code == 200, hook.text

    status = await client.get(f"{PAGOS}/{pi}", headers=headers)
    numero = status.json()["pedido"]["numero"]
    assert ORDER_NUMBER_RE.match(numero), numero

    _set_pedido_entregado(numero)
    return numero, product["id"]


# ---------------------------------------------------------------------------
# Archivos
# ---------------------------------------------------------------------------


def _jpg(content: bytes) -> tuple[str, bytes, str]:
    return ("producto.jpg", content, "image/jpeg")


def _png(content: bytes) -> tuple[str, bytes, str]:
    return ("producto.png", content, "image/png")


def _pdf(content: bytes) -> tuple[str, bytes, str]:
    return ("comprobante.pdf", content, "application/pdf")


_JPEG_VALIDO = JPEG_MAGIC + b"\xe0" + b"evidencia" * 8
_PNG_VALIDO = PNG_MAGIC + b"\r\n\x1a\n" + b"evidencia" * 8
_PDF_VALIDO = PDF_MAGIC + b"-1.4\n%comprobante"


async def _post_reclamo(client, headers, *, numero, producto_id, foto_producto, foto_comprobante) -> httpx.Response:
    return await client.post(
        RECLAMOS,
        data={
            "pedido_numero": numero,
            "producto_id": str(producto_id),
            "motivo": "Producto dañado",
            "descripcion": "Frasco quebrado al abrir el empaque",
        },
        files={"foto_producto": foto_producto, "foto_comprobante": foto_comprobante},
        headers=headers,
    )


@pytest.fixture(autouse=True)
def isolated_s14_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()
    _cleanup_s14_records()
    yield
    _cleanup_s14_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# S14a — magic bytes inválidos -> 422 (mensaje conservado)
# ---------------------------------------------------------------------------


async def test_s14a_foto_jpg_con_magic_bytes_invalidos_retorna_422(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers = await _auth_headers_rabbit(client)
        resp = await _post_reclamo(
            client,
            headers,
            numero="BL-999999",
            producto_id=1,
            foto_producto=_jpg(b"esto-no-es-jpeg"),
            foto_comprobante=_pdf(_PDF_VALIDO),
        )
        assert resp.status_code == 422, resp.text
        assert resp.json()["detail"] == MSG_FORMATO, resp.text


# ---------------------------------------------------------------------------
# S14b — magic bytes correctos -> 201
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("foto", [_jpg(_JPEG_VALIDO), _png(_PNG_VALIDO)], ids=["jpeg", "png"])
async def test_s14b_foto_con_magic_bytes_correctos_retorna_201(monkeypatch, foto):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers = await _auth_headers_rabbit(client)
        numero, producto_id = await _crear_pedido_entregado(client, headers)
        resp = await _post_reclamo(
            client,
            headers,
            numero=numero,
            producto_id=producto_id,
            foto_producto=foto,
            foto_comprobante=_pdf(_PDF_VALIDO),
        )
        assert resp.status_code == 201, resp.text


# ---------------------------------------------------------------------------
# S14c — archivo > 5 MB -> 413 (mensaje exacto)
# ---------------------------------------------------------------------------


async def test_s14c_archivo_mayor_a_5mb_retorna_413(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers = await _auth_headers_rabbit(client)
        numero, producto_id = await _crear_pedido_entregado(client, headers)
        resp = await _post_reclamo(
            client,
            headers,
            numero=numero,
            producto_id=producto_id,
            foto_producto=_jpg(JPEG_MAGIC + b"\xe0" + b"x" * TAMANO_EXCEDIDO),
            foto_comprobante=_pdf(_PDF_VALIDO),
        )
        assert resp.status_code == 413, resp.text
        assert resp.json()["detail"] == MSG_TAMANO, resp.text


# ---------------------------------------------------------------------------
# S14d — comprobante PDF válido -> 201 (no-regresión)
# ---------------------------------------------------------------------------


async def test_s14d_comprobante_pdf_valido_retorna_201(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        headers = await _auth_headers_rabbit(client)
        numero, producto_id = await _crear_pedido_entregado(client, headers)
        resp = await _post_reclamo(
            client,
            headers,
            numero=numero,
            producto_id=producto_id,
            foto_producto=_jpg(_JPEG_VALIDO),
            foto_comprobante=_pdf(_PDF_VALIDO),
        )
        assert resp.status_code == 201, resp.text
