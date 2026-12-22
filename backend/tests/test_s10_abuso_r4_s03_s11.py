"""Pruebas de abuso R4 — S-03 (IP real/XFF + techos anti-abuso) y S-11 (topes de
reserva autenticada).

Fuente de verdad: contratos/CONTRATO-R4-S03-S11.md v1 (aprobado 22/12/2026).

Caja negra:
  - S-03 IP real: `_client_ip(request)` es una funcion pura -> `Request` sintetico.
  - S-03 techos: HTTP (`POST /api/v1/checkout` guest, `POST /api/v1/auth/login`).
  - S-11 topes: HTTP (`POST /api/v1/carrito/items`, `GET /api/v1/carrito`).

Casos:
  S03-1 proxy de confianza (loopback) + X-Forwarded-For -> ultimo salto
  S03-1b el actor de carrito usa la misma IP real (efecto observable en `sesiones`)
  S03-2 llegada directa (peer no loopback) + X-Forwarded-For -> IP del socket
  S03-3 sin X-Forwarded-For -> IP del socket
  S03-4 techo global guest: bajo la cota -> checkout guest procede
  S03-5 techo global guest: en/sobre la cota -> 409
  S03-6 login por cuenta: bajo la cota de fallos -> 401 (comportamiento actual)
  S03-7 login por cuenta: sobre la cota de fallos -> 429
  S11-1 mas de 3 unidades del mismo SKU -> 409
  S11-2 11.o SKU distinto -> 409
  S11-3 supera 30 unidades totales -> 409
  S11-4 una sola reserva/carrito por cuenta
  S11-5 la reserva nace al agregar (sin checkout), TTL 24 h

Notas de montaje (no afectan lo que se mide):
  - El seed observable solo expone 8 productos (`infra/catalogo-seed.json`), por lo
    que S11-2/S11-3 inyectan 11 SKUs ficticios sustituyendo
    `CatalogReadRepository.get_by_id` (stub de la dependencia de catalogo, no del
    tope). S11-1 usa el mismo stub para no depender de stock real.
  - El techo global guest se prepara sembrando reservas guest activas directamente
    en la BD de pruebas (estado previo del sistema), no llamando 200 veces a la API.
  - Cada intento de login sale desde una IP distinta para no mezclar el limite por
    IP (ADR-0019) con el limite por cuenta (S-03).
"""

from datetime import datetime, timedelta, timezone
import itertools
import os
import uuid

import bcrypt
import httpx
from httpx import ASGITransport
import pymysql
import pytest
import pytest_asyncio
from starlette.requests import Request

LOGIN = "/api/v1/auth/login"
CART = "/api/v1/carrito"
CART_ITEMS = "/api/v1/carrito/items"
CHECKOUT = "/api/v1/checkout"

PASSWORD = "R4AbusoPassword123!"
EMAIL_PREFIX = "r4.abuso."
SEED_PREFIX = "guest:r4cap-"

# Nombres no negociables del contrato R4.
MAX_UNITS_MESSAGE = "Límite máximo de 3 unidades por producto"
DISTINCT_MESSAGE = "Límite máximo de 10 productos distintos"
TOTAL_UNITS_MESSAGE = "Límite máximo de 30 unidades por carrito."
GUEST_CAP_MESSAGE = "Límite global de reservas guest alcanzado."
LOGIN_LIMIT_MESSAGE = (
    "Demasiados intentos de inicio de sesión. Intente nuevamente en unos minutos."
)
LOGIN_FAIL_MESSAGE = "Credenciales inválidas o cuenta no activada."

# Cotas del contrato (Decisión 1 y Decisión 2).
GUEST_GLOBAL_CAP = 200
LOGIN_MAX_FAILS = 5
CART_TTL_SECONDS = 86400

# 11 SKUs ficticios: el seed observable solo tiene 8.
FAKE_PRODUCT_IDS = list(range(9001, 9012))

_DB_CONFIG: dict = {}
_IP_COUNTER = itertools.count(1)


