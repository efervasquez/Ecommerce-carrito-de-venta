"""Pruebas de abuso S-10 (ronda 2) — S-02: cookie guest firmada (IDOR en carrito).

Fuente de verdad: contratos/CONTRATO-S02-cookie-guest-firmada.md v1 (aprobada
gate humano 19/12/2026). Escritas de caja negra contra la interfaz HTTP observable
(`/api/v1/carrito*` + cookie `guest_session_id`) sin inspeccionar el código del fix.

Regla clave de la spec (aprobada por el LEAD): la cookie **válida** la emite el
propio servidor en las pruebas (no se forja firma); para C4 se **muta** el valor
emitido por el servidor. Nombres no negociables verificados textualmente: cookie
`guest_session_id`, prefijo prohibido `user:`, flags `HttpOnly`/`SameSite=Lax`/
`Secure` (solo producción) y estado `200` silencioso ante cookie inválida (no
400/403, sin mensaje de error nuevo).

Casos:
  C1 guest sin cookie -> 200 vacío + Set-Cookie (HttpOnly, SameSite=Lax) + persiste
  C2 guest con cookie firmada válida -> 200 con la sesión guest persistente
  C3 cookie user:<id> -> 200 guest VACÍO propio + cookie nueva; autenticado intacto
  C4 cookie manipulada/firma inválida -> 200 vacío propio + regeneración
  C5 PATCH/DELETE con cookie user:<id> -> no altera el carrito del titular
  C6 autenticado (user:{user_id}) sin cambios de comportamiento
  No-regresión límites guest: 3u/SKU y 10 productos distintos
"""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

CART = "/api/v1/carrito"
CART_ITEMS = "/api/v1/carrito/items"
LOGIN = "/api/v1/auth/login"
CATALOG = "/api/v1/catalogo/buscar"
GUEST_COOKIE = "guest_session_id"

TEST_PASSWORD = "S02AbusoPassword123!"
EMAIL_PREFIX = "s02."
SKU_LIMIT_MESSAGE = "Límite máximo de 3 unidades por producto"

# Secreto fuerte fijo para la suite (consistente con A7 / decisión 1 del contrato).
STRONG_SECRET = "s02-test-strong-secret-0123456789abcdef"


# ---------------------------------------------------------------------------
# Helpers de infraestructura (patrón KAN-33/HU-05, DB de pruebas)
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


def _cleanup_s02_records() -> None:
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


