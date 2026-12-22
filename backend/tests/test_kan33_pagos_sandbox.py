"""Pruebas de caja negra Backend para KAN-33 (Modo Sandbox Demo local PCI-safe).

Fuente de verdad: contratos/CONTRATO-KAN-33.md (v1.0, Aprobado 2026-12-14).
Escritas estrictamente contra la interfaz HTTP observable sin inspeccionar la
implementación nueva del DEV ni requerir RabbitMQ activo.

Cubre:
  1. 401 sin Authorization Bearer (o con token inválido).
  2. 403 cuando app_env="production" (Guard 1, sin mutar pagos).
  3. 403 cuando stripe_secret_key es una clave real (sin "REEMPLAZAR")
     incluso con app_env="development" (Guard 2, sin mutar pagos).
  4. 400 cuando payment_intent_id no empieza por "pi_test_".
  5. 422 cuando resultado es inválido o cuando el body incluye campos extra
     PCI prohibidos (card_number, pan, cvc, exp_month, exp_year).
  6. 404 cuando el Pago no existe o pertenece a otro usuario_id.
  7. 200 OK con resultado="succeeded" invocando procesar_webhook
     (payment_intent.succeeded) -> {"recibido": true, "procesado": true, "estado": "confirmado"}
     e idempotencia en segunda llamada -> procesado: false, estado: "confirmado".
  8. 200 OK con resultado="insufficient_funds" y "card_declined" invocando
     procesar_webhook (payment_intent.payment_failed) ->
     {"recibido": true, "procesado": true, "estado": "rechazado"}.
"""

from datetime import datetime, timezone
import os
import re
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

TEST_PASSWORD = "Kan33Password123!"
EMAIL_PREFIX = "kan33."
ORDER_NUMBER_RE = re.compile(r"^BL-\d+$")


def _sandbox_confirm_url(payment_intent_id: str) -> str:
    return f"/api/v1/pagos/{payment_intent_id}/sandbox-confirmar"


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


def _cleanup_kan33_records() -> None:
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


def _build_app(monkeypatch, *, app_env: str = "development", stripe_secret_key: str = "sk_test_REEMPLAZAR"):
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.setenv("ENVIRONMENT", app_env)
    monkeypatch.setenv("STRIPE_SECRET_KEY", stripe_secret_key)
    # S-04: los flujos de sandbox (sandbox-confirmar / webhook whsec_test) solo
    # están habilitados con la bandera explícita SANDBOX_PAGOS=true; las pruebas
    # de KAN-33 describen esos flujos, así que la bandera queda activa aquí. Los
    # escenarios "sin bandera" (fail-closed) los cubre test_s10_abuso_sandbox_pagos.py.
    monkeypatch.setenv("SANDBOX_PAGOS", "true")
    if app_env == "production":
        # S-12: en producción las credenciales internas no pueden usar defaults.
        monkeypatch.setenv("RABBITMQ_URL", "amqp://prod:prod@rabbitmq:5672/")
        monkeypatch.setenv("MEILISEARCH_API_KEY", "prod-test-key-0123456789")
        # S-04 (R3D): el arranque productivo exige claves Stripe válidas (no REEMPLAZAR);
        # se fijan para que el guard medido sea el de entorno, no el de arranque.
        monkeypatch.setenv("STRIPE_SECRET_KEY", "r3d-valid-stripe-secret-key-0123456789")
        monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "r3d-valid-webhook-secret-0123456789")
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _make_async_client(fastapi_app) -> httpx.AsyncClient:
    host = f"kan33-{uuid.uuid4().hex}"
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
    """Crea usuario activo en BD (sin RabbitMQ), agrega producto y abre checkout."""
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


@pytest.fixture(autouse=True)
def isolated_kan33_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_REEMPLAZAR")
    _clear_settings_cache()
    _cleanup_kan33_records()
    yield
    _cleanup_kan33_records()
    _clear_settings_cache()


