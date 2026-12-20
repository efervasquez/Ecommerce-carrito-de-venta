"""Pruebas de abuso S-10 (ronda 3 lote C) — S-13: token en cookie HttpOnly + CSRF.

Fuente de verdad: contratos/CONTRATO-R3C-S13.md v1. Migración de JWT de
localStorage a cookie HttpOnly `access_token` + CSRF por doble envío (cookie
`csrf_token` no-HttpOnly + header `X-CSRF-Token`), sin romper Bearer (retrocompat).

Casos:
  C1 login setea cookie access_token (HttpOnly; SameSite=Strict; Max-Age=3600)
     + csrf_token (no-HttpOnly); cuerpo LoginResponse sin cambios
  C2 cambiar-contrasena rota cookies (nuevo JWT tv+1) + LoginResponse
  C3 /auth/me por cookie -> 200 MeResponse
  C4 /auth/me por Bearer -> 200 (no-regresión)
  C5 POST /auth/logout -> 200 {message} + expira ambas cookies (Max-Age=0)
  C6 POST autenticado por cookie con X-CSRF-Token válido -> procesa
  C7 POST autenticado por cookie sin X-CSRF-Token -> 403 «CSRF token inválido o ausente.»
  C8 GET autenticado por cookie sin CSRF -> procesa (exento)
  C9 POST autenticado por Bearer sin CSRF -> procesa (exento)
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest

LOGIN = "/api/v1/auth/login"
ME = "/api/v1/auth/me"
LOGOUT = "/api/v1/auth/logout"
CAMBIAR = "/api/v1/auth/cambiar-contrasena"
CART_ITEMS = "/api/v1/carrito/items"
CATALOG = "/api/v1/catalogo/buscar"

TEST_PASSWORD = "S13AbusoPassword123!"
EMAIL_PREFIX = "s13."

MSG_CSRF = "CSRF token inválido o ausente."

STRONG_SECRET = "r3c-test-strong-secret-0123456789abcdef"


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


def _insert_active_user(email: str, rol: str = "cliente", debe_cambiar_password: bool = False) -> int:
    pw_hash = _hash_password(TEST_PASSWORD)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios "
                "(email, password_hash, rol, estado, debe_cambiar_password, token_version, creado_en) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (email, pw_hash, rol, "activo", int(debe_cambiar_password), 1, now),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _cleanup_s13_records() -> None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS=0")
            cur.execute("SELECT id FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            user_ids = [row[0] for row in cur.fetchall()]
            if user_ids:
                placeholders = ",".join(["%s"] * len(user_ids))
                cur.execute(f"DELETE FROM tokens WHERE usuario_id IN ({placeholders})", user_ids)
                cur.execute(f"DELETE FROM recetas WHERE usuario_id IN ({placeholders})", user_ids)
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
    _clear_settings_cache()

    import src.main as main_mod

    if hasattr(main_mod, "create_app"):
        return main_mod.create_app()
    return main_mod.app


def _client(app) -> httpx.AsyncClient:
    host = f"r3c-s13-{uuid.uuid4().hex}"
    transport = ASGITransport(app=app, client=(host, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


def _cookies(resp) -> dict[str, str]:
    out: dict[str, str] = {}
    for raw in resp.headers.get_list("set-cookie"):
        name = raw.split("=", 1)[0].strip()
        out[name] = raw
    return out


async def _login(client, email: str) -> tuple[httpx.Response, dict]:
    resp = await client.post(LOGIN, json={"email": email, "password": TEST_PASSWORD})
    assert resp.status_code == 200, f"Login falló: {resp.text}"
    return resp, resp.json()


async def _get_product(client) -> int:
    resp = await client.get(CATALOG, params={"q": "", "limit": 20})
    assert resp.status_code == 200, resp.text
    items = resp.json()["items"]
    product = next((i for i in items if i.get("stock_disponible", 0) > 0), None)
    assert product is not None, "El seed debe exponer un producto con stock"
    return product["id"]


def _crear_usuario() -> tuple[str, int]:
    email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@ejemplo.com"
    user_id = _insert_active_user(email=email)
    return email, user_id


@pytest.fixture(autouse=True)
def isolated_s13_env(default_env, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("GUEST_CART_SECRET", STRONG_SECRET)
    _clear_settings_cache()
    _cleanup_s13_records()
    yield
    _cleanup_s13_records()
    _clear_settings_cache()


# ---------------------------------------------------------------------------
# C1 — login setea cookies y conserva el cuerpo
# ---------------------------------------------------------------------------


async def test_c1_login_setea_cookies_http_only_y_csrf(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        resp, body = await _login(client, email)

        cookies = _cookies(resp)
        at = cookies.get("access_token", "").lower()
        assert at, "Debe setear la cookie access_token"
        assert "httponly" in at, at
        assert "samesite=strict" in at, at
        assert "max-age=3600" in at, at

        csrf = cookies.get("csrf_token", "").lower()
        assert csrf, "Debe setear la cookie csrf_token"
        assert "httponly" not in csrf, csrf

        # Cuerpo LoginResponse sin cambios (retrocompat).
        assert body["access_token"], body
        assert body["token_type"], body
        assert body["expires_in"], body
        assert body["usuario"]["email"] == email, body


# ---------------------------------------------------------------------------
# C2 — cambiar-contrasena rota cookies (JWT nuevo) + LoginResponse
# ---------------------------------------------------------------------------


async def test_c2_cambiar_contrasena_rota_cookies(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email = f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@ejemplo.com"
        _insert_active_user(email=email, debe_cambiar_password=True)
        _, body = await _login(client, email)

    # Cliente nuevo SIN cookie: solo Bearer (retrocompat, exento de CSRF).
    # Con el jar del cliente de login, resolve_principal (cookie-primero) lo
    # trataría como cookie-auth y exigiría X-CSRF-Token.
    async with _client(app) as bearer_client:
        resp = await bearer_client.post(
            CAMBIAR,
            json={"nueva_password": "NuevaPassword123!"},
            headers={"Authorization": f"Bearer {body['access_token']}"},
        )

    assert resp.status_code == 200, resp.text

    cookies = _cookies(resp)
    assert "access_token" in cookies, "Debe rotar la cookie access_token"
    assert "csrf_token" in cookies, "Debe rotar la cookie csrf_token"

    nuevo = resp.json()
    assert nuevo["access_token"], nuevo
    assert nuevo["usuario"]["debe_cambiar_password"] is False, nuevo


# ---------------------------------------------------------------------------
# C3 / C4 — /auth/me por cookie y por Bearer
# ---------------------------------------------------------------------------


async def test_c3_me_por_cookie_retorna_200(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        await _login(client, email)

        resp = await client.get(ME)  # sin Authorization, la cookie viaja sola
        assert resp.status_code == 200, resp.text
        assert resp.json()["email"] == email, resp.text


async def test_c4_me_por_bearer_retorna_200(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        _, body = await _login(client, email)

        # Cliente nuevo sin cookie: solo Bearer.
        async with _client(app) as bearer_client:
            resp = await bearer_client.get(
                ME, headers={"Authorization": f"Bearer {body['access_token']}"}
            )
        assert resp.status_code == 200, resp.text
        assert resp.json()["email"] == email, resp.text


# ---------------------------------------------------------------------------
# C5 — logout expira ambas cookies
# ---------------------------------------------------------------------------


async def test_c5_logout_expira_cookies(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        await _login(client, email)

        # Logout es POST con cookie de sesión -> exige CSRF (regla general C7).
        csrf = client.cookies.get("csrf_token")
        assert csrf, "La cookie csrf_token debe ser legible"
        resp = await client.post(LOGOUT, headers={"X-CSRF-Token": csrf})
        assert resp.status_code == 200, resp.text
        assert "message" in resp.json(), resp.text

        cookies = _cookies(resp)
        assert "access_token" in cookies, "Debe expirar access_token"
        assert "csrf_token" in cookies, "Debe expirar csrf_token"
        assert "max-age=0" in cookies["access_token"].lower(), cookies["access_token"]
        assert "max-age=0" in cookies["csrf_token"].lower(), cookies["csrf_token"]


# ---------------------------------------------------------------------------
# C6 / C7 — CSRF en POST por cookie
# ---------------------------------------------------------------------------


async def test_c6_post_por_cookie_con_csrf_valido_procesa(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        await _login(client, email)
        producto_id = await _get_product(client)

        csrf = client.cookies.get("csrf_token")
        assert csrf, "La cookie csrf_token debe ser legible"
        resp = await client.post(
            CART_ITEMS,
            json={"producto_id": producto_id, "cantidad": 1},
            headers={"X-CSRF-Token": csrf},
        )
        assert resp.status_code == 200, resp.text


async def test_c7_post_por_cookie_sin_csrf_retorna_403(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        await _login(client, email)
        producto_id = await _get_product(client)

        resp = await client.post(
            CART_ITEMS, json={"producto_id": producto_id, "cantidad": 1}
        )  # sin X-CSRF-Token
        assert resp.status_code == 403, resp.text
        assert resp.json()["detail"] == MSG_CSRF, resp.text


# ---------------------------------------------------------------------------
# C8 — GET por cookie exento de CSRF
# ---------------------------------------------------------------------------


async def test_c8_get_por_cookie_sin_csrf_procesa(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        await _login(client, email)

        resp = await client.get("/api/v1/carrito")  # GET por cookie, sin CSRF
        assert resp.status_code == 200, resp.text


# ---------------------------------------------------------------------------
# C9 — Bearer exento de CSRF
# ---------------------------------------------------------------------------


async def test_c9_post_por_bearer_sin_csrf_procesa(monkeypatch):
    app = _build_app(monkeypatch)
    async with _client(app) as client:
        email, _ = _crear_usuario()
        _, body = await _login(client, email)

        async with _client(app) as bearer_client:
            producto_id = await _get_product(bearer_client)
            resp = await bearer_client.post(
                CART_ITEMS,
                json={"producto_id": producto_id, "cantidad": 1},
                headers={"Authorization": f"Bearer {body['access_token']}"},
            )
        assert resp.status_code == 200, resp.text