def _build_app(monkeypatch, *, app_env: str = "development"):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    if app_env == "production":
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("RABBITMQ_URL", "amqp://prod:prod@rabbitmq:5672/")
        monkeypatch.setenv("MEILISEARCH_API_KEY", "prod-test-key-0123456789")
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR).
        monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _make_async_client(fastapi_app) -> httpx.AsyncClient:
    host = f"s02-{uuid.uuid4().hex}"
    transport = ASGITransport(app=fastapi_app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


def _parse_guest_cookie(response: httpx.Response) -> str | None:
    """Extrae el valor de la cookie `guest_session_id` del header Set-Cookie."""
    raw = response.headers.get("set-cookie")
    if not raw:
        return None
    first = raw.split(",", 1)[0]
    segment = first.split(";", 1)[0]
    name, _, value = segment.partition("=")
    return value if name.strip() == GUEST_COOKIE else None


def _set_cookie_flags(response: httpx.Response) -> str:
    return (response.headers.get("set-cookie") or "").lower()


async def _create_auth_user(client: httpx.AsyncClient) -> tuple[dict[str, str], int]:
    email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@ejemplo.com"
    user_id = _insert_active_user(email=email, rol="cliente")
    resp = await client.post(LOGIN, json={"email": email, "password": TEST_PASSWORD})
    assert resp.status_code == 200, f"Login falló para {email}: {resp.text}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}, user_id


async def get_catalog_products(client, limit: int = 10, max_items: int = 100) -> list[dict]:
    items: list[dict] = []
    cursor = None
    while len(items) < max_items:
        params = {"q": "", "limit": limit}
        if cursor is not None:
            params["cursor"] = cursor
        response = await client.get(CATALOG, params=params)
        assert response.status_code == 200, response.text
        body = response.json()
        items.extend(body["items"])
        if not body["has_next"]:
            break
        cursor = body["next_cursor"]
    return items[:max_items]


async def get_product_with_stock(client) -> dict:
    products = await get_catalog_products(client)
    product = next((item for item in products if item["stock_disponible"] > 0), None)
    assert product is not None, "El seed debe exponer al menos un producto con stock"
    return product


async def _add_item(client, product_id: int, quantity: int = 1, headers: dict | None = None):
    return await client.post(
        CART_ITEMS,
        json={"producto_id": product_id, "cantidad": quantity},
        headers=headers,
    )


def _all_items(body: dict) -> list[dict]:
    return body["items_oferta"] + body["items_regulares"]


def _assert_empty_cart(body: dict) -> None:
    assert body["items_oferta"] == [], body
    assert body["items_regulares"] == [], body
    assert body["subtotal"] == 0, body
    assert body["total"] == 0, body


@pytest.fixture(autouse=True)
def isolated_s02_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()
    _cleanup_s02_records()
    yield
    _cleanup_s02_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# C1 — Guest sin cookie (conservado)
# ---------------------------------------------------------------------------


async def test_c1_guest_sin_cookie_retorna_vacio_y_emite_cookie_con_flags(monkeypatch):
    fastapi_app = _build_app(monkeypatch)
    async with _make_async_client(fastapi_app) as client:
        resp = await client.get(CART)

        assert resp.status_code == 200, resp.text
        body = resp.json()
        _assert_empty_cart(body)
        assert body["reserva_expira_en"] is None, body

        flags = _set_cookie_flags(resp)
        cookie_value = _parse_guest_cookie(resp)
        assert cookie_value, "Debe emitir la cookie guest_session_id"
        assert "httponly" in flags, flags
        assert "samesite=lax" in flags, flags

        # Persistencia: agrega un item y el carrito lo conserva en la misma sesión.
        product = await get_product_with_stock(client)
        added = await _add_item(client, product["id"], 1)
        assert added.status_code == 200, added.text
        after = await client.get(CART)
        assert any(item["producto_id"] == product["id"] for item in _all_items(after.json()))


async def test_c1_produccion_emite_cookie_con_flag_secure(monkeypatch):
    fastapi_app = _build_app(monkeypatch, app_env="production")
    async with _make_async_client(fastapi_app) as client:
        resp = await client.get(CART)
        assert resp.status_code == 200, resp.text
        flags = _set_cookie_flags(resp)
        assert "secure" in flags, flags


# ---------------------------------------------------------------------------
# C2 — Guest con cookie firmada válida (persistencia)
# ---------------------------------------------------------------------------


async def test_c2_cookie_firmada_valida_recupera_la_misma_sesion_guest(monkeypatch):
    fastapi_app = _build_app(monkeypatch)
    product = None

    async with _make_async_client(fastapi_app) as client1:
        first = await client1.get(CART)  # emite la cookie firmada
        cookie_value = _parse_guest_cookie(first)
        assert cookie_value, "El servidor debe emitir una cookie firmada"

        product = await get_product_with_stock(client1)
        assert (await _add_item(client1, product["id"], 1)).status_code == 200

    # Nueva "petición" con la cookie firmada reutilizada -> misma sesión guest.
    async with _make_async_client(fastapi_app) as client2:
        resp = await client2.get(CART, cookies={GUEST_COOKIE: cookie_value})
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert any(item["producto_id"] == product["id"] for item in _all_items(body))


# ---------------------------------------------------------------------------
# C3 — Prefijo user:<id> -> guest vacío propio + cookie nueva; autenticado intacto
# ---------------------------------------------------------------------------


async def test_c3_cookie_user_id_devuelve_guest_vacio_y_no_toca_autenticado(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        headers, user_id = await _create_auth_user(client)
        product = await get_product_with_stock(client)
        assert (await _add_item(client, product["id"], 1, headers)).status_code == 200

        # Carrito del autenticado con el item (referencia).
        before = (await client.get(CART, headers=headers)).json()
        assert any(item["producto_id"] == product["id"] for item in _all_items(before))

        # Ataque: cookie guest_session_id=user:<id> en un cliente nuevo.
        async with _make_async_client(fastapi_app) as attacker:
            resp = await attacker.get(
                CART, cookies={GUEST_COOKIE: f"user:{user_id}"}
            )
            assert resp.status_code == 200, resp.text  # silencioso, nunca 400/403
            body = resp.json()
            _assert_empty_cart(body)  # vacío PROPIO, no el carrito del usuario

            new_cookie = _parse_guest_cookie(resp)
            assert new_cookie, "Debe regenerar una cookie guest nueva"
            assert new_cookie != f"user:{user_id}"

        # El carrito del autenticado no se leyó ni modificó.
        after = (await client.get(CART, headers=headers)).json()
        assert any(item["producto_id"] == product["id"] for item in _all_items(after))
        assert (
            next(i for i in _all_items(after) if i["producto_id"] == product["id"])["cantidad"]
            == 1
        )


# ---------------------------------------------------------------------------
# C4 — Cookie manipulada / firma inválida -> 200 vacío propio + regeneración
# ---------------------------------------------------------------------------


async def test_c4_cookie_emitida_manipulada_se_regenera_y_devuelve_vacio(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        issued = await client.get(CART)
        valid_cookie = _parse_guest_cookie(issued)
        assert valid_cookie

    # Mutar la cookie emitida por el servidor (rompe la firma/formato).
    tampered = valid_cookie + ".tampered"

    async with _make_async_client(fastapi_app) as attacker:
        resp = await attacker.get(CART, cookies={GUEST_COOKIE: tampered})
        assert resp.status_code == 200, resp.text  # silencioso, nunca 400/403
        _assert_empty_cart(resp.json())
        new_cookie = _parse_guest_cookie(resp)
        assert new_cookie, "Debe regenerar una cookie guest nueva"
        assert new_cookie != tampered


@pytest.mark.parametrize(
    "bad_value",
    ["basura-not-signed", "guest:00000000-0000-0000-0000-000000000000"],
    ids=["basura", "guest_uuid_sin_firmar"],
)
async def test_c4_cookie_invalida_se_regenera_y_devuelve_vacio(monkeypatch, bad_value):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as attacker:
        resp = await attacker.get(CART, cookies={GUEST_COOKIE: bad_value})
        assert resp.status_code == 200, resp.text  # silencioso, nunca 400/403
        _assert_empty_cart(resp.json())
        new_cookie = _parse_guest_cookie(resp)
        assert new_cookie, "Debe regenerar una cookie guest nueva"
        assert new_cookie != bad_value


# ---------------------------------------------------------------------------
# C5 — PATCH/DELETE con cookie ajena no altera al titular
# ---------------------------------------------------------------------------


async def test_c5_patch_delete_con_cookie_ajena_no_altera_al_titular(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        headers, user_id = await _create_auth_user(client)
        product = await get_product_with_stock(client)
        assert (await _add_item(client, product["id"], 1, headers)).status_code == 200

        # Ataques de escritura con cookie user:<id> (sin Authorization).
        async with _make_async_client(fastapi_app) as attacker:
            patch = await attacker.patch(
                f"{CART_ITEMS}/{product['id']}",
                json={"cantidad": 99},
                cookies={GUEST_COOKIE: f"user:{user_id}"},
            )
            delete = await attacker.delete(
                f"{CART_ITEMS}/{product['id']}",
                cookies={GUEST_COOKIE: f"user:{user_id}"},
            )
            # Operan sobre el guest vacío propio: no se aserta código (la spec
            # solo exige "no altera el carrito del titular"), solo que no sea 5xx.
            assert patch.status_code < 500, patch.text
            assert delete.status_code < 500, delete.text

        # El carrito del titular sigue intacto (item presente, cantidad 1).
        after = (await client.get(CART, headers=headers)).json()
        own = [i for i in _all_items(after) if i["producto_id"] == product["id"]]
        assert len(own) == 1, after
        assert own[0]["cantidad"] == 1, after


# ---------------------------------------------------------------------------
# C6 — Autenticado (user:{user_id}) sin cambios de comportamiento
# ---------------------------------------------------------------------------


async def test_c6_autenticado_opera_su_carrito_sin_depender_de_cookie_guest(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        headers, _user_id = await _create_auth_user(client)
        product = await get_product_with_stock(client)

        assert (await _add_item(client, product["id"], 1, headers)).status_code == 200
        body = (await client.get(CART, headers=headers)).json()
        items = _all_items(body)
        assert any(item["producto_id"] == product["id"] for item in items)
        assert body["reserva_expira_en"] is not None, body


# ---------------------------------------------------------------------------
# No-regresión: límites anti-abuso guest intactos (3u/SKU, 10 productos)
# ---------------------------------------------------------------------------


async def test_limite_3_unidades_por_sku_guest_intacto(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        product = await get_product_with_stock(client)
        assert (await _add_item(client, product["id"], 2)).status_code == 200
        second = await _add_item(client, product["id"], 2)
        assert second.status_code == 409, second.text
        assert second.json()["detail"] == SKU_LIMIT_MESSAGE


async def test_limite_10_productos_distintos_guest_intacto(monkeypatch):
    fastapi_app = _build_app(monkeypatch)

    async with _make_async_client(fastapi_app) as client:
        products = await get_catalog_products(client, limit=10, max_items=11)
        if len(products) < 11:
            pytest.skip("NO VERIFICADO: el seed expone menos de 11 productos distintos")
        for product in products[:10]:
            assert (await _add_item(client, product["id"], 1)).status_code == 200
        resp = await _add_item(client, products[10]["id"], 1)
        assert resp.status_code == 409