class TestKan33SandboxSeguridadYValidacion:
    async def test_sin_token_y_token_invalido_retornan_401(self, monkeypatch):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            r_no_auth = await client.post(
                _sandbox_confirm_url("pi_test_unauth_001"),
                json={"resultado": "succeeded"},
            )
            assert r_no_auth.status_code == 401, r_no_auth.text

            r_bad_auth = await client.post(
                _sandbox_confirm_url("pi_test_unauth_002"),
                json={"resultado": "succeeded"},
                headers={"Authorization": "Bearer token.invalido.kan33"},
            )
            assert r_bad_auth.status_code == 401, r_bad_auth.text

    async def test_guard_1_app_env_production_retorna_403_sin_mutar_pago(self, monkeypatch):
        # Crear pago real en desarrollo
        dev_app = _build_app(monkeypatch, app_env="development", stripe_secret_key="sk_test_REEMPLAZAR")
        async with _make_async_client(dev_app) as dev_client:
            headers, checkout, _ = await _start_authenticated_checkout(dev_client)
            pi = checkout["payment_intent_id"]

        # Invocar endpoint con app_env=production -> debe devolver 403 sin mutar pago
        prod_app = _build_app(monkeypatch, app_env="production", stripe_secret_key="sk_test_REEMPLAZAR")
        async with _make_async_client(prod_app) as prod_client:
            resp = await prod_client.post(
                _sandbox_confirm_url(pi),
                json={"resultado": "succeeded"},
                headers=headers,
            )
            assert resp.status_code == 403, resp.text

            # Confirmar que el pago no fue mutado
            status_resp = await prod_client.get(f"{PAGOS_URL}/{pi}", headers=headers)
            assert status_resp.status_code == 200, status_resp.text
            assert status_resp.json()["estado"] == "procesando"

    async def test_guard_2_clave_stripe_real_en_development_retorna_403_sin_mutar_pago(
        self, monkeypatch
    ):
        # Crear pago real con clave placeholder
        dev_app = _build_app(monkeypatch, app_env="development", stripe_secret_key="sk_test_REEMPLAZAR")
        async with _make_async_client(dev_app) as dev_client:
            headers, checkout, _ = await _start_authenticated_checkout(dev_client)
            pi = checkout["payment_intent_id"]

        # Configurar clave real (sin REEMPLAZAR) incluso con app_env=development -> 403
        real_key_app = _build_app(
            monkeypatch,
            app_env="development",
            stripe_secret_key="sk_test_real_51AbCdEfGhIjKlMnOpQrStUv",
        )
        async with _make_async_client(real_key_app) as client:
            resp = await client.post(
                _sandbox_confirm_url(pi),
                json={"resultado": "succeeded"},
                headers=headers,
            )
            assert resp.status_code == 403, resp.text

            status_resp = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
            assert status_resp.status_code == 200, status_resp.text
            assert status_resp.json()["estado"] == "procesando"

    @pytest.mark.parametrize("invalid_pi", ["pi_live_123456", "pi_123456", "custom_999"])
    async def test_prefijo_invalido_distinto_de_pi_test_retorna_400(
        self, monkeypatch, invalid_pi: str
    ):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            headers = await _create_auth_headers(client)
            resp = await client.post(
                _sandbox_confirm_url(invalid_pi),
                json={"resultado": "succeeded"},
                headers=headers,
            )
            assert resp.status_code == 400, resp.text

    @pytest.mark.parametrize(
        "invalid_payload",
        [
            {"resultado": "approved"},
            {"resultado": ""},
            {},
            {"resultado": "succeeded", "card_number": "4242424242424242"},
            {"resultado": "succeeded", "pan": "4242424242424242"},
            {"resultado": "succeeded", "cvc": "424"},
            {"resultado": "succeeded", "exp_month": 12, "exp_year": 28},
        ],
    )
    async def test_resultado_invalido_o_campos_extra_pci_retornan_422(
        self, monkeypatch, invalid_payload: dict
    ):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            headers = await _create_auth_headers(client)
            resp = await client.post(
                _sandbox_confirm_url("pi_test_payload_422"),
                json=invalid_payload,
                headers=headers,
            )
            assert resp.status_code == 422, resp.text

    async def test_pago_inexistente_o_de_otro_usuario_retorna_404(self, monkeypatch):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            owner_headers, checkout, _ = await _start_authenticated_checkout(client)
            pi_owner = checkout["payment_intent_id"]

            # 1) Pago inexistente -> 404 de dominio
            r_missing = await client.post(
                _sandbox_confirm_url(f"pi_test_no_existe_{uuid.uuid4().hex[:8]}"),
                json={"resultado": "succeeded"},
                headers=owner_headers,
            )
            assert r_missing.status_code == 404, r_missing.text
            assert r_missing.json().get("detail") != "Not Found", r_missing.text

            # 2) Pago existente perteneciente a otro usuario -> 404 sin mutar el pago ajeno
            other_headers = await _create_auth_headers(client)
            r_foreign = await client.post(
                _sandbox_confirm_url(pi_owner),
                json={"resultado": "succeeded"},
                headers=other_headers,
            )
            assert r_foreign.status_code == 404, r_foreign.text
            assert r_foreign.json().get("detail") != "Not Found", r_foreign.text

            owner_status = await client.get(f"{PAGOS_URL}/{pi_owner}", headers=owner_headers)
            assert owner_status.status_code == 200, owner_status.text
            assert owner_status.json()["estado"] == "procesando"