# ---------------------------------------------------------------------------
# Infraestructura de pruebas (BD de pruebas compartida)
# ---------------------------------------------------------------------------


def _db_config_from_env(env: dict) -> dict:
    return {
        "host": env.get("MYSQL_HOST", "127.0.0.1"),
        "port": int(env.get("MYSQL_PORT", "3306")),
        "user": env.get("MYSQL_USER", "test_user"),
        "password": env.get("MYSQL_PASSWORD", "test_password"),
        "database": env.get("MYSQL_DB", "test_botica"),
    }


def _db_connect():
    return pymysql.connect(autocommit=True, **(_DB_CONFIG or _db_config_from_env(os.environ)))


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _unique_email() -> str:
    return f"{EMAIL_PREFIX}{uuid.uuid4().hex[:12]}@ejemplo.com"


def _next_ip() -> str:
    """IP unica por cliente: evita mezclar el limite por IP con el de por cuenta."""
    n = next(_IP_COUNTER)
    return f"198.51.100.{(n % 250) + 1}"


def _insert_active_user(email: str, rol: str = "cliente") -> int:
    password_hash = bcrypt.hashpw(PASSWORD.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios (email, password_hash, rol, estado, creado_en) "
                "VALUES (%s, %s, %s, %s, %s)",
                (email, password_hash, rol, "activo", _utcnow()),
            )
            return int(cur.lastrowid)
    finally:
        conn.close()


def _cleanup_test_data() -> None:
    """Deja el estado guest y los usuarios de esta suite en cero.

    Las reservas guest sembradas para S03-5 se borran SIN tocar
    `inventario_stock` (nunca se incremento su `reservado`); el resto de reservas
    guest se liberan antes de borrarse para no dejar stock retenido.
    """
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            # Usuarios de esta suite (carrito autenticado).
            cur.execute("SELECT id FROM usuarios WHERE email LIKE %s", (f"{EMAIL_PREFIX}%",))
            user_ids = [row[0] for row in cur.fetchall()]
            if user_ids:
                placeholders = ",".join(["%s"] * len(user_ids))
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
                cur.execute(
                    f"DELETE FROM sesiones WHERE usuario_id IN ({placeholders})", user_ids
                )
                cur.execute(f"DELETE FROM usuarios WHERE id IN ({placeholders})", user_ids)

            # Reservas guest sembradas para S03-5 (sin liberar stock: no se reservo).
            cur.execute(
                "DELETE ci FROM carrito_items ci "
                "JOIN carritos c ON c.id = ci.carrito_id "
                "WHERE c.sesion_id LIKE %s",
                (f"{SEED_PREFIX}%",),
            )
            cur.execute(
                "DELETE FROM carritos WHERE sesion_id LIKE %s", (f"{SEED_PREFIX}%",)
            )
            cur.execute("DELETE FROM sesiones WHERE id LIKE %s", (f"{SEED_PREFIX}%",))

            # Resto de carritos guest: liberar su reserva y borrarlos.
            cur.execute(
                "SELECT ci.producto_id, SUM(ci.cantidad_reservada) "
                "FROM carrito_items ci "
                "JOIN carritos c ON c.id = ci.carrito_id "
                "JOIN sesiones s ON s.id = c.sesion_id "
                "WHERE s.usuario_id IS NULL AND ci.cantidad_reservada > 0 "
                "GROUP BY ci.producto_id"
            )
            for producto_id, cantidad in cur.fetchall():
                cur.execute(
                    "UPDATE inventario_stock SET reservado = GREATEST(0, reservado - %s) "
                    "WHERE producto_id = %s",
                    (int(cantidad), producto_id),
                )
            cur.execute(
                "DELETE ci FROM carrito_items ci "
                "JOIN carritos c ON c.id = ci.carrito_id "
                "JOIN sesiones s ON s.id = c.sesion_id "
                "WHERE s.usuario_id IS NULL"
            )
            cur.execute(
                "DELETE c FROM carritos c "
                "JOIN sesiones s ON s.id = c.sesion_id "
                "WHERE s.usuario_id IS NULL"
            )
            cur.execute("DELETE FROM sesiones WHERE usuario_id IS NULL")
    finally:
        conn.close()


def _seed_guest_reservations(cantidad: int) -> list[str]:
    """Siembra `cantidad` reservas guest activas (estado previo del sistema)."""
    now = _utcnow()
    expira_reserva = now + timedelta(hours=1)
    expira_sesion = now + timedelta(days=1)
    ids: list[str] = []
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            for i in range(cantidad):
                sesion_id = f"{SEED_PREFIX}{uuid.uuid4().hex[:10]}-{i}"
                ids.append(sesion_id)
                cur.execute(
                    "INSERT INTO sesiones (id, usuario_id, ip_address, creado_en, expira_en) "
                    "VALUES (%s, NULL, %s, %s, %s)",
                    (sesion_id, f"10.255.{i // 250}.{(i % 250) + 1}", now, expira_sesion),
                )
                cur.execute(
                    "INSERT INTO carritos (sesion_id, estado, reserva_expira_en, creado_en) "
                    "VALUES (%s, 'reservado', %s, %s)",
                    (sesion_id, expira_reserva, now),
                )
                carrito_id = cur.lastrowid
                cur.execute(
                    "INSERT INTO carrito_items "
                    "(carrito_id, producto_id, cantidad, cantidad_reservada, "
                    " precio_unitario, descuento_porcentaje, creado_en) "
                    "VALUES (%s, 1, 1, 1, 10.0, 0, %s)",
                    (carrito_id, now),
                )
    finally:
        conn.close()
    return ids


def _active_guest_reservations() -> int:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM carritos c "
                "JOIN sesiones s ON s.id = c.sesion_id "
                "WHERE s.usuario_id IS NULL "
                "AND c.reserva_expira_en IS NOT NULL "
                "AND c.reserva_expira_en > %s",
                (_utcnow(),),
            )
            return int(cur.fetchone()[0])
    finally:
        conn.close()


def _last_guest_session_ip() -> str | None:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT ip_address FROM sesiones WHERE usuario_id IS NULL "
                "ORDER BY creado_en DESC LIMIT 1"
            )
            row = cur.fetchone()
            return row[0] if row else None
    finally:
        conn.close()


def _count_carts_for_session(sesion_id: str) -> int:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM carritos WHERE sesion_id = %s", (sesion_id,)
            )
            return int(cur.fetchone()[0])
    finally:
        conn.close()


def _reserved_units(sesion_id: str, producto_id: int) -> int:
    conn = _db_connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COALESCE(SUM(ci.cantidad_reservada), 0) "
                "FROM carrito_items ci "
                "JOIN carritos c ON c.id = ci.carrito_id "
                "WHERE c.sesion_id = %s AND ci.producto_id = %s",
                (sesion_id, producto_id),
            )
            return int(cur.fetchone()[0])
    finally:
        conn.close()


@pytest.fixture(autouse=True)
def entorno_r4(default_env):
    _DB_CONFIG.clear()
    _DB_CONFIG.update(_db_config_from_env(default_env))
    _cleanup_test_data()
    yield
    _cleanup_test_data()


# ---------------------------------------------------------------------------
# Clientes HTTP con IP de socket controlada
# ---------------------------------------------------------------------------


def _client(app, peer_ip: str) -> httpx.AsyncClient:
    transport = ASGITransport(app=app, client=(peer_ip, 50000))
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


@pytest_asyncio.fixture
async def usuario_autenticado(app):
    """Fabrica de (cliente, headers Bearer, usuario_id) con email unico."""
    clientes: list[httpx.AsyncClient] = []

    async def _crear() -> tuple[httpx.AsyncClient, dict[str, str], int]:
        email = _unique_email()
        user_id = _insert_active_user(email)
        client = _client(app, _next_ip())
        clientes.append(client)
        resp = await client.post(LOGIN, json={"email": email, "password": PASSWORD})
        assert resp.status_code == 200, f"Login de montaje fallo: {resp.text}"
        headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
        return client, headers, user_id

    yield _crear

    for client in clientes:
        await client.aclose()