class TestKan33SandboxFlujosWebhook:
    async def test_succeeded_confirma_pago_crea_pedido_y_es_idempotente(self, monkeypatch):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            headers, checkout, _ = await _start_authenticated_checkout(client)
            pi = checkout["payment_intent_id"]

            # Primera invocación -> procesado=True, estado="confirmado"
            first = await client.post(
                _sandbox_confirm_url(pi),
                json={"resultado": "succeeded"},
                headers=headers,
            )
            assert first.status_code == 200, first.text
            assert first.json() == {
                "recibido": True,
                "procesado": True,
                "estado": "confirmado",
            }

            # Verifica efectos transaccionales de procesar_webhook(payment_intent.succeeded)
            pago_status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
            assert pago_status.status_code == 200, pago_status.text
            pago_body = pago_status.json()
            assert pago_body["estado"] == "confirmado"
            assert pago_body["pedido"] is not None
            order_num = pago_body["pedido"]["numero"]
            assert ORDER_NUMBER_RE.match(order_num)
            assert pago_body["pedido"]["estado"] == "Registrado"

            cart = await client.get(CART_URL, headers=headers)
            assert cart.status_code == 200, cart.text
            cart_body = cart.json()
            assert cart_body["items_oferta"] == []
            assert cart_body["items_regulares"] == []

            # Segunda invocación idempotente -> procesado=False, estado="confirmado", mismo pedido
            second = await client.post(
                _sandbox_confirm_url(pi),
                json={"resultado": "succeeded"},
                headers=headers,
            )
            assert second.status_code == 200, second.text
            assert second.json() == {
                "recibido": True,
                "procesado": False,
                "estado": "confirmado",
            }

            pago_after = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
            assert pago_after.status_code == 200, pago_after.text
            assert pago_after.json()["pedido"]["numero"] == order_num

    @pytest.mark.parametrize("resultado", ["insufficient_funds", "card_declined"])
    async def test_rechazo_libera_reserva_restaura_carrito_y_marca_rechazado(
        self, monkeypatch, resultado: str
    ):
        fastapi_app = _build_app(monkeypatch)
        async with _make_async_client(fastapi_app) as client:
            headers, checkout, product_id = await _start_authenticated_checkout(client)
            pi = checkout["payment_intent_id"]

            resp = await client.post(
                _sandbox_confirm_url(pi),
                json={"resultado": resultado},
                headers=headers,
            )
            assert resp.status_code == 200, resp.text
            assert resp.json() == {
                "recibido": True,
                "procesado": True,
                "estado": "rechazado",
            }

            # Verifica efectos transaccionales de procesar_webhook(payment_intent.payment_failed)
            pago_status = await client.get(f"{PAGOS_URL}/{pi}", headers=headers)
            assert pago_status.status_code == 200, pago_status.text
            pago_body = pago_status.json()
            assert pago_body["estado"] == "rechazado"
            assert pago_body["pedido"] is None

            cart = await client.get(CART_URL, headers=headers)
            assert cart.status_code == 200, cart.text
            cart_body = cart.json()
            all_items = cart_body["items_oferta"] + cart_body["items_regulares"]
            assert any(item["producto_id"] == product_id for item in all_items)
            assert cart_body["reserva_expira_en"] is None