@pytest.fixture
def catalogo_ficticio(monkeypatch):
    """Sustituye la dependencia de catalogo por 11 SKUs conocidos con stock.

    El seed observable expone 8 productos; S11-2 (11.o SKU) y S11-3 (30 unidades)
    necesitan 11 SKUs. Se parchea `CatalogReadRepository.get_by_id`, no el tope.
    """
    from src.modules.catalogo.repository import CatalogReadRepository

    crudos = [
        {
            "id": producto_id,
            "nombre": f"R4 SKU {producto_id}",
            "componentes": "componente de prueba",
            "imagen_url": None,
            "precio_regular": 10.0,
            "moneda": "PEN",
            "descuento_porcentaje": 0,
            "stock_disponible": 50,
            "requiere_receta": False,
        }
        for producto_id in FAKE_PRODUCT_IDS
    ]
    detalles = {
        crudo["id"]: CatalogReadRepository._normalize_detail(crudo) for crudo in crudos
    }
    original = CatalogReadRepository.get_by_id

    async def _get_by_id(self, producto_id):
        detalle = detalles.get(int(producto_id))
        if detalle is not None:
            return dict(detalle)
        return await original(self, producto_id)

    monkeypatch.setattr(CatalogReadRepository, "get_by_id", _get_by_id)
    return detalles


# ---------------------------------------------------------------------------
# S-03 — IP real con confianza condicionada en X-Forwarded-For
# ---------------------------------------------------------------------------


def _request(peer: str, xff: str | None = None) -> Request:
    headers = []
    if xff is not None:
        headers.append((b"x-forwarded-for", xff.encode("latin-1")))
    return Request(
        {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/",
            "raw_path": b"/",
            "query_string": b"",
            "root_path": "",
            "headers": headers,
            "client": (peer, 50000),
            "server": ("testserver", 80),
        }
    )


@pytest.mark.parametrize(
    "peer",
    ["127.0.0.1", "127.42.0.9", "::1"],
    ids=["loopback_v4", "loopback_v4_rango", "loopback_v6"],
)
def test_s03_1_proxy_de_confianza_toma_el_ultimo_salto(default_env, peer):
    from src.core.rate_limit import _client_ip

    ip = _client_ip(_request(peer, "1.2.3.4, 5.6.7.8"))

    assert ip == "5.6.7.8", f"Con peer de confianza {peer} debe tomar el ultimo salto: {ip!r}"


async def test_s03_1b_actor_de_carrito_usa_la_misma_ip_real(app, default_env):
    # Peer loopback (proxy de confianza) + XFF con dos saltos.
    async with _client(app, "127.0.0.1") as client:
        resp = await client.post(
            CART_ITEMS,
            json={"producto_id": 1, "cantidad": 1},
            headers={"X-Forwarded-For": "1.2.3.4, 5.6.7.8"},
        )
        assert resp.status_code == 200, resp.text

    ip = _last_guest_session_ip()
    assert ip == "5.6.7.8", f"El actor de carrito debe registrar el ultimo salto: {ip!r}"


def test_s03_2_llegada_directa_ignora_el_header(default_env):
    from src.core.rate_limit import _client_ip

    ip = _client_ip(_request("203.0.113.77", "1.2.3.4"))

    assert ip == "203.0.113.77", f"Sin proxy de confianza debe usar la IP del socket: {ip!r}"


def test_s03_3_sin_header_usa_la_ip_del_socket(default_env):
    from src.core.rate_limit import _client_ip

    ip = _client_ip(_request("203.0.113.77"))

    assert ip == "203.0.113.77", f"Sin X-Forwarded-For debe usar la IP del socket: {ip!r}"


# ---------------------------------------------------------------------------
# S-03 — Techo global de reservas guest concurrentes
# ---------------------------------------------------------------------------


async def test_s03_4_bajo_el_techo_global_el_checkout_guest_procede(app, default_env):
    activas = _active_guest_reservations()
    assert activas < GUEST_GLOBAL_CAP, (
        f"Precondicion: el entorno de pruebas tiene {activas} reservas guest activas "
        f"(cota {GUEST_GLOBAL_CAP}); la limpieza del fixture debio dejarlo en cero"
    )

    async with _client(app, _next_ip()) as client:
        added = await client.post(CART_ITEMS, json={"producto_id": 1, "cantidad": 1})
        assert added.status_code == 200, added.text

        checkout = await client.post(CHECKOUT)
        assert checkout.status_code in (200, 201), checkout.text
        assert checkout.json()["reserva_expira_en"] is not None


async def test_s03_5_sobre_el_techo_global_el_checkout_guest_retorna_409(app, default_env):
    _seed_guest_reservations(GUEST_GLOBAL_CAP)
    assert _active_guest_reservations() >= GUEST_GLOBAL_CAP

    async with _client(app, _next_ip()) as client:
        added = await client.post(CART_ITEMS, json={"producto_id": 1, "cantidad": 1})
        assert added.status_code == 200, added.text

        checkout = await client.post(CHECKOUT)
        assert checkout.status_code == 409, checkout.text
        assert checkout.json()["detail"] == GUEST_CAP_MESSAGE


# ---------------------------------------------------------------------------
# S-03 — Limite de intentos de login por cuenta
# ---------------------------------------------------------------------------


async def test_s03_6_bajo_el_limite_por_cuenta_el_login_fallido_retorna_401(app, default_env):
    email = _unique_email()
    _insert_active_user(email)

    for intento in range(LOGIN_MAX_FAILS - 1):
        async with _client(app, _next_ip()) as client:
            resp = await client.post(
                LOGIN, json={"email": email, "password": "ClaveIncorrecta123!"}
            )
        assert resp.status_code == 401, f"Intento {intento + 1}: {resp.text}"
        assert resp.json()["detail"] == LOGIN_FAIL_MESSAGE

    # Bajo la cota, la contrasena correcta sigue entrando.
    async with _client(app, _next_ip()) as client:
        ok = await client.post(LOGIN, json={"email": email, "password": PASSWORD})
    assert ok.status_code == 200, ok.text


async def test_s03_7_sobre_el_limite_por_cuenta_el_login_retorna_429(app, default_env):
    email = _unique_email()
    _insert_active_user(email)

    for intento in range(LOGIN_MAX_FAILS):
        async with _client(app, _next_ip()) as client:
            resp = await client.post(
                LOGIN, json={"email": email, "password": "ClaveIncorrecta123!"}
            )
        assert resp.status_code == 401, f"Intento {intento + 1}: {resp.text}"

    # Alcanzada la cota, la cuenta queda bloqueada en la ventana: ni la
    # contrasena correcta entra (si entrara, el limite no protegeria la cuenta).
    async with _client(app, _next_ip()) as client:
        bloqueado = await client.post(LOGIN, json={"email": email, "password": PASSWORD})
    assert bloqueado.status_code == 429, bloqueado.text
    assert bloqueado.json()["detail"] == LOGIN_LIMIT_MESSAGE


# ---------------------------------------------------------------------------
# S-11 — Topes de reserva para carrito autenticado
# ---------------------------------------------------------------------------


async def test_s11_1_mas_de_tres_unidades_del_mismo_sku_retorna_409(
    usuario_autenticado, catalogo_ficticio
):
    client, headers, _ = await usuario_autenticado()
    producto_id = FAKE_PRODUCT_IDS[0]

    first = await client.post(
        CART_ITEMS, json={"producto_id": producto_id, "cantidad": 2}, headers=headers
    )
    assert first.status_code == 200, first.text

    second = await client.post(
        CART_ITEMS, json={"producto_id": producto_id, "cantidad": 2}, headers=headers
    )
    assert second.status_code == 409, second.text
    assert second.json()["detail"] == MAX_UNITS_MESSAGE


async def test_s11_2_el_skus_distinto_numero_once_retorna_409(
    usuario_autenticado, catalogo_ficticio
):
    client, headers, _ = await usuario_autenticado()

    for producto_id in FAKE_PRODUCT_IDS[:10]:
        resp = await client.post(
            CART_ITEMS, json={"producto_id": producto_id, "cantidad": 1}, headers=headers
        )
        assert resp.status_code == 200, f"SKU {producto_id}: {resp.text}"

    once = await client.post(
        CART_ITEMS, json={"producto_id": FAKE_PRODUCT_IDS[10], "cantidad": 1}, headers=headers
    )
    assert once.status_code == 409, once.text
    assert once.json()["detail"] == DISTINCT_MESSAGE


async def test_s11_3_superar_treinta_unidades_totales_retorna_409(
    usuario_autenticado, catalogo_ficticio
):
    # 10 SKUs x 3 u/SKU = 30 unidades (el maximo legal con los otros dos topes).
    # La unidad 31 solo puede venir de un 11.o SKU (S11-2) o de una 4.a unidad
    # (S11-1). Precedencia CONFIRMADA por el LEAD (22/12/2026):
    #   1) 3 u/SKU  ->  2) 30 unidades totales  ->  3) 10 SKUs distintos.
    # Por eso, con el carrito en 30 u, agregar el 11.o SKU devuelve el mensaje de
    # 30 unidades (el techo mas estricto de stock retenido), no el de SKUs.
    client, headers, _ = await usuario_autenticado()

    for producto_id in FAKE_PRODUCT_IDS[:10]:
        resp = await client.post(
            CART_ITEMS, json={"producto_id": producto_id, "cantidad": 3}, headers=headers
        )
        assert resp.status_code == 200, f"SKU {producto_id}: {resp.text}"

    extra = await client.post(
        CART_ITEMS, json={"producto_id": FAKE_PRODUCT_IDS[10], "cantidad": 1}, headers=headers
    )
    assert extra.status_code == 409, extra.text
    assert extra.json()["detail"] == TOTAL_UNITS_MESSAGE


async def test_s11_4_una_sola_reserva_por_cuenta(usuario_autenticado, catalogo_ficticio):
    client, headers, user_id = await usuario_autenticado()
    sesion_id = f"user:{user_id}"

    for producto_id in FAKE_PRODUCT_IDS[:2]:
        resp = await client.post(
            CART_ITEMS, json={"producto_id": producto_id, "cantidad": 1}, headers=headers
        )
        assert resp.status_code == 200, f"SKU {producto_id}: {resp.text}"

    cart = await client.get(CART, headers=headers)
    assert cart.status_code == 200, cart.text
    body = cart.json()
    items = body["items_oferta"] + body["items_regulares"]
    assert {item["producto_id"] for item in items} == set(FAKE_PRODUCT_IDS[:2])
    assert body["reserva_expira_en"] is not None

    # Una unica reserva/carrito para la cuenta.
    assert _count_carts_for_session(sesion_id) == 1


async def test_s11_5_la_reserva_nace_al_agregar_con_ttl_24h(
    usuario_autenticado, catalogo_ficticio
):
    client, headers, user_id = await usuario_autenticado()
    sesion_id = f"user:{user_id}"
    producto_id = FAKE_PRODUCT_IDS[0]

    antes = datetime.now(timezone.utc)
    resp = await client.post(
        CART_ITEMS, json={"producto_id": producto_id, "cantidad": 2}, headers=headers
    )
    assert resp.status_code == 200, resp.text

    # Sin llamar a /checkout: la reserva ya existe en la respuesta del alta.
    body = resp.json()
    assert body["reserva_expira_en"] is not None

    expira = datetime.fromisoformat(body["reserva_expira_en"].replace("Z", "+00:00"))
    if expira.tzinfo is None:
        expira = expira.replace(tzinfo=timezone.utc)
    delta = (expira - antes).total_seconds()
    assert CART_TTL_SECONDS - 60 <= delta <= CART_TTL_SECONDS + 60, (
        f"TTL esperado ~24 h ({CART_TTL_SECONDS}s), obtenido {delta:.0f}s"
    )

    # La reserva cubre las 2 unidades desde el alta (no en checkout).
    assert _reserved_units(sesion_id, producto_id) == 2
